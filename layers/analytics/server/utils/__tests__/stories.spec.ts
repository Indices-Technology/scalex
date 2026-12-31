import { describe, it, expect } from 'vitest'
import { editionIsFresh, inflationNumbers, inflationPage, inflationStories, storyPost, type IndexRow, type InflationNumbers } from '../stories'
import { choosePosts, type Posted } from '../pulsePost'

// NBS, November 2026. It published 17.94% food and 13.92% overall, 14.21% and 17.33% a year before.
const row = (series: string, at: string, value: number, placeId = 'ng', place = 'Nigeria'): IndexRow => ({ series, at, value, placeId, place })
const NOV: IndexRow[] = [
  row('cpi.food', '2026-11-01', 151.31112), row('cpi.food', '2026-10-01', 151.13071), row('cpi.food', '2025-11-01', 128.29), row('cpi.food', '2024-11-01', 112.332),
  row('cpi.all', '2026-11-01', 148.62832), row('cpi.all', '2025-11-01', 130.46615), row('cpi.all', '2024-11-01', 111.19825),
  row('cpi.food', '2026-11-01', 156.3529, 'ng/lagos', 'Lagos'), row('cpi.food', '2025-11-01', 127.8763, 'ng/lagos', 'Lagos'),
  row('cpi.all', '2026-11-01', 147.3308, 'ng/lagos', 'Lagos'), row('cpi.all', '2025-11-01', 130.5069, 'ng/lagos', 'Lagos'),
]
const numbers = inflationNumbers('ng', NOV)!
const tell = (over: Partial<InflationNumbers> = {}) => inflationStories('ng', { ...numbers, ...over })
const say = (slug: string, over?: Partial<InflationNumbers>) => tell(over).find((s) => s.slug === slug)

describe('inflation stories', () => {
  it('works out the same rates NBS published', () => {
    const r = (x: number | null) => Math.round(x! * 100) / 100
    expect([numbers.food.rate, numbers.food.before, numbers.all.rate, numbers.all.before, numbers.foodMonth].map(r)).toEqual([17.94, 14.21, 13.92, 17.33, 0.12])
    expect(numbers.states.map((s) => [s.slug, r(s.food), r(s.all)])).toEqual([['lagos', 22.27, 12.89]])
  })

  it('turns the rate into money', () => {
    const s = say('food-money')!
    expect(s.title).toBe('₦10,000 of food last year costs ₦11,790 now')
    expect(s.paragraphs.join(' ')).toContain('it now buys what about ₦8,480 bought last year')
    expect(say('if-you-sell')!.paragraphs.join(' ')).toContain('₦8,780')
    expect(say('kitchen-vs-news')!.title).toBe('The news says 13.9%. Your kitchen says 17.9%.')
  })

  it('tells only what still holds', () => {
    expect(say('slower-not-cheaper', { all: { rate: 17, before: 14 } })).toBeUndefined()
    expect(say('rising-faster', { all: { rate: 17, before: 14 } })).toBeDefined()
    expect(say('kitchen-vs-news', { food: { rate: 10, before: null } })).toBeUndefined()
    expect(tell({ food: { rate: -3, before: 5 }, all: { rate: -2, before: 5 } }).map((s) => s.slug)).toEqual(['this-month'])
    // One state is not enough to name the highest.
    expect(say('your-state')).toBeUndefined()
    const states = Array.from({ length: 37 }, (_, i) => ({ slug: `s${i}`, name: `State ${i}`, food: 9 + i / 2, all: 10 }))
    expect(say('your-state', { states })!.title).toBe('Food prices rose fastest in State 36: 27.0% in one year')
  })

  it('sends a page a client can show without knowing the topic', () => {
    const p = inflationPage('ng', 'Nigeria', { ...numbers, states: [{ slug: 'fct', name: 'FCT', food: 22.67, all: 24 }] })
    expect(p.meta.description).toContain('now costs about ₦11,790')
    expect(p.calculator!.options[1]).toMatchObject({ slug: 'fct', name: 'Abuja (FCT)', result: 'The same food in Abuja (FCT) now costs about' })
    expect(p.table!.rows).toEqual([['Abuja (FCT)', '+22.7%', '₦12,270']])
  })

  it('has nothing to say without a year to compare', () => {
    expect(inflationNumbers('ng', NOV.filter((r) => r.at !== '2025-11-01'))).toBeNull()
    expect(inflationNumbers('ng', [])).toBeNull()
  })

  it('posts one story a day, in order, and keeps a place for it among the news', () => {
    const now = new Date('2027-01-01T08:00:00Z')
    const source = { name: 'NBS', url: 'https://nbs' }
    const posts = tell().map((s) => ({ id: s.id, kind: 'story', topic: 'inflation', title: s.title, seriesId: null, direction: null, text: storyPost(s, source), source: 'NBS', sourceUrl: 'https://nbs', at: now }))
    const news = (id: string, topic: string, title: string) => ({ id, kind: 'news', topic, title, placeId: 'ng', seriesId: null, direction: null, changePct: null, value: null, unit: null, meaning: '', method: 'x', affects: [], coverage: null, source: 'Punch', sourceUrl: 'https://p', at: now })
    const live = [news('n1', 'petrol', 'Dangote cuts petrol price again'), news('n2', 'imports', 'Customs opens new terminal'), news('n3', 'power', 'Solar panels tariff reviewed')]
    const out = choosePosts(live, [], now, posts)
    expect(out.map((p) => p.id)).toEqual([posts[0]!.id, 'n1', 'n2'])
    const done: Posted[] = out.map((p) => ({ ...p, postedAt: new Date(now.getTime() - 5 * 3600_000) }))
    expect(choosePosts(live, done, now, posts)).toEqual([])
    expect(choosePosts([], done, new Date(now.getTime() + 864e5), posts).map((p) => p.id)).toEqual([posts[1]!.id])
    expect(posts[0]!.text.endsWith('Source: NBS\nhttps://nbs')).toBe(true)
  })

  it('stops posting an edition once it is old', () => {
    expect(editionIsFresh('2026-11-01', new Date('2027-01-10'))).toBe(true)
    expect(editionIsFresh('2026-11-01', new Date('2027-02-10'))).toBe(false)
  })
})
