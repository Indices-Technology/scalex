import { z } from 'zod'
import type { Prisma } from '@prisma/client'
import { prisma } from '~~/layers/core/server/utils/db'
import { businessModelSchema } from '~~/layers/core/server/utils/businessModel'
import { profileSchema, type BusinessProfile } from '~~/layers/core/server/utils/businessProfile'
import { ACTION_KINDS, autonomySchema, levelFor, type Autonomy } from '~~/layers/core/server/utils/autonomy'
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

/** PUT /api/v1/stores/:ref. `owners`: the store owners' Indices Account ids; replaces the list when sent. */
export const storeSchema = businessSchema.omit({ excluded: true }).extend({
  owners: z.array(z.string().trim().min(1).max(100)).max(20).optional(),
})

/** PATCH /api/v1/stores/:ref: a store's own choices, set through its market or in ScaleX. */
export const storeSettingsSchema = z.object({ connected: z.boolean().optional(), autonomy: autonomySchema.optional() })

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

  /**
   * Like actingFor, but a store that turned ScaleX off is refused: ScaleX takes nothing for it and does
   * nothing for it until it turns ScaleX back on.
   */
  async connectedFor(caller: string, business?: string) {
    const tenant = await this.actingFor(caller, business)
    const row = await prisma.business.findUnique({ where: { tenant }, select: { disconnectedAt: true } })
    if (row?.disconnectedAt) throw new AppError('DISCONNECTED', 'This store has turned ScaleX off', 409, 'business')
    return tenant
  },

  /** A market's stores: their workspace, their ref on the market, and whether ScaleX is on for them. */
  async stores(market: string) {
    const rows = await prisma.business.findMany({ where: { parent: market }, select: { tenant: true, name: true, disconnectedAt: true }, orderBy: { createdAt: 'asc' } })
    return rows.map((r) => ({ tenant: r.tenant, name: r.name, ref: r.tenant.slice(market.length + 1), connected: !r.disconnectedAt }))
  },

  /** One store's settings, as its market shows them to the seller. */
  async storeSettings(market: string, ref: string) {
    const tenant = storeTenant(market, ref)
    const row = await prisma.business.findFirst({
      where: { tenant, parent: market },
      select: { tenant: true, name: true, autonomy: true, disconnectedAt: true, members: { select: { sub: true } } },
    })
    if (!row) throw notFound('Store')
    return {
      tenant: row.tenant,
      name: row.name,
      connected: !row.disconnectedAt,
      autonomy: Object.fromEntries(ACTION_KINDS.map((k) => [k, levelFor(row.autonomy, k)])),
      owners: row.members.map((m) => m.sub),
    }
  },

  /** Turn ScaleX on or off for a store, and set what it may do on its own. Left out = unchanged. */
  async setConnection(tenant: string, body: z.infer<typeof storeSettingsSchema>) {
    if (body.autonomy) await this.setAutonomy(tenant, body.autonomy)
    if (body.connected !== undefined) {
      const found = await prisma.business.updateMany({ where: { tenant }, data: { disconnectedAt: body.connected ? null : new Date() } })
      if (!found.count) throw notFound('Business')
    }
  },

  async setStoreSettings(market: string, ref: string, body: z.infer<typeof storeSettingsSchema>) {
    await this.storeSettings(market, ref)
    await this.setConnection(storeTenant(market, ref), body)
    return this.storeSettings(market, ref)
  },

  /** A market creates or updates a store's workspace. It can't take over a business that isn't already its own. */
  async setStore(market: string, ref: string, body: z.infer<typeof storeSchema>) {
    const tenant = storeTenant(market, ref)
    const existing = await prisma.business.findUnique({ where: { tenant }, select: { parent: true } })
    if (existing && existing.parent !== market) throw new AppError('NOT_YOUR_STORE', 'A business with that id is not one of your stores', 409, 'ref')
    const { owners, ...business } = body
    const row = await this.setBusiness(tenant, { ...business, excluded: undefined }, market)
    if (owners) {
      // The market vouches for who owns its store, so its list is the list.
      await prisma.$transaction([
        prisma.member.deleteMany({ where: { tenant, role: 'owner', sub: { notIn: owners } } }),
        prisma.member.createMany({ data: owners.map((sub) => ({ tenant, sub })), skipDuplicates: true }),
      ])
    }
    return { ...row, owners: owners?.length }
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
