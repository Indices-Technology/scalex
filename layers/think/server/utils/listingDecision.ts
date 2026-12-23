/**
 * What a market should do with a store's listing optimization, at the store's autonomy level.
 * Pure, so the rule is tested on its own. The market only writes on `apply`, and only what's in it.
 */
import type { AutonomyLevel } from '../../../core/server/utils/autonomy'

export interface DecisionRow {
  id: string
  status: string
  problems: string[]
  proposal: unknown
}

export type ListingDecision =
  | { do: 'apply'; why: string; optimizationId: string; values: { title: string; description: string; specs: { label: string; value: string }[] } }
  | { do: 'check'; why: string; optimizationId: string; notes: string[] }
  | { do: 'none'; why: string; optimizationId?: string }

/**
 * `fresh` = ScaleX just made this proposal. A proposal seen before is only ever re-applied (writing
 * the same text twice changes nothing); its notes went to the seller the first time.
 */
export function listingDecision(row: DecisionRow, level: AutonomyLevel, fresh: boolean): ListingDecision {
  const optimizationId = row.id
  if (row.status !== 'READY' && row.status !== 'NEEDS_REVIEW') return { do: 'none', why: `already ${row.status.toLowerCase()}`, optimizationId }
  const p = row.proposal as { title: string; description: string; specs?: { label: string; value: string }[]; flags?: string[] }
  const flags = (p.flags ?? []).filter((f) => f.trim()).slice(0, 6)
  // Something only the seller can confirm: tell them, change nothing.
  if (flags.length) return fresh ? { do: 'check', why: 'the seller should check something', optimizationId, notes: flags } : { do: 'none', why: 'waiting for the seller', optimizationId }
  // Failed ScaleX's own checks: a person looks at it in ScaleX.
  if (row.problems.length) return { do: 'none', why: 'needs a person: ' + row.problems.join(', '), optimizationId }
  if (level !== 'auto') return { do: 'none', why: 'suggested, waiting for a person', optimizationId }
  return { do: 'apply', why: 'passed every check', optimizationId, values: { title: p.title, description: p.description, specs: p.specs ?? [] } }
}
