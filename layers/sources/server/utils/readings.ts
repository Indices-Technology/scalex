/**
 * Market numbers from official, public sources, mapped to one shape. Fetch and map only: checking and
 * storing is evidence's job (ingest.ts), and what a change means is think's (pulse.ts).
 * Not used on purpose: FRED (terms: non-commercial only) and black-market dollar rates (no lawful feed).
 */
import { cpiFromDownload, newestCpi } from './nbs'
import { WORLD, placeChain, seriesName, slugify, unitOf, type PlaceDef } from './dataCatalog'

export interface Reading {
  /** What is measured: 'fx.usd', 'food.rice_imported', 'food.maize.wholesale'. */
  series: string
  name: string
  /** Country down to the exact place measured. */
  place: PlaceDef[]
  /** YYYY-MM-DD the number is FOR, not when we fetched it. */
  at: string
  value: number
  unit: string
}

const agent = { 'user-agent': 'Mozilla/5.0 (ScaleX data reader)' }
async function get(url: string, ms = 45_000) {
  const res = await fetch(url, { headers: agent, signal: AbortSignal.timeout(ms) })
  if (!res.ok) throw new Error(`${new URL(url).host} answered ${res.status}`)
  return res
}
export const isDay = (s: string) => /^\d{4}-\d{2}-\d{2}$/.test(s) && !Number.isNaN(Date.parse(s)) && new Date(s).toISOString().startsWith(s)
const sane = (r: Reading) => Number.isFinite(r.value) && r.value > 0 && isDay(r.at)

// ── Central Bank of Nigeria: official rates, every working day since 2001 ───────────────────────
const CBN: Record<string, string> = { 'US DOLLAR': 'usd', 'POUNDS STERLING': 'gbp', 'POUND STERLING': 'gbp', EURO: 'eur', 'YUAN/RENMINBI': 'cny' }

export function parseCbn(rows: { id: number; currency: string; ratedate: string; centralrate: string }[], since: string): Reading[] {
  const place = placeChain('ng')
  return rows
    .filter((r) => CBN[r.currency?.trim()] && r.ratedate >= since)
    // ~100 days were entered twice; ingest keeps the last one it sees, so make that the latest entry.
    .sort((a, b) => a.id - b.id)
    .map((r) => {
      const code = CBN[r.currency.trim()]!
      return { series: `fx.${code}`, name: seriesName(`fx.${code}`, code), place, at: r.ratedate.slice(0, 10), value: Number(r.centralrate), unit: unitOf('NGN', code) }
    })
    .filter(sane)
}

// ── US Energy Information Administration: Brent crude, daily, a few days behind ─────────────────
export function parseEia(body: { response?: { data?: { period: string; value: string | number }[] } }): Reading[] {
  return (body.response?.data ?? [])
    .map((r) => ({ series: 'oil.brent', name: seriesName('oil.brent', 'Brent'), place: WORLD, at: r.period, value: Number(r.value), unit: unitOf('USD', 'barrel') }))
    .filter(sane)
}

// ── UN World Food Programme market prices, monthly, ~2 weeks behind, since 2002 ─────────────────
export function csvRow(line: string): string[] {
  const out: string[] = []
  let cell = ''
  let quoted = false
  for (const ch of line) {
    if (ch === '"') quoted = !quoted
    else if (ch === ',' && !quoted) {
      out.push(cell)
      cell = ''
    } else cell += ch
  }
  return [...out, cell]
}

export function parseWfp(csv: string, since: string): Reading[] {
  const [head, ...lines] = csv.split(/\r?\n/).filter(Boolean)
  const col = Object.fromEntries(csvRow(head ?? '').map((h, i) => [h.trim(), i]))
  const missing = ['date', 'admin1', 'admin2', 'market', 'category', 'commodity', 'unit', 'pricetype', 'price', 'currency'].filter((h) => !(h in col))
  if (missing.length) throw new Error(`WFP file changed: no ${missing.join(', ')} column`)
  const places = new Map<string, PlaceDef[]>()
  return lines.flatMap((line) => {
    // Rows start with the date, so old ones are skipped without parsing.
    if (line.slice(0, 10) < since) return []
    const c = csvRow(line)
    const v = (h: string) => (c[col[h]!] ?? '').trim()
    if (v('currency') !== 'NGN' || !['Retail', 'Wholesale'].includes(v('pricetype'))) return []
    const key = `${v('admin1')}|${v('admin2')}|${v('market')}`
    if (!places.has(key)) places.set(key, placeChain('ng', { state: v('admin1'), lga: v('admin2'), market: v('market') }))
    const series = `${v('category') === 'non-food' ? 'goods' : 'food'}.${slugify(v('commodity'), '_')}${v('pricetype') === 'Wholesale' ? '.wholesale' : ''}`
    const r: Reading = { series, name: seriesName(series, v('commodity')), place: places.get(key)!, at: v('date'), value: Number(v('price')), unit: unitOf('NGN', v('unit')) }
    return sane(r) ? [r] : []
  })
}

/** How to collect each source we fetch ourselves (ids match DATA_SOURCES). `since` limits how far back to go. */
export const COLLECTORS: Record<string, (since: string) => Promise<Reading[]>> = {
  cbn: async (since) => parseCbn(await (await get('https://www.cbn.gov.ng/api/GetAllExchangeRates')).json(), since),
  eia: async (since) => {
    const key = process.env.EIA_API_KEY
    if (!key) throw new Error('EIA_API_KEY is not set')
    const out: Reading[] = []
    // 5,000 rows is the most one call returns; the whole history is about 10,000.
    for (let offset = 0; ; offset += 5000) {
      const q = `frequency=daily&data[0]=value&facets[series][]=RBRTE&start=${since}&sort[0][column]=period&sort[0][direction]=asc&offset=${offset}&length=5000`
      const body = await (await get(`https://api.eia.gov/v2/petroleum/pri/spt/data/?api_key=${encodeURIComponent(key)}&${q}`)).json()
      out.push(...parseEia(body))
      if ((body.response?.data?.length ?? 0) < 5000) return out
    }
  },
  wfp: async (since) => {
    // The file's address changes when HDX moves it, so ask for the current one.
    const meta = await (await get('https://data.humdata.org/api/3/action/package_show?id=wfp-food-prices-for-nigeria')).json()
    const file = meta.result?.resources?.find((r: { name: string; url: string }) => /food prices/i.test(r.name))
    if (!file) throw new Error('WFP price file not found on HDX')
    return parseWfp(await (await get(file.url)).text(), since)
  },
  nbs: async (since) => {
    const page = await (await get('https://microdata.nigerianstat.gov.ng/index.php/catalog/154/related-materials')).text()
    const file = Buffer.from(await (await get(newestCpi(page))).arrayBuffer())
    return cpiFromDownload(file).filter((r) => r.at >= since && sane(r))
  },
}
