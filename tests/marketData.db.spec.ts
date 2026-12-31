// The whole pipeline against a real, throwaway Postgres. Skipped unless TEST_DATABASE_URL is set:
//   TEST_DATABASE_URL=postgresql://test@127.0.0.1:5432/scalex_test npx vitest run tests/marketData.db.spec.ts
// (migrate it first: DIRECT_URL=<same> npx prisma migrate deploy). It writes, so never give it a real database.
import { describe, it, expect, beforeAll, vi } from 'vitest'

const url = process.env.TEST_DATABASE_URL
if (url && !/@(localhost|127\.0\.0\.1)[:/]/.test(url)) throw new Error('TEST_DATABASE_URL must be on this computer')
if (url) process.env.DATABASE_URL = url

describe.skipIf(!url)('market data pipeline on a database', async () => {
  if (!url) return
  const { prisma } = await import('../layers/core/server/utils/db')
  const { DATA_SOURCES, placeChain } = await import('../layers/sources/server/utils/dataCatalog')
  const { COLLECTORS } = await import('../layers/sources/server/utils/readings')
  const { marketDataService: data } = await import('../layers/evidence/server/services/marketData.service')
  const { pulseService: pulse } = await import('../layers/analytics/server/services/pulse.service')

  const day = (ago: number) => new Date(Date.now() - ago * 864e5).toISOString().slice(0, 10)
  const usd = (ago: number, value: number) => ({ series: 'fx.usd', name: 'Dollar', place: placeChain('ng'), at: day(ago), value, unit: 'NGN per USD' })

  beforeAll(async () => {
    vi.spyOn(console, 'error').mockImplementation(() => {})
    await prisma.$executeRaw`TRUNCATE "DataSource", "Place", "Series", "Observation", "CollectionRun", "Headline", "PulseItem" CASCADE`
    DATA_SOURCES.push({ id: 'bureau', name: 'Test Bureau', url: 'https://b', licence: 'Agreement', credit: 'Source: Test Bureau', country: 'ng', tenant: 'bureau-key', autoPublish: false, lateAfterDays: 45 })
  })

  it('collects, repeats without doubling, corrects without forgetting, and publishes', async () => {
    COLLECTORS.cbn = async () => [usd(9, 1400), usd(1, 1470)]
    expect(await data.collect('cbn')).toMatchObject({ added: 2, revised: 0, held: 0 })
    expect(await data.collect('cbn')).toMatchObject({ added: 0, revised: 0, held: 0 })
    await pulse.publish('ng')
    expect((await pulse.live('ng'))[0]).toMatchObject({ direction: 'up', changePct: 5 })

    COLLECTORS.cbn = async () => [usd(9, 1400), usd(1, 1330)]
    expect(await data.collect('cbn')).toMatchObject({ added: 0, revised: 1 })
    expect(await prisma.observation.count({ where: { seriesId: 'fx.usd' } })).toBe(3)
    await pulse.publish('ng')
    const [item] = await pulse.live('ng')
    expect(item).toMatchObject({ direction: 'down', changePct: -5 })
    expect((await pulse.one(item!.id)).title).toMatch(/^Dollar down/)
    expect((await data.history('fx.usd', 'ng', day(30), day(0))).lines[0]!.points.map((p) => p.median)).toEqual([1400, 1330])

    const page = await pulse.topic('ng', 'dollar')
    expect(page).toMatchObject({ name: 'Dollar', latest: { direction: 'down' } })
    expect(page.line!.points.map((p) => p.value)).toEqual([1400, 1330])
    await expect(pulse.topic('ng', 'gold')).rejects.toThrow(/not found/)
  })

  it('tells the inflation stories from stored numbers, for the country and its states', async () => {
    const { storyService } = await import('../layers/analytics/server/services/story.service')
    await expect(storyService.topic('ng', 'inflation')).rejects.toThrow(/not found/)
    expect(await storyService.posts('ng')).toEqual([])
    const month = (back: number) => { const d = new Date(); return new Date(Date.UTC(d.getUTCFullYear(), d.getUTCMonth() - back, 1)).toISOString().slice(0, 10) }
    const cpi = (series: string, at: string, value: number, state?: string) => ({ series, name: series, place: placeChain('ng', { state }), at, value, unit: 'INDEX 2024=100' })
    COLLECTORS.nbs = async () => [undefined, 'Lagos'].flatMap((s) => [cpi('cpi.food', month(13), 100, s), cpi('cpi.food', month(1), s ? 130 : 120, s), cpi('cpi.all', month(13), 100, s), cpi('cpi.all', month(1), 110, s)])
    expect(await data.collect('nbs')).toMatchObject({ added: 8, held: 0 })
    const t = await storyService.topic('ng', 'inflation')
    expect(t.calculator!.options.map((o) => [o.slug, o.name, Math.round(o.times * 100)])).toEqual([['', 'All of Nigeria', 120], ['lagos', 'Lagos', 130]])
    expect((await storyService.list('ng')).map((x) => x.topic)).toEqual(['inflation'])
    expect(await storyService.list('xx')).toEqual([])
    expect(t.stories[0]!.title).toBe('₦10,000 of food last year costs ₦12,000 now')
    expect((await pulse.posts('ng', [])).map((p) => p.kind)).toEqual(['price', 'story'])
    await expect(storyService.topic('ng', 'gold')).rejects.toThrow(/not found/)
  })

  it("keeps a person's words and a person's withdrawal through the next run", async () => {
    const [item] = await pulse.live('ng')
    await prisma.pulseItem.update({ where: { id: item!.id }, data: { meaning: 'Mine', meaningBy: 'PERSON' } })
    await pulse.publish('ng')
    expect((await pulse.live('ng'))[0]!.meaning).toBe('Mine')
    await prisma.pulseItem.update({ where: { id: item!.id }, data: { status: 'WITHDRAWN' } })
    await pulse.publish('ng')
    expect(await pulse.live('ng')).toEqual([])
    await expect(pulse.one(item!.id)).rejects.toThrow(/not found/)
  })

  it('records a failure, frees the source, and never runs one source twice at once', async () => {
    COLLECTORS.cbn = async () => { throw new Error('down') }
    expect(await data.collect('cbn')).toEqual({ error: 'down' })
    expect((await data.health()).sources.find((s) => s.id === 'cbn')!.lastRun).toMatchObject({ status: 'FAILED', error: 'down' })
    COLLECTORS.cbn = () => new Promise((r) => setTimeout(() => r([usd(1, 1330)]), 300))
    const both = await Promise.all([data.collect('cbn'), data.collect('cbn')])
    expect(both.filter((r) => 'error' in r)).toHaveLength(1)
  })

  it("holds a partner's numbers until released, and only takes them from that partner", async () => {
    await prisma.series.create({ data: { id: 'food.rice_local', name: 'Local rice', category: 'food' } })
    const month = (back: number) => { const d = new Date(); d.setUTCDate(1); d.setUTCMonth(d.getUTCMonth() - back); return d.toISOString().slice(0, 7) }
    const rows = ['Jos North', 'Jos South', 'Bassa', 'Mangu', 'Shendam'].flatMap((l) => [`food.rice_local,Plateau,${l},,${month(1)},1000,kg`, `food.rice_local,Plateau,${l},,${month(0)},1200,kg`])
    const csv = ['series,state,lga,market,date,value,unit', ...rows, 'food.rice_local,Nowhere,X,,2026-11,5,kg'].join('\n')
    await expect(data.submit('someone-else', 'bureau', csv, false)).rejects.toThrow(/not found/)
    expect(await data.submit('bureau-key', 'bureau', csv, true)).toMatchObject({ saved: false, good: 10, bad: 1 })
    expect(await prisma.observation.count({ where: { sourceId: 'bureau' } })).toBe(0)

    const sent = await data.submit('bureau-key', 'bureau', csv, false)
    if (!('runId' in sent)) throw new Error('not saved')
    expect(sent).toMatchObject({ saved: true, held: 10, added: 0 })
    await pulse.publish('ng')
    expect(await pulse.live('ng/plateau')).toEqual([])
    expect(await data.held(sent.runId!)).toHaveLength(10)

    expect(await data.review(sent.runId!, true)).toBe(10)
    await pulse.publish('ng')
    expect((await pulse.live('ng/plateau'))[0]).toMatchObject({ changePct: 20, source: 'Test Bureau', coverage: '5 local governments in Plateau' })
    expect((await data.places('ng/plateau')).length).toBe(5)
    expect((await data.history('food.rice_local', 'ng/plateau', day(90), day(0))).lines[0]!.points.map((p) => p.markets)).toEqual([5, 5])
  })
})
