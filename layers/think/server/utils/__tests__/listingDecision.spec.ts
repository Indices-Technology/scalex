import { describe, it, expect } from 'vitest'
import { listingDecision, type DecisionRow } from '../listingDecision'

const row = (over: Partial<DecisionRow> & { flags?: string[] } = {}): DecisionRow => ({
  id: 'o1',
  status: 'READY',
  problems: [],
  proposal: { title: 'Black abaya gown', description: 'Soft crepe.', specs: [{ label: 'Fabric', value: 'Crepe' }], flags: over.flags ?? [] },
  ...over,
})

describe('listingDecision', () => {
  it('applies a clean proposal only on auto', () => {
    expect(listingDecision(row(), 'auto', true)).toMatchObject({ do: 'apply', values: { title: 'Black abaya gown' } })
    expect(listingDecision(row(), 'suggest', true).do).toBe('none')
  })

  it('re-applies a clean proposal seen before (writing it twice is harmless)', () => {
    expect(listingDecision(row(), 'auto', false).do).toBe('apply')
  })

  it('sends seller notes once and never writes', () => {
    const flagged = row({ flags: ['The photo shows a phone number.'] })
    expect(listingDecision(flagged, 'auto', true)).toMatchObject({ do: 'check', notes: ['The photo shows a phone number.'] })
    expect(listingDecision(flagged, 'auto', false).do).toBe('none')
  })

  it('holds a proposal that failed our checks, even on auto', () => {
    expect(listingDecision(row({ status: 'NEEDS_REVIEW', problems: ['price in title'] }), 'auto', true).do).toBe('none')
  })

  it('does nothing with a decided proposal', () => {
    expect(listingDecision(row({ status: 'APPLIED' }), 'auto', false)).toMatchObject({ do: 'none', why: 'already applied' })
  })
})
