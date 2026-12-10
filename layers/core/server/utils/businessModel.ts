import { z } from 'zod'

/**
 * How a business grows, in words ScaleX can reason about for ANY business (docs/DESIGN.md §1).
 *
 * Actors are the kinds of people the business needs (buyers, sellers, diners, riders). Each moves
 * through stages; a stage is reached the first time the business sends that event for that actor.
 * Every stage has a generic `kind`, and every actor a generic `role`, so the play library can say
 * "this play moves demand-side actors into their first value stage" without knowing the business.
 */
export const STAGE_KINDS = ['reach', 'visit', 'signup', 'activate', 'value', 'repeat', 'refer'] as const
export type StageKind = (typeof STAGE_KINDS)[number]

export const ACTOR_ROLES = ['demand', 'supply', 'user', 'partner'] as const
export type ActorRole = (typeof ACTOR_ROLES)[number]

const name = z
  .string()
  .trim()
  .regex(/^[a-z][a-z0-9_]{0,59}$/, 'Use lower_snake_case names')

export const stageSchema = z.object({
  /** The event name that marks reaching this stage, e.g. 'order_paid'. */
  name,
  kind: z.enum(STAGE_KINDS),
  label: z.string().trim().min(1).max(60),
  /** Expected share of the previous stage that reaches this one (0-1). Default by kind. */
  expect: z.number().gt(0).max(1).optional(),
})

export const actorSchema = z.object({
  type: name,
  role: z.enum(ACTOR_ROLES),
  label: z.string().trim().min(1).max(60),
  /** In funnel order. */
  stages: z.array(stageSchema).min(1).max(12),
})

export const businessModelSchema = z
  .object({
    actors: z.array(actorSchema).min(1).max(6),
    /** The event that means the business got what it exists for (a paid order, a paid seat). */
    valueEvent: name,
  })
  .refine((m) => new Set(m.actors.map((a) => a.type)).size === m.actors.length, {
    message: 'Actor types must be unique',
    path: ['actors'],
  })
  .refine((m) => m.actors.every((a) => new Set(a.stages.map((s) => s.name)).size === a.stages.length), {
    message: 'Stage names must be unique within an actor',
    path: ['actors'],
  })
  .refine((m) => m.actors.some((a) => a.stages.some((s) => s.name === m.valueEvent)), {
    message: 'valueEvent must be one of the stages',
    path: ['valueEvent'],
  })

export type Stage = z.infer<typeof stageSchema>
export type Actor = z.infer<typeof actorSchema>
export type BusinessModel = z.infer<typeof businessModelSchema>

/**
 * What a healthy step into a stage of each kind converts at, when the business gives no number.
 * ponytail: one rough global table; per-industry benchmarks once the playbook has real results.
 */
export const DEFAULT_EXPECT: Record<StageKind, number> = {
  reach: 1,
  visit: 0.03,
  signup: 0.1,
  activate: 0.3,
  value: 0.2,
  repeat: 0.25,
  refer: 0.1,
}

export const expectOf = (s: Stage) => s.expect ?? DEFAULT_EXPECT[s.kind]
