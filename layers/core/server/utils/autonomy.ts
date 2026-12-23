import { z } from 'zod'

/**
 * What ScaleX may do on its own for a business, per kind of action (docs/PLAN.md §2).
 *   off      ScaleX does not make this kind of action.
 *   suggest  ScaleX makes it; a person approves before it goes out. The default.
 *   auto     ScaleX makes it and it goes out, if every check passes. A failed check still waits for a person.
 * Merging products is never an action kind here: it changes a catalogue, so it is always a suggestion.
 */
export const ACTION_KINDS = ['listing', 'post', 'scenes'] as const
export type ActionKind = (typeof ACTION_KINDS)[number]
export const AUTONOMY_LEVELS = ['off', 'suggest', 'auto'] as const
export type AutonomyLevel = (typeof AUTONOMY_LEVELS)[number]

const level = z.enum(AUTONOMY_LEVELS).optional()
export const autonomySchema = z.object({ listing: level, post: level, scenes: level } satisfies Record<ActionKind, typeof level>)
export type Autonomy = z.infer<typeof autonomySchema>

/** The level for one kind; anything unset or unreadable is `suggest`. */
export function levelFor(autonomy: unknown, kind: ActionKind): AutonomyLevel {
  const a = autonomySchema.safeParse(autonomy)
  return (a.success && a.data[kind]) || 'suggest'
}
