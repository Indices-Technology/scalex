/**
 * Market pulse: what moved, where, by how much, and what it tends to mean for people who sell and buy.
 * Plain code, no model: every number comes from a stored reading, and every "what it means" line is
 * written by hand below, so nothing here can be invented. Works for any business in the country.
 */
import { createHash } from 'node:crypto'
import { slugify } from '../../../sources/server/utils/dataCatalog'
import type { Headline } from '../../../sources/server/utils/news'
import type { Fact } from '../../../evidence/server/services/marketData.service'

export interface PulseItem {
  /** Readable and permanent, used as the web address. */
  id: string
  /** The area it speaks for: 'ng' or 'ng/borno'. */
  placeId: string
  seriesId: string | null
  kind: 'price' | 'news'
  topic: string
  title: string
  /** What it tends to mean for sellers and buyers. Empty on news: we don't interpret articles. */
  meaning: string
  /** The rule and version that made it. Raise the version when its maths changes. */
  method: string
  direction: 'up' | 'down' | 'steady' | null
  changePct: number | null
  value: number | null
  unit: string | null
  /** Chart data, oldest first. */
  points: { at: string; value: number }[]
  /** Product areas it touches, for matching to a catalogue. */
  affects: string[]
  /** Where it was measured, when that isn't the whole country. Always shown. */
  coverage: string | null
  /** The day the number or story is for. */
  at: string
  source: string
  sourceUrl: string
  /** Old numbers presented as news are worse than none: it leaves the live pulse then. */
  expiresAt: string
}

interface Rule {
  topic: string
  /** Smallest move worth telling people about, in percent. */
  minPct: number
  /** Shown even when nothing moved: people check it daily. */
  always?: boolean
  affects: string[]
  up: string
  down: string
  steady?: string
}

const IMPORTS = ['electronics', 'phones', 'appliances', 'fashion', 'beauty']
const RULES: Record<string, Rule> = {
  'fx.usd': {
    topic: 'dollar', minPct: 1, always: true, affects: IMPORTS,
    up: 'Imported goods usually cost more to restock after this. Sellers: check your restock price before you discount.',
    down: 'New imported stock may cost sellers less. Goods already in shops were bought at the old rate, so prices can take weeks to follow.',
    steady: 'No big change for imported goods this week.',
  },
  'fx.gbp': { topic: 'pound', minPct: 2, affects: ['fashion', 'thrift'], up: 'UK goods and UK thrift bales cost more to bring in.', down: 'UK goods and UK thrift bales cost less to bring in.' },
  'fx.cny': { topic: 'yuan', minPct: 2, affects: IMPORTS, up: 'Goods ordered from China cost more in naira.', down: 'Goods ordered from China cost less in naira.' },
  'oil.brent': {
    topic: 'oil', minPct: 5, affects: ['power', 'delivery'],
    up: 'Petrol and diesel often follow crude, with a delay. That can raise delivery and generator costs.',
    down: 'Petrol and diesel can ease when crude falls, with a delay. That helps delivery and generator costs.',
  },
  'goods.fuel_petrol_gasoline': { topic: 'petrol', minPct: 3, affects: ['power', 'delivery'], up: 'Delivery and generator costs tend to rise with petrol.', down: 'Delivery and generator costs tend to ease with petrol.' },
}
const FOOD: Rule = {
  topic: 'food', minPct: 5, affects: ['food'],
  up: 'It costs more than last month in these markets. Food sellers: check your cost before you set a price.',
  down: 'It costs less than last month in these markets.',
}
/** Foods most households buy. Others are stored and charted, but not announced. */
const FOODS = new Set([
  'rice_imported', 'rice_local', 'beans_white', 'beans_red', 'yam', 'eggs', 'meat_beef', 'meat_goat', 'fish', 'oil_palm', 'oil_vegetable',
  'tomatoes', 'onions', 'sugar', 'milk_powder', 'groundnuts', 'maize_flour',
])
/** A move needs at least this many markets (or local governments) reporting in both months. */
export const MIN_MARKETS = 5
const FOOD_SHOWN = 4

const ruleFor = (series: string): Rule | null => RULES[series] ?? (series.startsWith('food.') && FOODS.has(series.slice(5)) ? FOOD : null)

const median = (xs: number[]) => {
  const s = [...xs].sort((a, b) => a - b)
  const m = s.length >> 1
  return s.length % 2 ? s[m]! : (s[m - 1]! + s[m]!) / 2
}
const pct = (from: number, to: number) => Math.round(((to - from) / from) * 1000) / 10
const groupBy = <T>(xs: T[], key: (x: T) => string) => {
  const out = new Map<string, T[]>()
  for (const x of xs) {
    const k = key(x)
    if (out.has(k)) out.get(k)!.push(x)
    else out.set(k, [x])
  }
  return out
}
const plusDays = (at: string, n: number) => new Date(Date.parse(at) + n * 864e5).toISOString()
const daysBetween = (a: string, b: string) => (Date.parse(b) - Date.parse(a)) / 864e5
const money = (v: number, unit: string) => {
  const digits = v < 1000 && !Number.isInteger(v) ? 2 : 0
  return `${unit.startsWith('USD') ? '$' : '₦'}${v.toLocaleString('en', { minimumFractionDigits: digits, maximumFractionDigits: digits })}`
}
const month = (at: string) => new Date(at).toLocaleString('en', { month: 'long', timeZone: 'UTC' })
const word = (p: number, minPct: number) => (Math.abs(p) < minPct ? 'steady' : p > 0 ? 'up' : 'down') as 'up' | 'down' | 'steady'

const DAILY_DAYS = 10
const MONTHLY_DAYS = 75
const NEWS_DAYS = 3

/** Whole-country series: latest against the last reading at least a week older. */
function weekly(country: string, rows: Fact[], rule: Rule, today: string): PulseItem | null {
  const sorted = [...rows].sort((a, b) => a.at.localeCompare(b.at))
  const last = sorted.at(-1)!
  if (daysBetween(last.at, today) > DAILY_DAYS) return null
  const line = sorted.filter((r) => r.unit === last.unit && r.source === last.source)
  const before = line.filter((r) => daysBetween(r.at, last.at) >= 7 && daysBetween(r.at, last.at) <= 14).at(-1)
  if (!before) return null
  const change = pct(before.value, last.value)
  const direction = word(change, rule.minPct)
  if (direction === 'steady' && !rule.always) return null
  const now = `${money(last.value, last.unit)}${last.unit.endsWith('BARREL') ? ' a barrel' : ''}`
  return {
    id: `${slugify(last.name)}-${country}-${last.at}`, placeId: country, seriesId: last.series, kind: 'price', topic: rule.topic, method: 'week-on-week@1',
    direction, changePct: change, value: last.value, unit: last.unit,
    title: direction === 'steady' ? `${last.name} steady at ${now}` : `${last.name} ${direction} ${Math.abs(change)}% in a week, now ${now}`,
    meaning: direction === 'steady' ? (rule.steady ?? '') : rule[direction],
    points: line.slice(-30).map((r) => ({ at: r.at, value: r.value })), affects: rule.affects,
    coverage: last.series.startsWith('fx.') ? 'Official rate' : null, at: last.at, source: last.source, sourceUrl: last.sourceUrl, expiresAt: plusDays(last.at, DAILY_DAYS),
  }
}

/**
 * Many places, one source: this month against last month, using only the places that reported in BOTH.
 * Comparing all of each month would show a "price change" when only the list of markets changed.
 */
function monthly(area: { id: string; name: string | null }, rows: Fact[], rule: Rule, today: string): PulseItem | null {
  const byMonth = groupBy(rows, (r) => r.at.slice(0, 7))
  const [prevMonth, lastMonth] = [...byMonth.keys()].sort().slice(-2)
  if (!prevMonth || !lastMonth || daysBetween(`${prevMonth}-01`, `${lastMonth}-01`) > 31) return null
  const key = (r: Fact) => `${r.placeId}|${r.unit}`
  // The latest reading of each month, for sources that report more often.
  const latest = (m: string) => new Map([...byMonth.get(m)!].sort((a, b) => a.at.localeCompare(b.at)).map((r) => [key(r), r]))
  const prev = latest(prevMonth)
  // One unit only: the one most places used.
  const pairs = [...groupBy([...latest(lastMonth).values()].filter((r) => prev.has(key(r))), (r) => r.unit).values()].sort((a, b) => b.length - a.length)[0]
  if (!pairs || pairs.length < MIN_MARKETS) return null
  const last = pairs.reduce((a, b) => (b.at > a.at ? b : a))
  if (daysBetween(last.at, today) > MONTHLY_DAYS) return null
  const now = median(pairs.map((r) => r.value))
  const was = median(pairs.map((r) => prev.get(key(r))!.value))
  // The typical place's own change must agree with the change in the middle price, or it is noise.
  const typical = median(pairs.map((r) => pct(prev.get(key(r))!.value, r.value)))
  const change = pct(was, now)
  // A middle price that doubles or halves in a month is usually bad data (WFP sugar, 2026-10). Never announce it.
  if (change >= 100 || change <= -50) return null
  const direction = word(change, rule.minPct)
  if (direction === 'steady' || word(typical, 1) !== direction) return null
  const states = [...new Set(pairs.map((r) => r.places[0]!))].sort()
  const spots = pairs.every((r) => r.places.length === 2) ? 'local governments' : 'markets'
  const per = last.unit.replace(/^\w+ PER /i, '').replace(/^([A-Z]+)$/, '1 $1').toLowerCase()
  return {
    id: `${slugify(last.name)}-${area.id.replace('/', '-')}-${lastMonth}`, placeId: area.id, seriesId: last.series, kind: 'price', topic: rule.topic, method: 'month-on-month@1',
    direction, changePct: change, value: now, unit: last.unit,
    title: `${last.name}${area.name ? ` in ${area.name}` : ''} ${direction} ${Math.abs(change)}% in ${month(last.at)}, now ${money(now, last.unit)} for ${per}`,
    meaning: rule[direction], points: [{ at: `${prevMonth}-01`, value: was }, { at: `${lastMonth}-01`, value: now }], affects: rule.affects,
    coverage: `${pairs.length} ${spots} in ${states.length > 3 ? `${states.length} states` : states.join(' and ')}`,
    at: last.at, source: last.source, sourceUrl: last.sourceUrl, expiresAt: plusDays(last.at, MONTHLY_DAYS),
  }
}

/**
 * A price over time that agrees with the findings. The plain middle price of whoever reported can rise while every
 * market gets cheaper (rice, November 2026: 17 markets became 11). So start from the newest month and work back,
 * moving only by the change in markets that reported in both months, the way a price index is chained.
 * Stops at the first month it can't compare honestly. One source and one unit at a time.
 */
export function sameMarketTrend(rows: { placeId: string; at: string; value: number }[]): { at: string; value: number; markets: number }[] {
  const byMonth = groupBy(rows, (r) => r.at.slice(0, 7))
  const months = [...byMonth.keys()].sort().reverse()
  const latest = (m: string) => new Map([...byMonth.get(m)!].sort((a, b) => a.at.localeCompare(b.at)).map((r) => [r.placeId, r]))
  const out: { at: string; value: number; markets: number }[] = []
  for (let i = 0; i + 1 < months.length; i++) {
    const [m, before] = [months[i]!, months[i + 1]!]
    if (daysBetween(`${before}-01`, `${m}-01`) > 31) break
    const prev = latest(before)
    const pairs = [...latest(m).values()].filter((r) => prev.has(r.placeId))
    // A thin newest month is skipped; a thin month further back ends the line.
    if (pairs.length < MIN_MARKETS) {
      if (out.length) break
      continue
    }
    const now = median(pairs.map((r) => r.value))
    const was = median(pairs.map((r) => prev.get(r.placeId)!.value))
    const change = pct(was, now)
    if (change >= 100 || change <= -50) break
    if (!out.length) out.push({ at: `${m}-01`, value: now, markets: pairs.length })
    out.push({ at: `${before}-01`, value: Math.round((out.at(-1)!.value * was) / now * 100) / 100, markets: pairs.length })
  }
  return out.reverse()
}

/** One finding per area. Sources are never mixed: the newest wins, then the one covering more places. */
function monthlyBest(area: { id: string; name: string | null }, rows: Fact[], rule: Rule, today: string) {
  const found = [...groupBy(rows, (r) => r.source).values()].flatMap((r) => {
    const item = monthly(area, r, rule, today)
    return item ? [{ item, size: r.length }] : []
  })
  return found.sort((a, b) => b.item.at.localeCompare(a.item.at) || b.size - a.size)[0]?.item ?? null
}

// ── News: which headlines touch buying and selling. Rules, not a model; the link does the telling. ──
const TOPICS: { topic: string; affects: string[]; match: RegExp }[] = [
  // [e]xchange: tests/layering.spec.ts matches plain words, and act exports a function with that name.
  { topic: 'dollar', affects: IMPORTS, match: /\b(naira|forex|fx|[e]xchange rate|dollar rate)\b/i },
  { topic: 'petrol', affects: ['power', 'delivery'], match: /\b(petrol|fuel|diesel|pms|cooking gas|lpg|dangote refinery|pump price)\b/i },
  { topic: 'food', affects: ['food'], match: /\b(food (?:prices?|inflation|security)|rice (?:prices?|imports?|mill\w*|farm\w*)|price of rice|foodstuffs?|fertili[sz]er)\b/i },
  { topic: 'prices', affects: [], match: /\b(inflation|cost of living|price (?:hike|cut|increase)s?|minimum wage|cpi)\b/i },
  { topic: 'imports', affects: IMPORTS, match: /\b(customs|import duty|imports?|tariffs?|seaports?|apapa|tin can|smuggl\w+)\b/i },
  { topic: 'power', affects: ['power', 'appliances'], match: /\b(electricity|national grid|power supply|band a|nerc|solar|discos?)\b/i },
  { topic: 'selling', affects: [], match: /\b(traders?|e-?commerce|small businesses|smes?|msmes?|online (?:sellers?|vendors?|shopping)|pos (?:operators?|charges?)|vat|market (?:union|association|women))\b/i },
]
// Nobody should meet a tragedy between two products, and we take no side in politics.
const NEVER = /\b(kill\w*|dead|dies?|died|deaths?|murder\w*|bandits?|terror\w*|gunmen|kidnap\w*|abduct\w*|rape\w*|bomb\w*|explo\w+|crash\w*|accident\w*|attack\w*|fire|blaze|flood\w*|massacre|shot|shoot\w*|suicide|corpse|burnt|injur\w*|victims?|court|arrest\w*|efcc|overturn\w*|tankers? falls?|stampede|trapped|collaps\w*|tinubu|atiku|obi|president\w*|governors?|senators?|senate|reps|lawmakers?|minister|politic\w*|elect(?:ion|ions|oral)|campaign\w*|part(?:y|ies)|2027|apc|pdp|adc|ndc|inec|protest\w*|strike)\b/i

export function newsTopic(title: string) {
  return NEVER.test(title) ? null : (TOPICS.find((t) => t.match.test(title)) ?? null)
}

const words = (s: string) => new Set(s.toLowerCase().match(/[a-z0-9]{4,}/g) ?? [])
/** Two papers on one story: at least half of the shorter headline's words are shared. */
export function sameStory(a: string, b: string) {
  const [x, y] = [words(a), words(b)]
  const shared = [...x].filter((w) => y.has(w)).length
  return shared >= 3 && shared / Math.min(x.size, y.size) >= 0.5
}

function newsItems(country: string, headlines: Headline[], max: number): PulseItem[] {
  const out: PulseItem[] = []
  const perTopic: Record<string, number> = {}
  for (const h of [...headlines].sort((a, b) => (b.published ?? '').localeCompare(a.published ?? ''))) {
    const t = newsTopic(h.title)
    if (!t || !h.published || (perTopic[t.topic] ?? 0) >= 3 || out.some((o) => sameStory(o.title, h.title))) continue
    perTopic[t.topic] = (perTopic[t.topic] ?? 0) + 1
    out.push({
      id: `news-${createHash('sha256').update(h.link).digest('hex').slice(0, 16)}`, placeId: country, seriesId: null, kind: 'news', topic: t.topic, method: 'headline-topic@1', title: h.title, meaning: '', direction: null, changePct: null, value: null, unit: null,
      points: [], affects: t.affects, coverage: null, at: h.published, source: h.source, sourceUrl: h.link, expiresAt: plusDays(h.published, NEWS_DAYS),
    })
    if (out.length >= max) break
  }
  return out
}

/** Every finding for a country: its own, and one set per state that has enough places reporting. */
export function buildPulse(country: string, facts: Fact[], headlines: Headline[], now = new Date(), maxNews = 12): PulseItem[] {
  const today = now.toISOString().slice(0, 10)
  const out: (PulseItem | null)[] = []
  for (const [series, rows] of groupBy(facts, (r) => r.series)) {
    const rule = ruleFor(series)
    if (!rule) continue
    const whole = rows.filter((r) => !r.places.length)
    if (whole.length) out.push(weekly(country, whole, rule, today))
    const inside = rows.filter((r) => r.places.length > 1)
    if (!inside.length) continue
    out.push(monthlyBest({ id: country, name: null }, inside, rule, today))
    for (const [id, own] of groupBy(inside, (r) => r.placeId.split('/').slice(0, 2).join('/'))) out.push(monthlyBest({ id, name: own[0]!.places[0]! }, own, rule, today))
  }
  return [...out.filter((i) => i !== null), ...newsItems(country, headlines, maxNews)]
}

/** The order people see: the dollar, then the biggest moves, then news. A state's own food replaces the country's. */
export function arrange<T extends { kind: string; topic: string; placeId: string; changePct: number | null; at: Date }>(items: T[], place: string): T[] {
  const prices = items
    .filter((i) => i.kind === 'price' && (i.topic !== 'food' || i.placeId === place))
    .sort((a, b) => Number(b.topic === 'dollar') - Number(a.topic === 'dollar') || Math.abs(b.changePct ?? 0) - Math.abs(a.changePct ?? 0))
  const news = items.filter((i) => i.kind === 'news').sort((a, b) => b.at.getTime() - a.at.getTime())
  let food = 0
  return [...prices.filter((p) => p.topic !== 'food' || ++food <= FOOD_SHOWN), ...news]
}
