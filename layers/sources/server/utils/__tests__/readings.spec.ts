import { describe, it, expect } from 'vitest'
import { parseCbn, parseEia, parseWfp } from '../readings'
import { placeChain } from '../dataCatalog'
import { parsePartnerCsv } from '../partnerCsv'

const HEAD = 'date,admin1,admin2,market,market_id,latitude,longitude,category,commodity,commodity_id,unit,priceflag,pricetype,currency,price,usdprice'
const row = (date: string, type = 'Retail', price = '4300') => `${date},Borno,"Maiduguri, Metro",Monday Market,1,1,1,cereals and tubers,Rice (imported),1,2.8 KG,aggregate,${type},NGN,${price},3`

describe('market readings', () => {
  it('reads the CBN rates we use, and the latest entry of a day entered twice comes last', () => {
    const usd = { currency: 'US DOLLAR ', ratedate: '2026-12-24' }
    const r = parseCbn(
      [
        { ...usd, id: 9, centralrate: '1396.9600' },
        { ...usd, id: 8, centralrate: '139.6' },
        { id: 7, currency: 'YEN', ratedate: '2026-12-24', centralrate: '8.6' },
        { id: 1, currency: 'US DOLLAR', ratedate: '2020-01-01', centralrate: '306' },
        { id: 6, currency: 'EURO', ratedate: '2026-12-24', centralrate: '' },
      ],
      '2026-10-01',
    )
    expect(r.map((x) => x.value)).toEqual([139.6, 1396.96])
    expect(r[1]).toMatchObject({ series: 'fx.usd', name: 'Dollar', at: '2026-12-24', unit: 'NGN per USD' })
    expect(r[1]!.place.at(-1)!.id).toBe('ng')
  })

  it('reads oil prices and skips blanks', () => {
    expect(parseEia({ response: { data: [{ period: '2026-12-22', value: '93.05' }, { period: '2026-12-25', value: '' }] } }).map((r) => r.value)).toEqual([93.05])
    expect(parseEia({})).toEqual([])
  })

  it('reads WFP prices down to the market, keeping wholesale apart', () => {
    const r = parseWfp([HEAD, row('2026-11-15'), row('2026-11-15', 'Wholesale'), row('2010-01-15'), row('2026-11-15', 'Retail', '0')].join('\n'), '2025-01-01')
    expect(r.map((x) => x.series)).toEqual(['food.rice_imported', 'food.rice_imported.wholesale'])
    expect(r[0]).toMatchObject({ value: 4300, unit: 'NGN per 2.8 KG' })
    expect(r[0]!.place.map((p) => p.id)).toEqual(['ng', 'ng/borno', 'ng/borno/maiduguri-metro', 'ng/borno/maiduguri-metro/monday-market'])
  })

  it('says so when the WFP file changes shape, instead of storing wrong numbers', () => {
    expect(() => parseWfp('day,cost\n2026-11-15,3', '2025-01-01')).toThrow(/WFP file changed/)
  })
})

describe('places', () => {
  it('knows the states however they are written, and refuses the rest', () => {
    expect(placeChain('ng', { state: 'akwa ibom state', lga: 'Uyo' }).at(-1)!.id).toBe('ng/akwa-ibom/uyo')
    expect(placeChain('ng', { state: 'Abuja' }).at(-1)!.name).toBe('FCT')
    expect(() => placeChain('ng', { state: 'Texas' })).toThrow(/not a state/)
    expect(() => placeChain('ng', { state: 'Lagos', market: 'Mile 12' })).toThrow(/local government/)
  })
})

describe('partner file', () => {
  const known = new Map([['food.rice_local', 'Local rice']])
  const read = (...rows: string[]) => parsePartnerCsv(['\uFEFFSeries,State,LGA,Market,Date,Value,Unit', ...rows].join('\r\n'), 'ng', known)

  it('keeps good rows and explains each bad one by line', () => {
    const { readings, problems } = read(
      'food.rice_local,Plateau,Jos North,,2026-11,"1,850",kg',
      'food.rice_local,Plateau,Jos North,,11/12/2026,1850,kg',
      'food.gari,Plateau,Jos North,,2026-11,900,kg',
      ',,,,,,',
      'food.rice_local,Platoo,Jos North,,2026-11,1850,kg',
      'food.rice_local,Plateau,Jos North,,2026-11,18.50.2,kg',
    )
    expect(readings).toHaveLength(1)
    expect(readings[0]).toMatchObject({ at: '2026-11-01', value: 1850, unit: 'NGN per KG' })
    expect(problems.map((p) => p.line)).toEqual([3, 4, 6, 7])
  })

  it('refuses a file without the needed columns', () => {
    expect(parsePartnerCsv('item,price\nrice,3', 'ng', known).problems[0]!.reason).toMatch(/No series, state/)
  })
})
