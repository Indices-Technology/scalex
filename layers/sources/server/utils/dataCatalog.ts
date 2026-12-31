/**
 * The catalogue behind the market data: who publishes, where, and what things are called.
 * A new partner (a state bureau of statistics) is one entry in DATA_SOURCES plus an API key.
 */
export interface DataSourceDef {
  id: string
  name: string
  url: string
  licence: string
  credit: string
  /** 2-letter country its rows belong to. */
  country: string
  /** Partners only: the API tenant allowed to send this source's numbers. */
  tenant?: string
  /** False = a person releases every number. Partners start here. */
  autoPublish: boolean
  lateAfterDays: number
}

// Terms and check dates: docs/SOURCES.md.
export const DATA_SOURCES: DataSourceDef[] = [
  {
    id: 'cbn', name: 'Central Bank of Nigeria', url: 'https://www.cbn.gov.ng/rates/ExchRateByCurrency.html', country: 'ng',
    licence: 'No reuse terms published', credit: 'Source: Central Bank of Nigeria', autoPublish: true, lateAfterDays: 6,
  },
  {
    id: 'eia', name: 'U.S. Energy Information Administration', url: 'https://www.eia.gov/dnav/pet/hist/RBRTED.htm', country: 'ng',
    licence: 'Public domain', credit: 'Source: U.S. Energy Information Administration', autoPublish: true, lateAfterDays: 12,
  },
  {
    id: 'wfp', name: 'World Food Programme', url: 'https://data.humdata.org/dataset/wfp-food-prices-for-nigeria', country: 'ng',
    licence: 'CC BY-IGO', credit: 'Source: World Food Programme price data (CC BY-IGO)', autoPublish: true, lateAfterDays: 75,
  },
  {
    id: 'nbs', name: 'National Bureau of Statistics', url: 'https://microdata.nigerianstat.gov.ng/index.php/catalog/154', country: 'ng',
    licence: 'No reuse terms found', credit: 'Source: National Bureau of Statistics, Nigeria', autoPublish: true, lateAfterDays: 80,
  },
]

const NG_STATES = [
  'Abia', 'Adamawa', 'Akwa Ibom', 'Anambra', 'Bauchi', 'Bayelsa', 'Benue', 'Borno', 'Cross River', 'Delta', 'Ebonyi', 'Edo', 'Ekiti', 'Enugu',
  'FCT', 'Gombe', 'Imo', 'Jigawa', 'Kaduna', 'Kano', 'Katsina', 'Kebbi', 'Kogi', 'Kwara', 'Lagos', 'Nasarawa', 'Niger', 'Ogun', 'Ondo', 'Osun',
  'Oyo', 'Plateau', 'Rivers', 'Sokoto', 'Taraba', 'Yobe', 'Zamfara',
]
export const COUNTRIES: Record<string, { name: string; currency: string; states: string[]; alias: Record<string, string> }> = {
  ng: { name: 'Nigeria', currency: 'NGN', states: NG_STATES, alias: { abuja: 'FCT', 'federal-capital-territory': 'FCT', 'fct-abuja': 'FCT' } },
}

export interface PlaceDef {
  id: string
  name: string
  kind: 'WORLD' | 'COUNTRY' | 'STATE' | 'LGA' | 'MARKET'
  parentId: string | null
}

export const slugify = (s: string, dash = '-') =>
  s.normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase().replace(/[^a-z0-9]+/g, dash).replace(new RegExp(`^${dash}|${dash}$`, 'g'), '')

export const WORLD: PlaceDef[] = [{ id: 'world', name: 'World', kind: 'WORLD', parentId: null }]

/** The chain of places down to the most exact one given. Throws on a state we don't know, or a gap in the chain. */
export function placeChain(country: string, at: { state?: string; lga?: string; market?: string } = {}): PlaceDef[] {
  const c = COUNTRIES[country]
  if (!c) throw new Error(`Country "${country}" is not set up`)
  const chain: PlaceDef[] = [{ id: country, name: c.name, kind: 'COUNTRY', parentId: null }]
  const add = (kind: PlaceDef['kind'], name: string) => {
    if (!slugify(name)) throw new Error(`"${name}" is not a place name`)
    chain.push({ id: `${chain.at(-1)!.id}/${slugify(name)}`, name: name.trim(), kind, parentId: chain.at(-1)!.id })
  }
  if (!at.state) {
    if (at.lga || at.market) throw new Error('A local government or market needs its state')
    return chain
  }
  const wanted = slugify(at.state.replace(/\s+state$/i, ''))
  const state = c.alias[wanted] ?? c.states.find((s) => slugify(s) === wanted)
  if (!state) throw new Error(`"${at.state}" is not a state of ${c.name}`)
  add('STATE', state)
  if (at.market && !at.lga) throw new Error('A market needs its local government')
  if (at.lga) add('LGA', at.lga)
  if (at.market) add('MARKET', at.market)
  return chain
}

/** Everyday names. Anything not here keeps the publisher's own name. */
const NAMES: Record<string, string> = {
  'fx.usd': 'Dollar', 'fx.gbp': 'Pound', 'fx.eur': 'Euro', 'fx.cny': 'Chinese yuan', 'oil.brent': 'Crude oil',
  'goods.fuel_petrol_gasoline': 'Petrol', 'goods.fuel_diesel': 'Diesel',
  'food.rice_imported': 'Imported rice', 'food.rice_local': 'Local rice', 'food.beans_white': 'White beans', 'food.beans_red': 'Red beans',
  'food.eggs': 'Eggs', 'food.meat_beef': 'Beef', 'food.meat_goat': 'Goat meat', 'food.oil_palm': 'Palm oil', 'food.oil_vegetable': 'Vegetable oil',
  'food.milk_powder': 'Powdered milk',
  'cpi.food': 'Food price index', 'cpi.all': 'Price index, everything',
}
export const seriesName = (id: string, publisherName: string) => {
  const wholesale = id.endsWith('.wholesale')
  return (NAMES[id.replace(/\.wholesale$/, '')] ?? publisherName) + (wholesale ? ' (wholesale)' : '')
}

/** One spelling per unit, so '2.8 kg' and '2.8 KG' are the same thing. */
export const unitOf = (currency: string, per: string) => `${currency} per ${per.trim().replace(/\s+/g, ' ').toUpperCase()}`
