import { z } from 'zod'
import type { Prisma } from '@prisma/client'
import { prisma } from '~~/layers/core/server/utils/db'
import { businessModelSchema } from '~~/layers/core/server/utils/businessModel'

// Opaque client ids: whatever the business uses for a person (a uuid, a store id).
const ref = z.string().trim().min(1).max(100)
const snake = z.string().trim().regex(/^[a-z][a-z0-9_]{0,59}$/, 'Use lower_snake_case names')

export const businessSchema = z.object({
  name: z.string().trim().min(1).max(100),
  model: businessModelSchema,
  /** Optional: replaces the list when sent, kept when left out. */
  excluded: z.array(ref).max(1000).optional(),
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

export const eventsSchema = z.object({ events: z.array(eventSchema).min(1).max(1000) })

export const intakeService = {
  /** Create or replace the business's model. The business owns its own description. */
  async setBusiness(tenant: string, body: z.infer<typeof businessSchema>) {
    const model = body.model as unknown as Prisma.InputJsonObject
    const row = await prisma.business.upsert({
      where: { tenant },
      create: { tenant, name: body.name, model, excluded: body.excluded ?? [] },
      update: { name: body.name, model, ...(body.excluded && { excluded: body.excluded }) },
    })
    return { tenant: row.tenant, name: row.name, excluded: row.excluded.length }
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
