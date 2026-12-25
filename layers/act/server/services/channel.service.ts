/**
 * Channels: the social accounts a business connected to ScaleX, and posting approved actions to them.
 * A business with channels has its approved posts published here; one without keeps the older path
 * (its market claims them over the API and posts on its own accounts).
 */
import { prisma } from '~~/layers/core/server/utils/db'
import { AppError, notFound } from '~~/layers/core/server/types/errors'
import { seal, unseal } from '~~/layers/core/server/utils/seal'
import { readProfile } from '~~/layers/core/server/utils/businessProfile'
import { logger } from '~~/layers/core/server/utils/logger'
import { catalogFor } from '~~/layers/sources/server/adapters'
import { isTokenError, postToInstagram, postToPage, type MetaAccount } from '../utils/meta'
import { fillCaption, newCode } from '../utils/links'
import { actionService, type PostBody } from './action.service'

export const channelService = {
  /** What the page shows. Never the token. */
  list(tenant: string) {
    return prisma.channel.findMany({
      where: { tenant },
      orderBy: [{ platform: 'asc' }, { name: 'asc' }],
      select: { id: true, platform: true, name: true, brokenAt: true, error: true, createdAt: true },
    })
  },

  /** Connecting again replaces the token and clears a broken mark. */
  async save(tenant: string, accounts: MetaAccount[]) {
    for (const a of accounts) {
      const data = { name: a.name.slice(0, 120), token: seal(a.token), brokenAt: null, error: null }
      await prisma.channel.upsert({
        where: { tenant_platform_accountId: { tenant, platform: a.platform, accountId: a.accountId } },
        create: { tenant, platform: a.platform, accountId: a.accountId, ...data },
        update: data,
      })
    }
    return accounts.length
  },

  async remove(tenant: string, id: string) {
    const { count } = await prisma.channel.deleteMany({ where: { tenant, id } })
    if (!count) throw notFound('Channel')
  },

  /**
   * Post one approved action to every working channel of its business, each with its own tracked link,
   * then record the result like any business report. Null = the business has no channels (its market
   * carries it out instead). Waits for Instagram to process the photo, so allow up to ~45 s.
   */
  async publish(tenant: string, actionId: string, publicUrl: string) {
    const channels = await prisma.channel.findMany({ where: { tenant, brokenAt: null } })
    if (!channels.length) return null
    const action = await prisma.action.findFirst({ where: { id: actionId, tenant, kind: 'post' } })
    if (!action) throw notFound('Action')
    const [claimed] = await actionService.claim(tenant, { kind: 'post', limit: 1 }, actionId)
    if (!claimed) throw new AppError('NOT_APPROVED', 'Only an approved post that has not gone out can be posted', 409)

    const body = action.body as unknown as PostBody
    const fail = (error: string) => actionService.report(tenant, actionId, { ok: false, error: error.slice(0, 480) })
    // Checked at post time: a product taken down since it was approved must not go out.
    const business = await prisma.business.findUnique({ where: { tenant }, select: { profile: true } })
    const profile = readProfile(business?.profile)
    const catalog = catalogFor(profile?.catalog?.adapter)
    const product = catalog && profile?.catalog?.store ? (await catalog.photoProducts(profile.catalog.store)).find((p) => p.ref === body.productRef) : undefined
    if (!product) return fail('The product is no longer for sale')

    const sources: string[] = []
    const refs: string[] = []
    const errors: string[] = []
    for (const ch of channels) {
      const code = newCode()
      try {
        await prisma.link.create({ data: { code, tenant, url: product.url, actionId, channel: ch.platform } })
        const text = fillCaption(body.caption, `${publicUrl}/l/${code}`, body.hashtags)
        const token = unseal(ch.token)
        const postId = ch.platform === 'instagram' ? await postToInstagram(ch.accountId, token, [body.imageUrl], text) : await postToPage(ch.accountId, token, [body.imageUrl], text)
        sources.push(code)
        refs.push(`${ch.platform}:${postId}`)
      } catch (e) {
        const msg = (e as Error).message || 'Failed'
        errors.push(`${ch.name}: ${msg}`)
        await prisma.link.delete({ where: { code } }).catch(() => undefined)
        if (isTokenError(msg) || msg === 'Not a sealed value' || /unsupported state|unable to authenticate/i.test(msg)) {
          await prisma.channel.update({ where: { id: ch.id }, data: { brokenAt: new Date(), error: 'Reconnect this account' } })
        }
        logger.logError('[channels] post failed', e, { actionId, channelId: ch.id })
      }
    }
    // One account posting is a success; the failed ones show in `ref`.
    if (!sources.length) return fail(errors.join('; '))
    return actionService.report(tenant, actionId, { ok: true, sources, ref: [...refs, ...errors].join(', ').slice(0, 200) })
  },
}
