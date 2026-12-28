/**
 * The market pulse from live sources, right now. Reads public sources only: no database, no AI, no cost.
 *   npx tsx scripts/pulse-check.ts          the live findings
 *   npx tsx scripts/pulse-check.ts posts    the posts of the last 7 days, as they would have gone out
 */
import { DATA_SOURCES } from '../layers/sources/server/utils/dataCatalog'
import { fetchHeadlines } from '../layers/sources/server/utils/news'
import { COLLECTORS } from '../layers/sources/server/utils/readings'
import { placeIdOf, planIngest } from '../layers/evidence/server/utils/ingest'
import { buildPulse } from '../layers/analytics/server/utils/pulse'
import { choosePosts, type Posted } from '../layers/analytics/server/utils/pulsePost'
import type { Fact } from '../layers/evidence/server/services/marketData.service'

const today = new Date().toISOString().slice(0, 10)
const since = new Date(Date.now() - 200 * 864e5).toISOString().slice(0, 10)
const headlines = fetchHeadlines(process.argv[2] === 'posts' ? 240 : 72)
const facts = await Promise.all(
  Object.entries(COLLECTORS).map(async ([id, collect]): Promise<Fact[]> => {
    const source = DATA_SOURCES.find((s) => s.id === id)!
    try {
      const readings = await collect(since)
      const plan = planIngest(readings, [], { autoPublish: true, today })
      console.log(`${id}: ${readings.length} numbers, latest ${readings.map((r) => r.at).sort().at(-1)}, ${plan.filter((p) => p.status === 'HELD').length} held`)
      const by = new Map(readings.map((r) => [`${r.series}|${placeIdOf(r)}`, r]))
      return plan.filter((p) => p.status === 'PUBLISHED').map((p) => {
        const r = by.get(`${p.seriesId}|${p.placeId}`)!
        return { series: r.series, name: r.name, placeId: p.placeId, places: r.place.slice(1).map((x) => x.name), at: p.at, value: p.value, unit: p.unit, source: source.name, sourceUrl: source.url }
      })
    } catch (e) {
      console.log(`${id}: ${(e as Error).message}`)
      return []
    }
  }),
)
console.log(`news: ${(await headlines).length} headlines\n`)
if (process.argv[2] === 'posts') {
  const posted: Posted[] = []
  const [all, heads] = [facts.flat(), await headlines]
  for (let d = 6; d >= 0; d--) {
    const now = new Date(Date.now() - d * 864e5)
    const until = now.toISOString()
    const known = heads.filter((h) => h.published && h.published <= until && Date.parse(h.published) > now.getTime() - 72 * 3600_000)
    // ponytail: assumes a number is known on its own day; WFP really arrives weeks later.
    const live = buildPulse('ng', all.filter((x) => x.at <= until.slice(0, 10)), known, now).map((i) => ({ ...i, at: new Date(i.at) }))
    for (const p of choosePosts(live, posted, now)) {
      posted.push({ ...p, postedAt: now })
      console.log(`──── ${until.slice(0, 10)}\n${p.text}\n`)
    }
  }
  process.exit()
}
for (const i of buildPulse('ng', facts.flat(), await headlines)) {
  console.log(`[${i.placeId} ${i.topic}] ${i.title}`)
  if (i.meaning) console.log(`    ${i.meaning}`)
  console.log(`    ${[i.coverage, i.at.slice(0, 10), i.source].filter(Boolean).join(' · ')}`)
}
