/**
 * The market pulse from live sources, right now. Reads public sources only: no database, no AI, no cost.
 *   npx tsx scripts/pulse-check.ts
 */
import { DATA_SOURCES } from '../layers/sources/server/utils/dataCatalog'
import { fetchHeadlines } from '../layers/sources/server/utils/news'
import { COLLECTORS } from '../layers/sources/server/utils/readings'
import { placeIdOf, planIngest } from '../layers/evidence/server/utils/ingest'
import { buildPulse } from '../layers/think/server/utils/pulse'
import type { Fact } from '../layers/evidence/server/services/marketData.service'

const today = new Date().toISOString().slice(0, 10)
const since = new Date(Date.now() - 200 * 864e5).toISOString().slice(0, 10)
const headlines = fetchHeadlines(72)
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
for (const i of buildPulse('ng', facts.flat(), await headlines)) {
  console.log(`[${i.placeId} ${i.topic}] ${i.title}`)
  if (i.meaning) console.log(`    ${i.meaning}`)
  console.log(`    ${[i.coverage, i.at.slice(0, 10), i.source].filter(Boolean).join(' · ')}`)
}
