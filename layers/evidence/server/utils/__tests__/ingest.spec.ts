import { describe, it, expect } from 'vitest'
import { planIngest, type HeldRow } from '../ingest'
import type { Reading } from '../../../../sources/server/utils/readings'
import { placeChain } from '../../../../sources/server/utils/dataCatalog'

const place = placeChain('ng')
const usd = (at: string, value: number): Reading => ({ series: 'fx.usd', name: 'Dollar', place, at, value, unit: 'NGN per USD' })
const have = (at: string, value: number, over: Partial<HeldRow> = {}): HeldRow => ({
  id: 1, seriesId: 'fx.usd', placeId: 'ng', unit: 'NGN per USD', at, value, revision: 0, status: 'PUBLISHED', superseded: false, ...over,
})
const opts = { autoPublish: true, today: '2026-12-26' }

describe('intake', () => {
  it('skips what we hold, adds what is new, and the last of a repeated row wins', () => {
    const plan = planIngest([usd('2026-12-23', 1400), usd('2026-12-24', 1), usd('2026-12-24', 1410)], [have('2026-12-23', 1400)], opts)
    expect(plan).toMatchObject([{ at: '2026-12-24', value: 1410, status: 'PUBLISHED', revision: 0, replaces: null }])
  })

  it('stores a correction as a new revision that replaces the old number', () => {
    expect(planIngest([usd('2026-12-23', 1405)], [have('2026-12-23', 1400, { id: 7 })], opts)).toMatchObject([{ revision: 1, replaces: 7, status: 'PUBLISHED' }])
  })

  it('holds a likely typing error, and does not judge the next number against it', () => {
    const plan = planIngest([usd('2026-12-23', 14000), usd('2026-12-24', 1410)], [have('2026-12-22', 1400)], opts)
    expect(plan.map((p) => p.status)).toEqual(['HELD', 'PUBLISHED'])
    expect(plan[0]).toMatchObject({ heldReason: 'Was 1400 on 2026-12-22', replaces: null })
  })

  it('holds a mistake that lasts three months, and takes the right price after it', () => {
    const plan = planIngest([usd('2026-07-15', 5000), usd('2026-08-15', 5000), usd('2026-09-15', 5000), usd('2026-10-15', 1200)], [have('2026-06-15', 1150)], opts)
    expect(plan.map((p) => p.status)).toEqual(['HELD', 'HELD', 'HELD', 'PUBLISHED'])
  })

  it('does not ask again about a number already waiting or refused', () => {
    for (const status of ['HELD', 'REJECTED'] as const)
      expect(planIngest([usd('2026-12-23', 14000)], [have('2026-12-22', 1400), have('2026-12-23', 14000, { id: 2, status })], opts)).toEqual([])
  })

  it('holds everything from a source that needs review, and anything dated in the future', () => {
    expect(planIngest([usd('2026-12-23', 1400)], [], { ...opts, autoPublish: false })[0]).toMatchObject({ status: 'HELD', heldReason: 'Waiting for review' })
    expect(planIngest([usd('2027-01-23', 1400)], [], opts)[0]!.heldReason).toBe('Dated in the future')
  })
})
