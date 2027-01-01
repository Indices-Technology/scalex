/**
 * What a number means for somebody's pocket. One topic, several short stories that build on each other, rewritten
 * from the newest figures each month. Every sentence is written by hand here and every figure is worked out from
 * stored numbers, so a story can't claim more than the data does. A story whose point no longer holds is not told.
 *
 * NBS warns that baskets differ by state: we say how fast prices rose INSIDE a state, never which state is cheaper.
 */
export interface IndexRow {
  series: string
  placeId: string
  place: string
  at: string
  value: number
}
export interface Rise {
  /** Percent, one year to the month. */
  rate: number
  /** The same measure twelve months earlier, when we hold it. */
  before: number | null
}
export interface InflationNumbers {
  /** First day of the month the numbers are for. */
  at: string
  food: Rise
  all: Rise
  /** Food against the month before, in percent. */
  foodMonth: number | null
  /** A to Z. Not a ranking of who is cheaper. */
  states: { slug: string; name: string; food: number; all: number }[]
}
export interface Story {
  /** One per edition: 'story-food-money-ng-2026-11'. */
  id: string
  slug: string
  title: string
  paragraphs: string[]
  /** For a post: what to ask people. */
  ask: string
  /** For a picture: two amounts to compare, the one that matters last. Null when a bar would mislead. */
  bars: { label: string; value: number; text: string }[] | null
  /** For a picture: what was measured and when. */
  about: string
}

/** Long enough to reach the next edition, short enough that nobody posts last season's numbers. */
const EDITION_DAYS = 80
const monthsBack = (at: string, n: number) => {
  const d = new Date(at)
  return new Date(Date.UTC(d.getUTCFullYear(), d.getUTCMonth() - n, 1)).toISOString().slice(0, 10)
}

export function inflationNumbers(country: string, rows: IndexRow[]): InflationNumbers | null {
  const held = new Map(rows.map((r) => [`${r.series}|${r.placeId}|${r.at}`, r.value]))
  const rise = (series: string, place: string, at: string, months = 12) => {
    const [now, was] = [held.get(`${series}|${place}|${at}`), held.get(`${series}|${place}|${monthsBack(at, months)}`)]
    return now && was ? (now / was - 1) * 100 : null
  }
  const at = rows.filter((r) => r.placeId === country && r.series === 'cpi.food').map((r) => r.at).sort().at(-1)
  if (!at) return null
  const [food, all] = [rise('cpi.food', country, at), rise('cpi.all', country, at)]
  if (food === null || all === null) return null
  const names = new Map(rows.filter((r) => r.placeId !== country).map((r) => [r.placeId, r.place]))
  return {
    at,
    food: { rate: food, before: rise('cpi.food', country, monthsBack(at, 12)) },
    all: { rate: all, before: rise('cpi.all', country, monthsBack(at, 12)) },
    foodMonth: rise('cpi.food', country, at, 1),
    states: [...names].flatMap(([id, name]) => {
      const [f, a] = [rise('cpi.food', id, at), rise('cpi.all', id, at)]
      return f === null || a === null ? [] : [{ slug: id.split('/')[1]!, name, food: f, all: a }]
    }).sort((a, b) => a.name.localeCompare(b.name)),
  }
}

const SPEND = 10_000
const naira = (v: number) => `₦${(Math.round(v / 10) * 10).toLocaleString('en')}`
const pc = (p: number) => `${Math.abs(p).toFixed(1)}%`
const monthName = (at: string, year = true) => new Date(at).toLocaleString('en', { month: 'long', ...(year && { year: 'numeric' }), timeZone: 'UTC' })

export function inflationStories(country: string, n: InflationNumbers): Story[] {
  const { food, all } = n
  const [now, was, month] = [monthName(n.at), monthName(monthsBack(n.at, 12)), monthName(n.at, false)]
  const costs = (rate: number) => SPEND * (1 + rate / 100)
  const buys = (rate: number) => SPEND / (1 + rate / 100)
  const out: Omit<Story, 'id' | 'about'>[] = []
  /** Bars start at zero, so there is nothing honest to draw for a fall. */
  const compare = (...rows: [string, number, string][]) => (rows.every(([, v]) => v > 0) ? rows.map(([label, value, text]) => ({ label, value, text })) : null)
  const rates = (a: string, x: number, b: string, y: number) => compare([a, x, pc(x)], [b, y, pc(y)])

  if (food.rate >= 1) {
    out.push({
      slug: 'food-money', title: `${naira(SPEND)} of food last year costs ${naira(costs(food.rate))} now`,
      paragraphs: [
        `Think of the food you bought for ${naira(SPEND)} in ${was}. The same food cost about ${naira(costs(food.rate))} in ${now}. You pay ${naira(costs(food.rate) - SPEND)} more and the pot is not any bigger.`,
        `That is what ${pc(food.rate)} food inflation means. If your food money is still ${naira(SPEND)}, it now buys what about ${naira(buys(food.rate))} bought last year.`,
      ],
      ask: 'What have you stopped buying, or started buying less of?',
      bars: compare([was, SPEND, naira(SPEND)], [now, costs(food.rate), naira(costs(food.rate))]),
    })
  }
  if (all.before !== null && all.rate > 0 && all.before - all.rate >= 1) {
    out.push({
      slug: 'slower-not-cheaper', title: 'Inflation came down. So why are prices still going up?',
      paragraphs: [
        `Inflation was ${pc(all.before)} in ${was}. By ${now} it was ${pc(all.rate)}. That sounds like prices fell. They did not.`,
        'Inflation is speed. A bus that slows from 100 to 80 is still moving forward. On average prices are still going up, only not as fast as before. They come down only when inflation goes below zero.',
      ],
      ask: 'Name one thing that really got cheaper for you this year.',
      bars: rates(`Prices rising, ${was}`, all.before, `Still rising, ${now}`, all.rate),
    })
  } else if (all.before !== null && all.rate - all.before >= 1) {
    out.push({
      slug: 'rising-faster', title: 'Prices are going up faster than last year',
      paragraphs: [`Inflation was ${pc(all.before)} in ${was}. In ${now} it was ${pc(all.rate)}. Prices were already going up. Now they are going up faster.`],
      ask: 'What went up the most for you this year?',
      bars: rates(was, all.before, now, all.rate),
    })
  }
  if (all.rate > 0 && food.rate - all.rate >= 1) {
    out.push({
      slug: 'kitchen-vs-news', title: `The news says ${pc(all.rate)}. Your kitchen says ${pc(food.rate)}.`,
      paragraphs: [
        `The ${pc(all.rate)} on the news is for everything: food, rent, transport, clothes, school fees. Food alone went up ${pc(food.rate)} in the year to ${now}.`,
        'So a family that spends most of its money on food feels it more than the big number shows.',
      ],
      ask: 'Out of every ₦1,000 you spend, how much goes on food?',
      bars: rates('Everything', all.rate, 'Food', food.rate),
    })
  }
  const ranked = [...n.states].sort((a, b) => b.food - a.food)
  const [top, low] = [ranked[0], ranked.at(-1)]
  // A list with most states missing can't say who is highest.
  if (top && low && ranked.length >= 30 && low.food > 0 && top.food - low.food >= 5) {
    out.push({
      slug: 'your-state', title: `Food prices rose fastest in ${top.name}: ${pc(top.food)} in one year`,
      paragraphs: [
        `Food that cost ${naira(SPEND)} in ${top.name} in ${was} cost about ${naira(costs(top.food))} there in ${now}. In ${low.name}, where food rose slowest, it went from ${naira(SPEND)} to about ${naira(costs(low.food))}.`,
        'This is how fast prices went up inside each state. It does not mean food is cheaper in one state than in another.',
      ],
      ask: 'Which state are you in, and what does your market say?',
      bars: rates(`${low.name}, slowest`, low.food, `${top.name}, fastest`, top.food),
    })
  }
  if (all.rate >= 1) {
    out.push({
      slug: 'if-you-sell', title: 'Still selling at last year’s price? You are earning less.',
      paragraphs: [
        `Say you sold something for ${naira(SPEND)} in ${was} and you still sell it for ${naira(SPEND)}. That money now buys what about ${naira(buys(all.rate))} bought then.`,
        `To stand still you would need about ${naira(costs(all.rate))}. But check your own cost first. What you sell may have gone up more than this, or less.`,
      ],
      ask: 'When last did you change your prices?',
      bars: compare([`Bought in ${was}`, SPEND, naira(SPEND)], [`Buys in ${now}`, buys(all.rate), naira(buys(all.rate))]),
    })
  }
  if (n.foodMonth !== null) {
    const m = n.foodMonth
    const before = monthName(monthsBack(n.at, 1), false)
    out.push({
      slug: 'this-month',
      title: Math.abs(m) < 0.5 ? `Food prices hardly moved in ${month}` : `Food prices went ${m > 0 ? 'up' : 'down'} ${pc(m)} in ${month}`,
      paragraphs: [
        Math.abs(m) < 0.5
          ? `Across Nigeria, food in ${now} cost about the same as in ${before}. One quiet month does not undo the year: food is still ${pc(food.rate)} ${food.rate > 0 ? 'above' : 'below'} ${was}.`
          : `Food that cost ${naira(SPEND)} in ${before} cost about ${naira(costs(m))} in ${now}. Over the whole year it is ${food.rate > 0 ? 'up' : 'down'} ${pc(food.rate)}.`,
        'This is the average for the country. Your own market can be different.',
      ],
      ask: 'Is it the same in your market?',
      bars: rates('In one year', food.rate, 'In one month', m),
    })
  }
  return out.map((s) => ({ id: `story-${s.slug}-${country}-${n.at.slice(0, 7)}`, about: `Prices in the year to ${now}`, ...s }))
}

export const editionIsFresh = (at: string, now = new Date()) => now.getTime() - Date.parse(at) < EDITION_DAYS * 864e5

export const storyPost = (s: Story, source: { name: string; url: string }) =>
  [s.title, ...s.paragraphs, s.ask, `Source: ${source.name}\n${source.url}`].join('\n\n')

/**
 * Everything a page needs, words included, so whoever shows it knows nothing about the topic. A new topic is a new
 * page like this one and no change in any client.
 */
export interface StoryPage {
  topic: string
  /** Short, for a breadcrumb or a link: 'Inflation'. */
  name: string
  at: string
  heading: string
  lead: string
  meta: { title: string; description: string; dataset: string }
  /** The reader's own amount times a number we worked out. `{from}`, `{to}` and `{diff}` are money. */
  calculator: {
    ask: string
    where: string
    example: number
    more: string
    less: string
    options: { slug: string; name: string; times: number; result: string; share: string }[]
  } | null
  table: { heading: string; lead: string; columns: string[]; rows: string[][] } | null
  stories: Story[]
  note: string
}

export function inflationPage(country: string, countryName: string, n: InflationNumbers): StoryPage {
  const now = monthName(n.at)
  const after = (rate: number) => naira(SPEND * (1 + rate / 100))
  const named = (s: string) => (s === 'FCT' ? 'Abuja (FCT)' : s)
  const option = (slug: string, name: string, rate: number, where: string) => ({
    slug, name, times: 1 + rate / 100,
    result: `The same food${where} now costs about`,
    share: `Food that cost {from} last year${where} now costs about {to}.`,
  })
  return {
    topic: 'inflation', name: 'Inflation', at: n.at,
    heading: 'What inflation means for your food money',
    lead: `Food prices went ${n.food.rate >= 0 ? 'up' : 'down'} ${pc(n.food.rate)} in the year to ${now}. Put in your own money and see.`,
    meta: {
      title: `Inflation in ${countryName}: what it means for your food money (${now})`,
      description: `Food that cost ${naira(SPEND)} a year ago now costs about ${after(n.food.rate)}. Check your own amount for your state, and read what inflation really does to prices.`,
      dataset: `Food inflation in ${countryName} by state`,
    },
    calculator: {
      ask: 'What you spent on food in a month last year (₦)', where: 'Where you live', example: 50_000,
      more: 'That is {diff} more every month, for the same food.', less: 'That is {diff} less every month, for the same food.',
      options: [option('', `All of ${countryName}`, n.food.rate, ''), ...n.states.map((s) => option(s.slug, named(s.name), s.food, ` in ${named(s.name)}`))],
    },
    table: n.states.length
      ? {
          heading: 'Every state, one year apart',
          lead: `What ${naira(SPEND)} of food last year costs in the same state now. It does not show which state is cheaper.`,
          columns: ['State', 'Food prices', `${naira(SPEND)} is now`],
          rows: n.states.map((s) => [named(s.name), `${s.food > 0 ? '+' : ''}${s.food.toFixed(1)}%`, after(s.food)]),
        }
      : null,
    stories: inflationStories(country, n),
    note: `Worked out from the ${now} price index. These are averages, so your own market can be different.`,
  }
}
