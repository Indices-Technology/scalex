import { describe, it, expect } from 'vitest'
import { choosePosts, pulsePost, type Posted } from '../pulsePost'
import type { PulseItem } from '../pulse'

const now = new Date('2026-12-26T08:00:00Z')
const item = (over: Partial<PulseItem> = {}) => ({
  id: 'dollar-ng-2026-12-24', placeId: 'ng', seriesId: 'fx.usd', kind: 'price' as const, topic: 'dollar', title: 'Dollar up 5% in a week, now ₦1,470', meaning: 'M.', method: 'x',
  direction: 'up' as const, changePct: 5, value: 1470, unit: 'NGN per USD', points: [], affects: [], coverage: 'Official rate', source: 'Central Bank of Nigeria', sourceUrl: 'https://cbn', expiresAt: '',
  ...over, at: now,
})
const news = (id: string, topic: string, title: string) => item({ id, kind: 'news', topic, title, seriesId: null, direction: null, changePct: null, meaning: '', coverage: null })
const posted = (i: ReturnType<typeof item>, daysAgo: number): Posted => ({ ...i, postedAt: new Date(now.getTime() - daysAgo * 864e5) })

describe('pulse posts', () => {
  it('states the fact, where it was measured and a tappable source', () => {
    const text = pulsePost(item({ topic: 'food', title: 'Yam up 8% in November, now ₦900 for 1 kg', coverage: '12 markets in Borno and Yobe' }))!
    expect(text).toContain('Yam up 8% in November, now ₦900 for 1 kg. Measured in 12 markets in Borno and Yobe.')
    expect(text.endsWith('Source: Central Bank of Nigeria\nhttps://cbn')).toBe(true)
  })

  it('stays quiet on a steady price or a link that is not a web address', () => {
    expect(pulsePost(item({ direction: 'steady' }))).toBeNull()
    expect(pulsePost(item({ sourceUrl: 'javascript:alert(1)' }))).toBeNull()
  })

  it('tells one price story a week, unless it turns round', () => {
    const next = item({ id: 'dollar-ng-2026-12-25' })
    expect(choosePosts([next], [posted(item(), 2)], now)).toEqual([])
    expect(choosePosts([next], [posted(item(), 8)], now)).toHaveLength(1)
    expect(choosePosts([item({ id: 'dollar-ng-2026-12-25', direction: 'down' })], [posted(item(), 2)], now)).toHaveLength(1)
    expect(choosePosts([item()], [posted(item(), 30)], now)).toEqual([])
  })

  it('posts at most three a day, two of them news, on different topics', () => {
    const live = [item(), item({ id: 'oil', seriesId: 'oil.brent', topic: 'oil' }), news('n1', 'petrol', 'Dangote cuts petrol price again'), news('n2', 'petrol', 'Marketers warn about diesel supply'), news('n3', 'imports', 'Customs opens new terminal'), news('n4', 'power', 'Solar panels tariff reviewed')]
    const out = choosePosts(live, [], now)
    expect(out.map((i) => i.id)).toEqual(['dollar-ng-2026-12-24', 'n1', 'n3'])
    expect(choosePosts(live, out.map((i) => posted(i, 0.2)), now)).toEqual([])
  })

  it('replaces a story a person turned down, and never offers it again', () => {
    const [a, b, c] = [news('n1', 'petrol', 'Dangote cuts petrol price again'), news('n2', 'imports', 'Customs opens new terminal'), news('n3', 'power', 'Solar panels tariff reviewed')]
    const said = [{ ...posted(a!, 0.1), skipped: true }, posted(b!, 0.1)]
    expect(choosePosts([a!, b!, c!], said, now).map((i) => i.id)).toEqual(['n3'])
  })

  it('leaves state findings out: they repeat the country one', () => {
    expect(choosePosts([item({ placeId: 'ng/borno', topic: 'food' })], [], now)).toEqual([])
  })
})
