/**
 * The file a partner sends (docs/DATA.md): series,state,lga,market,date,value,unit
 * Good rows are kept and bad ones listed with their line number, so a partner can fix just those.
 */
import { COUNTRIES, placeChain, unitOf } from './dataCatalog'
import { csvRow, isDay, type Reading } from './readings'

export interface Problem {
  line: number
  reason: string
}

const NEEDED = ['series', 'state', 'date', 'value', 'unit']

export function parsePartnerCsv(text: string, country: string, known: Map<string, string>): { readings: Reading[]; problems: Problem[] } {
  const lines = text.replace(/^\uFEFF/, '').split(/\r?\n/)
  const col = Object.fromEntries(csvRow(lines[0] ?? '').map((h, i) => [h.trim().toLowerCase(), i]))
  const missing = NEEDED.filter((h) => !(h in col))
  if (missing.length) return { readings: [], problems: [{ line: 1, reason: `No ${missing.join(', ')} column` }] }
  const readings: Reading[] = []
  const problems: Problem[] = []
  lines.slice(1).forEach((line, i) => {
    if (!line.replace(/[,\s]/g, '')) return
    const c = csvRow(line)
    const v = (h: string) => (c[col[h] ?? -1] ?? '').trim()
    try {
      const name = known.get(v('series'))
      if (!name) throw new Error(`"${v('series')}" is not in the catalogue`)
      const at = /^\d{4}-\d{2}$/.test(v('date')) ? `${v('date')}-01` : v('date')
      if (!isDay(at)) throw new Error(`Date "${v('date')}" should look like 2026-11-30 or 2026-11`)
      if (!/^(\d+|\d{1,3}(,\d{3})+)(\.\d+)?$/.test(v('value'))) throw new Error(`"${v('value')}" is not a number`)
      const value = Number(v('value').replaceAll(',', ''))
      if (value <= 0) throw new Error('The value must be more than 0')
      if (!v('unit')) throw new Error('No unit')
      if (!v('state')) throw new Error('No state')
      const place = placeChain(country, { state: v('state'), lga: v('lga'), market: v('market') })
      readings.push({ series: v('series'), name, place, at, value, unit: unitOf(COUNTRIES[country]!.currency, v('unit')) })
    } catch (e) {
      problems.push({ line: i + 2, reason: (e as Error).message })
    }
  })
  return { readings, problems }
}
