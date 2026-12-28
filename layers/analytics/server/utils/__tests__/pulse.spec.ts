import { describe, it, expect } from 'vitest'
import { arrange, buildPulse, newsTopic, sameMarketTrend } from '../pulse'
import type { Fact } from '../../../../evidence/server/services/marketData.service'

const now = new Date('2026-12-26T08:00:00Z')
const base = { source: 'S', sourceUrl: 'https://s' }
const usd = (at: string, value: number): Fact => ({ ...base, series: 'fx.usd', name: 'Dollar', placeId: 'ng', places: [], at, value, unit: 'NGN per USD' })
const rice = (at: string, market: string, value: number, over: Partial<Fact> = {}): Fact => ({
  ...base, series: 'food.rice_imported', name: 'Imported rice', placeId: `ng/borno/mmc/${market}`, places: ['Borno', 'MMC', market], at, value, unit: 'NGN per 2.8 KG', ...over,
})
const story = (title: string, i = 1) => ({ title, link: `https://n/${i}`, source: 'Punch', published: `2026-12-25T0${i}:00:00.000Z` })
const MARKETS = ['a', 'b', 'c', 'd', 'e']
const build = (facts: Fact[], news: ReturnType<typeof story>[] = []) => buildPulse('ng', facts, news, now)

describe('market pulse', () => {
  it('compares the dollar with a week ago, not yesterday, at a permanent address', () => {
    const [i] = build([usd('2026-12-16', 1400), usd('2026-12-23', 1469), usd('2026-12-24', 1470)])
    expect(i).toMatchObject({ id: 'dollar-ng-2026-12-24', direction: 'up', changePct: 5, title: 'Dollar up 5% in a week, now ₦1,470' })
    expect(i!.meaning).toMatch(/restock/)
    expect(i!.expiresAt.slice(0, 10)).toBe('2027-01-03')
  })

  it('shows a steady dollar, and nothing when the rate is stale', () => {
    expect(build([usd('2026-12-16', 1400), usd('2026-12-24', 1402)])[0]!.direction).toBe('steady')
    expect(build([usd('2026-12-01', 1400), usd('2026-12-09', 1500)])).toEqual([])
  })

  it('compares only markets that reported in both months, for the country and for the state', () => {
    const rows = MARKETS.flatMap((m) => [rice('2026-10-15', m, 4000), rice('2026-11-15', m, 4400)])
    // A cheap market that is new this month must not drag the price down.
    rows.push(...['x', 'y', 'z', 'w', 'v', 'u'].map((m) => rice('2026-11-15', m, 1000)))
    const items = build(rows)
    expect(items.map((i) => i.id)).toEqual(['imported-rice-ng-2026-11', 'imported-rice-ng-borno-2026-11'])
    expect(items[0]).toMatchObject({ direction: 'up', changePct: 10, value: 4400, coverage: '5 markets in Borno' })
    expect(items[1]!.title).toBe('Imported rice in Borno up 10% in November, now ₦4,400 for 2.8 kg')
  })

  it('works on local government averages, and never mixes two sources', () => {
    const lga = { source: 'Bureau', unit: 'NGN per KG' }
    const rows = MARKETS.flatMap((m) =>
      [['2026-10-03', 1000], ['2026-11-20', 1100]].map(([at, v]) => rice(at as string, m, v as number, { ...lga, placeId: `ng/plateau/${m}`, places: ['Plateau', m] })),
    )
    rows.push(...MARKETS.map((m) => rice('2026-10-15', m, 9000)))
    expect(build(rows)[0]).toMatchObject({ changePct: 10, source: 'Bureau', coverage: '5 local governments in Plateau' })
  })

  it('never compares different units, and needs enough markets', () => {
    expect(build(MARKETS.flatMap((m) => [rice('2026-10-15', m, 4000), rice('2026-11-15', m, 1500, { unit: 'NGN per KG' })]))).toEqual([])
    expect(build(['a', 'b'].flatMap((m) => [rice('2026-10-15', m, 4000), rice('2026-11-15', m, 5000)]))).toEqual([])
  })

  it('draws a trend that agrees with the finding when the list of markets changes', () => {
    const at = (m: string, day: string, value: number) => ({ placeId: `ng/borno/${m}`, at: day, value })
    const rows = MARKETS.flatMap((m) => [at(m, '2026-09-15', 4400), at(m, '2026-10-15', 4800), at(m, '2026-11-15', 4320)])
    // Cheap markets that stopped reporting in November: the plain middle price would have gone up.
    rows.push(...['v', 'w', 'x', 'y', 'z', 'q'].map((m) => at(m, '2026-10-15', 3000)))
    expect(sameMarketTrend(rows)).toEqual([
      { at: '2026-09-01', value: 4400, markets: 5 },
      { at: '2026-10-01', value: 4800, markets: 5 },
      { at: '2026-11-01', value: 4320, markets: 5 },
    ])
    // A month nobody can be compared with ends the line.
    expect(sameMarketTrend(rows.filter((r) => r.at !== '2026-10-15'))).toEqual([])
  })

  it('never announces a price that doubles or halves in a month', () => {
    expect(build(MARKETS.flatMap((m) => [rice('2026-10-15', m, 4800), rice('2026-11-15', m, 1200)]))).toEqual([])
  })

  it('keeps business news and drops tragedy and crime', () => {
    expect(newsTopic('Naira closes at N1,396/$')?.topic).toBe('dollar')
    expect(newsTopic('CBN explains new exchange rate')?.topic).toBe('dollar')
    expect(newsTopic('Petrol tanker explosion kills 12 traders')).toBeNull()
    expect(newsTopic('Super Eagles name squad')).toBeNull()
    // Both reached the 2026-12-29 preview.
    expect(newsTopic('Poor electricity: Why Tinubu must quit 2027 race now - NDC')).toBeNull()
    expect(newsTopic('PMS tanker falls on Lagos-Ibadan Expressway')).toBeNull()
  })

  it('shows one paper per story and never interprets news', () => {
    const items = build([], [story('Naira records strongest Christmas Eve appreciation', 2), story('Naira records its strongest Christmas appreciation', 1)])
    expect(items).toHaveLength(1)
    expect(items[0]!.meaning).toBe('')
  })

  it("puts the dollar first, and a state's own food in place of the country's", () => {
    const item = (topic: string, placeId: string, changePct: number) => ({ kind: 'price', topic, placeId, changePct, at: now })
    const all = [item('food', 'ng', -9), item('food', 'ng/borno', 6), item('oil', 'ng', 7), item('dollar', 'ng', 0)]
    expect(arrange(all, 'ng/borno').map((i) => `${i.topic} ${i.placeId}`)).toEqual(['dollar ng', 'oil ng', 'food ng/borno'])
  })
})
