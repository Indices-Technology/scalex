/**
 * Actions: what a running play wants done, one at a time. ScaleX drafts, a person approves on
 * /growth, the business claims APPROVED actions over the API, carries them out on its own
 * accounts and reports back the attribution codes it used. A business that connected its own
 * socials to ScaleX has them posted by channel.service.ts instead.
 */
import { z } from 'zod'
import type { Prisma } from '@prisma/client'
import { prisma } from '~~/layers/core/server/utils/db'
import { AppError, notFound } from '~~/layers/core/server/types/errors'
import { fetchHeadlines } from '~~/layers/sources/server/utils/news'
import { upcomingOccasions } from '~~/layers/sources/server/utils/occasions'
import { catalogFor } from '~~/layers/sources/server/adapters'
import { readProfile, type BusinessProfile } from '~~/layers/core/server/utils/businessProfile'
import { levelFor } from '~~/layers/core/server/utils/autonomy'
import { checkPost, proposePost, type PostInput, type PostProposal } from '~~/layers/think/server/utils/postProposal'

/** Plays whose material ScaleX can write itself. */
const DRAFTABLE = new Set(['social-posts'])

export const draftSchema = z.object({
  experimentId: z.string().uuid(),
  store: z.string().trim().min(1).max(100),
  city: z.string().trim().min(1).max(60),
  shipsFrom: z.string().trim().min(1).max(60),
  delivery: z.string().trim().min(10).max(300).optional(),
  // Each draft is one model call in parallel; three fits the 60 s function limit.
  count: z.coerce.number().int().min(1).max(3).default(2),
})

export const decideSchema = z.object({
  approve: z.boolean(),
  caption: z.string().trim().min(1).max(2000).optional(),
})

export const claimSchema = z.object({
  kind: z.string().trim().min(1).max(30).default('post'),
  limit: z.coerce.number().int().min(1).max(20).default(5),
})

const code = z.string().trim().min(1).max(100)
export const resultSchema = z.union([
  z.object({ ok: z.literal(true), sources: z.array(code).max(10).default([]), ref: z.string().max(200).optional() }),
  z.object({ ok: z.literal(false), error: z.string().trim().min(1).max(500) }),
])

export interface PostBody extends PostProposal {
  productRef: string
  productSlug: string
  imageUrl: string
  city: string
  /** Set when ScaleX approved it on the business's "auto" setting, so no person did. */
  approvedBy?: 'auto'
}

export const actionService = {
  /**
   * ScaleX can draft for a play when it writes that play's material, knows the business's voice and
   * catalog, and the business has not turned posts off.
   */
  canDraft(profile: BusinessProfile | null, playKey: string, autonomy?: unknown) {
    return DRAFTABLE.has(playKey) && levelFor(autonomy, 'post') !== 'off' && Boolean(profile && catalogFor(profile.catalog?.adapter))
  },

  async draftPosts(tenant: string, body: z.infer<typeof draftSchema>) {
    const [exp, business] = await Promise.all([
      prisma.experiment.findFirst({ where: { id: body.experimentId, tenant } }),
      prisma.business.findUnique({ where: { tenant }, select: { name: true, profile: true, autonomy: true } }),
    ])
    if (!exp || !business) throw notFound('Experiment')
    if (exp.status !== 'RUNNING') throw new AppError('NOT_RUNNING', 'That experiment has stopped', 409)
    const profile = readProfile(business.profile)
    if (!profile || !this.canDraft(profile, exp.playKey, business.autonomy)) {
      throw new AppError('NO_DRAFTER', 'ScaleX cannot draft for this play: it needs a business profile with a catalog, and posts not turned off', 400)
    }
    // On auto, a draft that passes every check is approved by ScaleX; one with problems still waits for a person.
    const auto = levelFor(business.autonomy, 'post') === 'auto'
    const catalog = catalogFor(profile.catalog?.adapter)!

    // Skip products already drafted for this city in this experiment, so a second run adds new ones.
    const earlier = await prisma.action.findMany({ where: { experimentId: exp.id }, select: { body: true } })
    const used = new Set(earlier.map((a) => `${(a.body as any)?.productRef}:${(a.body as any)?.city}`))
    const pool = (await catalog.photoProducts(body.store)).filter((p) => !used.has(`${p.ref}:${body.city}`))
    if (!pool.length) throw new AppError('NO_PRODUCTS', 'No products with photos left to post for that store and city', 400, 'store')
    // ponytail: random pick; rank by views/price/newness once there is a signal worth ranking on.
    const picks = pool.sort(() => Math.random() - 0.5).slice(0, body.count)

    // ponytail: news feeds and the occasions calendar are Nigerian only; other countries get no hooks
    // until they have their own lists.
    const local = profile.country === 'NG'
    const headlines = local ? (await fetchHeadlines(72).catch(() => [])).slice(0, 60) : []
    const occasions = local ? upcomingOccasions(new Date(), 45, body.city).map(({ name, note }) => ({ name, note })) : []
    const delivery = body.delivery ?? `Delivery to ${body.city} is available; the fee shows at checkout.`

    const made = await Promise.all(
      picks.map(async (p) => {
        const input: PostInput = {
          business: { name: business.name, profile },
          product: { ...p, shipsFrom: body.shipsFrom },
          city: body.city,
          delivery,
          headlines: headlines.map(({ title, link, source }) => ({ title, link, source })),
          occasions,
        }
        const res = await proposePost({ tenant, requestId: `action:${exp.id}` }, input)
        const post = res.output
        const actionBody: PostBody = {
          ...post,
          productRef: p.ref,
          productSlug: p.slug,
          imageUrl: p.imageUrls[post.photo] ?? p.imageUrls[0]!,
          city: body.city,
        }
        const problems = checkPost(input, post)
        const approved = auto && !problems.length
        return prisma.action.create({
          data: {
            tenant,
            experimentId: exp.id,
            kind: 'post',
            body: { ...actionBody, ...(approved && { approvedBy: 'auto' }) } as unknown as Prisma.InputJsonValue,
            input: input as unknown as Prisma.InputJsonValue,
            problems,
            ...(approved && { status: 'APPROVED' as const, decidedAt: new Date() }),
          },
        })
      }),
    )
    return made
  },

  /** A person approves (optionally with an edited caption, checked again) or rejects a draft. */
  async decide(tenant: string, id: string, body: z.infer<typeof decideSchema>) {
    const row = await prisma.action.findFirst({ where: { id, tenant } })
    if (!row) throw notFound('Action')
    if (row.status !== 'DRAFT') throw new AppError('ALREADY_DECIDED', 'This draft was already decided', 409)
    if (!body.approve) {
      return prisma.action.update({ where: { id }, data: { status: 'REJECTED', decidedAt: new Date() } })
    }
    let actionBody = row.body as unknown as PostBody
    let problems = row.problems
    if (body.caption !== undefined && body.caption !== actionBody.caption) {
      actionBody = { ...actionBody, caption: body.caption }
      problems = checkPost(row.input as unknown as PostInput, actionBody)
    }
    // Code decides: a draft that fails a check never goes out, edited or not.
    if (problems.length) throw new AppError('FAILS_CHECKS', `Fix first: ${problems.join('; ')}`, 400, 'caption')
    return prisma.action.update({
      where: { id },
      data: { status: 'APPROVED', decidedAt: new Date(), body: actionBody as unknown as Prisma.InputJsonValue, problems },
    })
  },

  /** The business (or ScaleX's own publisher, naming one `id`) takes approved actions to carry out. Each is handed out once. */
  async claim(tenant: string, body: z.infer<typeof claimSchema>, id?: string) {
    // A business that connected its socials to ScaleX has its posts posted by ScaleX, never twice.
    if (!id && body.kind === 'post' && (await prisma.channel.count({ where: { tenant } }))) return []
    const ready = await prisma.action.findMany({
      where: { tenant, kind: body.kind, status: 'APPROVED', ...(id && { id }) },
      orderBy: { decidedAt: 'asc' },
      take: body.limit,
    })
    const now = new Date()
    const mine = []
    for (const a of ready) {
      // ponytail: a claim that never reports back stays CLAIMED; add a timeout sweep if that happens.
      const { count } = await prisma.action.updateMany({ where: { id: a.id, status: 'APPROVED' }, data: { status: 'CLAIMED', claimedAt: now } })
      if (count) mine.push({ id: a.id, kind: a.kind, experimentId: a.experimentId, body: a.body })
    }
    return mine
  },

  /** The business reports how it went. Its codes join the experiment's, so results count them. */
  async report(tenant: string, id: string, body: z.infer<typeof resultSchema>) {
    const row = await prisma.action.findFirst({ where: { id, tenant } })
    if (!row) throw notFound('Action')
    if (row.status !== 'CLAIMED') throw new AppError('NOT_CLAIMED', 'Only a claimed action can be reported', 409)
    if (!body.ok) {
      return prisma.action.update({ where: { id }, data: { status: 'FAILED', result: { error: body.error }, doneAt: new Date() } })
    }
    const exp = await prisma.experiment.findUnique({ where: { id: row.experimentId }, select: { sources: true } })
    const sources = [...new Set([...(exp?.sources ?? []), ...body.sources])]
    const [done] = await prisma.$transaction([
      prisma.action.update({
        where: { id },
        data: { status: 'DONE', result: { sources: body.sources, ref: body.ref ?? null }, doneAt: new Date() },
      }),
      prisma.experiment.update({ where: { id: row.experimentId }, data: { sources } }),
    ])
    return done
  },

  /** Latest actions of a business, for the growth page. */
  list(tenant: string) {
    return prisma.action.findMany({
      where: { tenant },
      orderBy: { createdAt: 'desc' },
      take: 60,
      select: { id: true, experimentId: true, kind: true, body: true, problems: true, status: true, result: true, createdAt: true, decidedAt: true, doneAt: true },
    })
  },

  /** A stopped experiment's undone drafts and approvals are withdrawn. */
  withdraw(experimentId: string) {
    return prisma.action.updateMany({ where: { experimentId, status: { in: ['DRAFT', 'APPROVED'] } }, data: { status: 'REJECTED' } })
  },
}
