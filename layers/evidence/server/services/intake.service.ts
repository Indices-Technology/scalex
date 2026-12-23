import { z } from 'zod'
import type { Prisma } from '@prisma/client'
import { prisma } from '~~/layers/core/server/utils/db'
import { businessModelSchema } from '~~/layers/core/server/utils/businessModel'
import { profileSchema, type BusinessProfile } from '~~/layers/core/server/utils/businessProfile'
import { autonomySchema, type Autonomy } from '~~/layers/core/server/utils/autonomy'
import { AppError, notFound } from '~~/layers/core/server/types/errors'
import { storeTenant } from '~~/layers/core/server/utils/storeTenant'

// Opaque client ids: whatever the business uses for a person (a uuid, a store id).
const ref = z.string().trim().min(1).max(100)
const snake = z.string().trim().regex(/^[a-z][a-z0-9_]{0,59}$/, 'Use lower_snake_case names')

export const businessSchema = z.object({
  name: z.string().trim().min(1).max(100),
  model: businessModelSchema,
  /** Optional: replaces the list when sent, kept when left out. */
  excluded: z.array(ref).max(1000).optional(),
  /** Optional: replaces the profile when sent, kept when left out. */
  profile: profileSchema.optional(),
})

export const eventSchema = z.object({
  id: z.string().trim().min(1).max(200),
  actor: z.object({ type: snake, ref }),
  name: snake,
  at: z.coerce.date(),
  value: z.number().int().nonnegative().max(2_000_000_000).optional(),
  source: z.string().trim().min(1).max(100).optional(),
  causedBy: ref.optional(),
  props: z.record(z.unknown()).default({}),
})

export const eventsSchema = z.object({
  /** A market sending for one of its stores: that store's workspace. Left out = the caller itself. */
  business: z.string().trim().min(1).max(60).optional(),
  events: z.array(eventSchema).min(1).max(1000),
})

export const intakeService = {
  /**
   * Who a call acts for: the caller, or one of its stores. A market may act for the stores under it
   * and nobody else, so one market can never write into another business.
   */
  async actingFor(caller: string, business?: string) {
    if (!business || business === caller) return caller
    const row = await prisma.business.findUnique({ where: { tenant: business }, select: { parent: true } })
    if (row?.parent !== caller) throw new AppError('NOT_YOUR_STORE', 'That business is not one of your stores', 403, 'business')
    return business
  },

  /** A market's stores: their workspace and their ref on the market. */
  async stores(market: string) {
    const rows = await prisma.business.findMany({ where: { parent: market }, select: { tenant: true, name: true }, orderBy: { createdAt: 'asc' } })
    return rows.map((r) => ({ tenant: r.tenant, name: r.name, ref: r.tenant.slice(market.length + 1) }))
  },

  /** A market creates or updates a store's workspace. It can't take over a business that isn't already its own. */
  async setStore(market: string, ref: string, body: z.infer<typeof businessSchema>) {
    const tenant = storeTenant(market, ref)
    const existing = await prisma.business.findUnique({ where: { tenant }, select: { parent: true } })
    if (existing && existing.parent !== market) throw new AppError('NOT_YOUR_STORE', 'A business with that id is not one of your stores', 409, 'ref')
    return this.setBusiness(tenant, { ...body, excluded: undefined }, market)
  },

  /**
   * Create or replace the business's model. The business owns its own description. The profile is
   * replaced only when sent. `parent` (the market it sits under) is for the team and the market's
   * connector only, never the business's own API call: under a market, its numbers are the market's to see.
   */
  async setBusiness(tenant: string, body: z.infer<typeof businessSchema>, parent?: string) {
    if (parent !== undefined) await this.checkParent(tenant, parent)
    const model = body.model as unknown as Prisma.InputJsonObject
    const profile = body.profile as Prisma.InputJsonObject | undefined
    const row = await prisma.business.upsert({
      where: { tenant },
      create: { tenant, name: body.name, model, excluded: body.excluded ?? [], profile, parent },
      update: { name: body.name, model, ...(body.excluded && { excluded: body.excluded }), ...(profile && { profile }), ...(parent !== undefined && { parent }) },
    })
    return { tenant: row.tenant, name: row.name, parent: row.parent, excluded: row.excluded.length, profile: row.profile !== null }
  },

  /** A market must exist, be top level (one level of stores, no deeper), and not be the business itself. */
  async checkParent(tenant: string, parent: string) {
    if (parent === tenant) throw new AppError('BAD_PARENT', 'A business cannot sit under itself', 400, 'parent')
    const market = await prisma.business.findUnique({ where: { tenant: parent }, select: { parent: true } })
    if (!market) throw notFound('Market')
    if (market.parent) throw new AppError('BAD_PARENT', 'A store cannot hold stores of its own', 400, 'parent')
    if (await prisma.business.count({ where: { parent: tenant } })) throw new AppError('BAD_PARENT', 'A market cannot sit under another market', 400, 'parent')
  },

  /** Set only the profile of a business that exists. */
  async setProfile(tenant: string, profile: BusinessProfile) {
    const found = await prisma.business.updateMany({ where: { tenant }, data: { profile: profile as Prisma.InputJsonObject } })
    if (!found.count) throw notFound('Business')
    return { tenant, profile }
  },

  /** Set what ScaleX may do on its own, per action kind. Kinds left out keep their level. */
  async setAutonomy(tenant: string, autonomy: Autonomy) {
    const prev = await prisma.business.findUnique({ where: { tenant }, select: { autonomy: true } })
    if (!prev) throw notFound('Business')
    const next = { ...autonomySchema.parse(prev.autonomy ?? {}), ...autonomy }
    await prisma.business.update({ where: { tenant }, data: { autonomy: next } })
    return { tenant, autonomy: next }
  },

  /** Store a batch. Already-seen ids are skipped, so a business can resend a window safely. */
  async addEvents(tenant: string, body: z.infer<typeof eventsSchema>) {
    const { count } = await prisma.event.createMany({
      data: body.events.map((e) => ({
        tenant,
        eventId: e.id,
        actorType: e.actor.type,
        actorRef: e.actor.ref,
        name: e.name,
        at: e.at,
        value: e.value ?? null,
        source: e.source ?? null,
        causedBy: e.causedBy ?? null,
        props: e.props as Prisma.InputJsonObject,
      })),
      skipDuplicates: true,
    })
    return { received: body.events.length, stored: count }
  },
}
