/**
 * National Bureau of Statistics: the consumer price index, monthly, about two weeks after the month ends.
 * Each edition is a ZIP holding a PDF and an Excel file. The Excel has the country since 2023 and every state
 * for this month, last month and the same month a year ago. Fetch and map only (see readings.ts).
 */
import { inflateRawSync } from 'node:zlib'
import { placeChain, seriesName } from './dataCatalog'
import type { Reading } from './readings'

/** A ZIP's files by name. An .xlsx is a ZIP too, so this opens both. */
export function openZip(zip: Buffer): Map<string, Buffer> {
  const end = zip.lastIndexOf(Buffer.from([0x50, 0x4b, 5, 6]))
  if (end < 0) throw new Error('Not a ZIP file')
  const out = new Map<string, Buffer>()
  let at = zip.readUInt32LE(end + 16)
  for (let n = zip.readUInt16LE(end + 10); n > 0; n--) {
    const [method, size, name, extra, comment, start] = [zip.readUInt16LE(at + 10), zip.readUInt32LE(at + 20), zip.readUInt16LE(at + 28), zip.readUInt16LE(at + 30), zip.readUInt16LE(at + 32), zip.readUInt32LE(at + 42)]
    const from = start + 30 + zip.readUInt16LE(start + 26) + zip.readUInt16LE(start + 28)
    const body = zip.subarray(from, from + size)
    out.set(zip.toString('utf8', at + 46, at + 46 + name), method ? inflateRawSync(body, { maxOutputLength: 60_000_000 }) : body)
    at += 46 + name + extra + comment
  }
  return out
}

type Row = Record<string, string>
const plain = (s: string) => s.replace(/&lt;/g, '<').replace(/&gt;/g, '>').replace(/&quot;/g, '"').replace(/&#39;|&apos;/g, "'").replace(/&amp;/g, '&')

/** The visible sheets of an Excel file, each a list of rows keyed by column letter. Empty rows are left out. */
export function readSheets(xlsx: Buffer): Row[][] {
  const files = openZip(xlsx)
  const text = (name: string) => files.get(name)?.toString('utf8') ?? ''
  const shared = [...text('xl/sharedStrings.xml').matchAll(/<si>([\s\S]*?)<\/si>/g)].map((m) => plain([...m[1]!.matchAll(/<t(?: [^>]*)?>([^<]*)/g)].map((t) => t[1]).join('')))
  const attr = (tag: string, name: string) => tag.match(new RegExp(`\\b${name}="([^"]*)"`))?.[1] ?? ''
  const target = new Map([...text('xl/_rels/workbook.xml.rels').matchAll(/<Relationship [^>]*>/g)].map(([t]) => [attr(t, 'Id'), attr(t, 'Target').replace(/^\/?(xl\/)?/, 'xl/')]))
  return [...text('xl/workbook.xml').matchAll(/<sheet [^>]*>/g)]
    .filter(([t]) => !/state="(hidden|veryHidden)"/.test(t))
    .map(([t]) =>
      [...text(target.get(attr(t, 'r:id')) ?? '').matchAll(/<row [^>]*?(?:\/>|>([\s\S]*?)<\/row>)/g)].flatMap(([, cells]) => {
        const row: Row = {}
        for (const [, col, attrs, body] of (cells ?? '').matchAll(/<c r="([A-Z]+)\d+"([^>]*?)(?:\/>|>([\s\S]*?)<\/c>)/g)) {
          const v = body?.match(/<v>([^<]*)<\/v>/)?.[1]
          if (v !== undefined) row[col!] = (/t="s"/.test(attrs!) ? shared[Number(v)]! : plain(v)).trim()
        }
        return Object.keys(row).length ? [row] : []
      }),
    )
}

const MONTHS = ['jan', 'feb', 'mar', 'apr', 'may', 'jun', 'jul', 'aug', 'sep', 'oct', 'nov', 'dec']
const colOf = (row: Row, match: RegExp) => Object.keys(row).find((c) => match.test(row[c]!))
const next = (col: string) => String.fromCharCode(col.charCodeAt(0) + 1)

export function parseNbsCpi(xlsx: Buffer): Reading[] {
  const sheets = readSheets(xlsx)
  const titled = (match: RegExp) => sheets.find((rows) => rows.slice(0, 2).some((r) => Object.values(r).some((v) => match.test(v))))
  const national = titled(/composite consumer price index/i)
  const states = titled(/state consumer price index/i)
  if (!national || !states) throw new Error('NBS file changed: the national or the state table is missing')
  /** The base year is part of the unit: when NBS starts a new base, old and new are never compared. */
  const unit = (rows: Row[]) => {
    const base = rows.slice(0, 3).flatMap((r) => Object.values(r)).join(' ').match(/(\d{4})\s*=\s*100/)?.[1]
    if (!base) throw new Error('NBS file changed: no base year')
    return `INDEX ${base}=100`
  }
  const out: Reading[] = []
  const add = (series: string, place: Reading['place'], at: string, raw: string | undefined, u: string) =>
    out.push({ series, name: seriesName(series, series), place, at, value: Number(raw), unit: u })

  const head = national.find((r) => colOf(r, /^all items index$/i))
  const [all, food] = [head && colOf(head, /^all items index$/i), head && colOf(head, /^food$/i)]
  if (!all || !food) throw new Error('NBS file changed: no national food column')
  let year = ''
  for (const r of national) {
    if (/^\d{4}$/.test(r.A ?? '')) year = r.A!
    const month = MONTHS.indexOf((r.B ?? '').slice(0, 3).toLowerCase())
    if (!year || month < 0) continue
    const at = `${year}-${String(month + 1).padStart(2, '0')}-01`
    add('cpi.all', placeChain('ng'), at, r[all], unit(national))
    add('cpi.food', placeChain('ng'), at, r[food], unit(national))
  }

  const labels = states.findIndex((r) => /^state$/i.test(r.B ?? ''))
  const dates = Object.entries(states[labels - 1] ?? {}).filter(([, v]) => /^\d{5}$/.test(v))
  if (dates.length < 2) throw new Error('NBS file changed: no months over the state table')
  for (const [col, serial] of dates) {
    if (!/^food$/i.test(states[labels]![col] ?? '') || !/^all items$/i.test(states[labels]![next(col)] ?? '')) throw new Error('NBS file changed: state columns moved')
    // Excel counts days from 1899-12-30.
    const at = new Date((Number(serial) - 25569) * 864e5).toISOString().slice(0, 10)
    for (const r of states.slice(labels + 1)) {
      // The table ends with a note, which has no numbers.
      if (!r.B || r[col] === undefined) continue
      const place = placeChain('ng', { state: r.B })
      add('cpi.food', place, at, r[col], unit(states))
      add('cpi.all', place, at, r[next(col)], unit(states))
    }
  }
  return out
}

/** The newest edition on the index's page: the highest file number. */
export function newestCpi(page: string): string {
  const files = [...page.matchAll(/<a [^>]*>/g)].flatMap(([tag]) => {
    const [url, id] = tag.match(/https:\/\/microdata\.nigerianstat\.gov\.ng\/[^"]*\/download\/(\d+)/) ?? []
    return url && /title="[^"]*CPI[^"]*\.(zip|xlsx)"/i.test(tag) ? [{ url, id: Number(id) }] : []
  })
  if (!files.length) throw new Error('No price index file on the NBS page')
  return files.reduce((a, b) => (b.id > a.id ? b : a)).url
}

export function cpiFromDownload(file: Buffer): Reading[] {
  const files = openZip(file)
  if (files.has('xl/workbook.xml')) return parseNbsCpi(file)
  const xlsx = [...files].find(([name]) => /\.xlsx$/i.test(name) && !name.includes('__MACOSX'))
  if (!xlsx) throw new Error('No Excel file in the NBS download')
  return parseNbsCpi(xlsx[1])
}
