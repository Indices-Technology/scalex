import { deflateRawSync } from 'node:zlib'
import { describe, it, expect } from 'vitest'
import { cpiFromDownload, newestCpi } from '../nbs'

/** A real ZIP, small: each file compressed, then the list of files, then the end mark. */
function zip(files: Record<string, string | Buffer>) {
  const parts: Buffer[] = []
  const list: Buffer[] = []
  let at = 0
  for (const [name, data] of Object.entries(files)) {
    const body = deflateRawSync(Buffer.from(data))
    const head = Buffer.alloc(30)
    head.writeUInt32LE(0x04034b50, 0)
    head.writeUInt16LE(name.length, 26)
    const entry = Buffer.alloc(46)
    entry.writeUInt32LE(0x02014b50, 0)
    entry.writeUInt16LE(8, 10)
    entry.writeUInt32LE(body.length, 20)
    entry.writeUInt16LE(name.length, 28)
    entry.writeUInt32LE(at, 42)
    parts.push(head, Buffer.from(name), body)
    list.push(entry, Buffer.from(name))
    at += 30 + name.length + body.length
  }
  const end = Buffer.alloc(22)
  end.writeUInt32LE(0x06054b50, 0)
  end.writeUInt16LE(Object.keys(files).length, 10)
  end.writeUInt32LE(at, 16)
  return Buffer.concat([...parts, ...list, end])
}

const sheet = (rows: Record<string, string | number>[]) =>
  `<worksheet><sheetData>${rows.map((r, i) => `<row r="${i + 1}">${Object.entries(r).map(([c, v]) => (typeof v === 'number' ? `<c r="${c}${i + 1}"><v>${v}</v></c>` : `<c r="${c}${i + 1}" t="str"><v>${v}</v></c>`)).join('')}</row>`).join('')}</sheetData></worksheet>`
const NATIONAL = [
  { A: 'Table 1 Composite Consumer Price Index (Base: 2024 = 100)' },
  { C: 'All Items Index', H: 'All Items less Farm Produce', M: 'Food ' },
  { C: 'Monthly', M: 'Monthly' },
  { B: 'Weights', C: 100, M: 27.98 },
  { A: 2025, B: 'Dec', C: 131.2, M: 127.8 },
  { A: 2026, B: 'January', C: 127.39, M: 120.14 },
]
const STATES = [
  { A: 'Table 5 Combined Urban And Rural State Consumer Price Index' },
  { B: '(Base Period: 2024 = 100)' },
  { C: 45962, E: 46327, I: 'Annual Change' },
  { B: 'State', C: 'Food ', D: 'All Items', E: 'Food ', F: 'All Items', I: 'Food' },
  { B: 'Abuja', C: 129.9, D: 130.4, E: 159.3, F: 162.2, I: 22.6 },
  { B: 'Note: Indices may not be used for inter-state price comparison' },
]
const book = (national: Record<string, string | number>[], states = STATES) =>
  zip({
    'xl/workbook.xml': '<sheet name="Old" r:id="rId3" state="hidden"/><sheet name="Table1" r:id="rId1"/><sheet name="Table-5" r:id="rId2"/>',
    'xl/_rels/workbook.xml.rels': '<Relationship Id="rId1" Target="worksheets/sheet1.xml"/><Relationship Id="rId2" Target="worksheets/sheet2.xml"/><Relationship Id="rId3" Target="worksheets/sheet3.xml"/>',
    'xl/worksheets/sheet1.xml': sheet(national), 'xl/worksheets/sheet2.xml': sheet(states), 'xl/worksheets/sheet3.xml': sheet([{ A: 'Composite Consumer Price Index (Base: 1985 = 100)' }]),
  })

describe('NBS price index', () => {
  it('reads the country and the states from the Excel file inside the download', () => {
    const r = cpiFromDownload(zip({ 'CPI.pdf': 'x', 'cpi.xlsx': book(NATIONAL) }))
    const of = (series: string, place: string) => r.filter((x) => x.series === series && x.place.at(-1)!.id === place).map((x) => [x.at, x.value])
    expect(of('cpi.food', 'ng')).toEqual([['2025-12-01', 127.8], ['2026-01-01', 120.14]])
    expect(of('cpi.all', 'ng')).toEqual([['2025-12-01', 131.2], ['2026-01-01', 127.39]])
    expect(of('cpi.food', 'ng/fct')).toEqual([['2025-11-01', 129.9], ['2026-11-01', 159.3]])
    expect(of('cpi.all', 'ng/fct')).toEqual([['2025-11-01', 130.4], ['2026-11-01', 162.2]])
    expect(new Set(r.map((x) => x.unit))).toEqual(new Set(['INDEX 2024=100']))
  })

  it('stops, rather than guess, when a column moves', () => {
    expect(() => cpiFromDownload(book(NATIONAL.map((r) => ('M' in r && r.M === 'Food ' ? { ...r, M: 'Core' } : r)) as never))).toThrow(/no national food column/)
    expect(() => cpiFromDownload(book(NATIONAL, STATES.map((r) => ('D' in r && r.D === 'All Items' ? { ...r, D: 'Core' } : r)) as never))).toThrow(/columns moved/)
  })

  it('takes the newest index file on the page, not a PDF or another report', () => {
    const a = (title: string, id: number) => `<a class="download" title="${title}" href="https://microdata.nigerianstat.gov.ng/index.php/catalog/154/download/${id}">`
    expect(newestCpi(a('CPI_OCTOBER_2026.zip', 1441) + a('CPI_NOVEMBER 2026.zip', 1446) + a('CPI_Notes.pdf', 1450) + a('PMS.zip', 1451))).toMatch(/1446$/)
    expect(() => newestCpi('<a href="/x">')).toThrow(/No price index file/)
  })
})
