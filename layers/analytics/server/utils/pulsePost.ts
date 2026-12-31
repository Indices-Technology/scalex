/**
 * A finding as a social post: a first line that stops the thumb, the fact, what it means, a question, the source.
 * Every line is written by hand here and every number comes from the finding, so a post can't claim more than the
 * data does. News gets a hook about WHO it matters to, never what happened: we haven't read the article.
 */
import { createHash } from 'node:crypto'
import { arrange, sameStory, type PulseItem } from './pulse'

type Hooks = { up: string[]; down: string[]; ask: string }
const PRICE: Record<string, Hooks> = {
  dollar: {
    up: ['Your next restock may cost more.', 'Before you give that discount, check the dollar.', 'Selling imported goods? Read this before you set a price.'],
    down: ['Good news if you buy from abroad.', 'The naira gained this week.', 'Waiting to restock? Look at the dollar.'],
    ask: 'Has your supplier changed their price yet?',
  },
  pound: { up: ['UK thrift sellers, check your next bale.'], down: ['UK thrift sellers, this one is for you.'], ask: 'Are you buying a bale this month?' },
  yuan: { up: ['Ordering from China? Check your cost again.'], down: ['Ordering from China just got a little easier.'], ask: 'What are you bringing in next?' },
  oil: { up: ['Crude oil jumped. Keep an eye on fuel.'], down: ['Crude oil dropped. Will fuel follow?'], ask: 'What is petrol selling for near you?' },
  petrol: { up: ['Your delivery money may not be enough this month.'], down: ['A little relief at the pump.'], ask: 'What is petrol selling for near you?' },
  food: {
    up: ['Check the price before you go to market.', 'Your market money may buy less this time.', 'Cooking for plenty people? Look at this price.'],
    down: ['Good news for your pot.', 'Your market money can go further.', 'This one is cheaper than last month.'],
    ask: 'How much is it in your market?',
  },
}
const NEWS: Record<string, string[]> = {
  dollar: ['Naira and dollar news, for anyone who buys from abroad.', 'If you sell imported goods, read this one.'],
  petrol: ['Fuel news, for anyone who delivers or runs a generator.', 'Do you ride, drive or run a gen? Read this.'],
  food: ['Food news, for anyone who cooks or sells food.', 'Heading to the market soon? Read this first.'],
  prices: ['This one touches everybody’s pocket.', 'Buying or selling this week? Read this.'],
  imports: ['Waiting for goods to land? Read this.', 'Importers, this one is for you.'],
  power: ['Light matters to every business. Read this.', 'Is your shop running on gen? Read this.'],
  selling: ['Business owners, this one is for you.', 'Do you sell for a living? Read this.'],
}

/** Same finding, same words, every time it is asked for. */
const pick = (xs: string[], id: string) => xs[createHash('sha256').update(id).digest()[0]! % xs.length]!

/** Null when there is nothing worth posting: a steady price, or a topic nobody has written words for. */
export function pulsePost(i: Pick<PulseItem, 'id' | 'topic' | 'title' | 'meaning' | 'coverage' | 'source' | 'sourceUrl'> & { kind: string; direction: string | null }): string | null {
  if (!/^https?:\/\//.test(i.sourceUrl)) return null
  // Papers tag their own feed links; the address reads better without.
  const source = `Source: ${i.source}\n${i.sourceUrl.replace(/\?utm_[^#]*/, '')}`
  if (i.kind === 'news') return NEWS[i.topic] ? [pick(NEWS[i.topic]!, i.id), `“${i.title}”`, source].join('\n\n') : null
  const hooks = PRICE[i.topic]
  if (!hooks || (i.direction !== 'up' && i.direction !== 'down')) return null
  const where = !i.coverage ? '' : i.coverage === 'Official rate' ? ' (official rate)' : `. Measured in ${i.coverage}`
  return [pick(hooks[i.direction], i.id), `${i.title}${where}.`, i.meaning, hooks.ask, source].filter(Boolean).join('\n\n')
}

/** What was already posted, as much of it as the choice needs. */
export interface Posted {
  id: string
  kind: string
  topic: string
  title: string
  seriesId: string | null
  direction: string | null
  postedAt: Date
  /** A person said no. Never offered again, but it leaves room for something else that day. */
  skipped?: boolean
}

type Live = Omit<PulseItem, 'at' | 'expiresAt' | 'kind' | 'direction' | 'points'> & { kind: string; direction: string | null; at: Date }

const HOUR = 3600_000
const PER_DAY = 3
const NEWS_PER_DAY = 2
/** A price that rose all week is one story, not seven. Told again after this, or at once if it turns round. */
const SAME_PRICE_DAYS = 7

export interface StoryPost {
  id: string
  kind: string
  topic: string
  title: string
  seriesId: null
  direction: null
  text: string
  source: string
  sourceUrl: string
  at: Date
}

/**
 * The posts to make now, best first: whole-country findings only, never the same thing twice, a few a day.
 * One story a day, in the order they are told, and it keeps its place ahead of the news.
 */
export function choosePosts<T extends Live>(live: T[], posted: Posted[], now = new Date(), stories: StoryPost[] = []): ((T & { text: string }) | StoryPost)[] {
  const today = posted.filter((p) => !p.skipped && now.getTime() - p.postedAt.getTime() < 24 * HOUR)
  const out: (T & { text: string })[] = []
  const story = today.length < PER_DAY && !today.some((p) => p.kind === 'story') ? stories.find((s) => !posted.some((p) => p.id === s.id)) : undefined
  const room = PER_DAY - today.length - (story ? 1 : 0)
  let news = today.filter((p) => p.kind === 'news').length
  for (const i of arrange(live, live[0]?.placeId.split('/')[0] ?? '')) {
    if (out.length >= room) break
    if (i.placeId.includes('/') || posted.some((p) => p.id === i.id)) continue
    if (i.kind === 'news') {
      if (news >= NEWS_PER_DAY || [...today, ...out].some((p) => p.kind === 'news' && p.topic === i.topic) || posted.some((p) => sameStory(p.title, i.title))) continue
    } else if (out.some((p) => p.kind === 'price')) continue
    else {
      const last = posted.filter((p) => p.seriesId === i.seriesId).sort((a, b) => b.postedAt.getTime() - a.postedAt.getTime())[0]
      if (last && last.direction === i.direction && now.getTime() - last.postedAt.getTime() < SAME_PRICE_DAYS * 24 * HOUR) continue
    }
    const text = pulsePost(i)
    if (!text) continue
    if (i.kind === 'news') news++
    out.push({ ...i, text })
  }
  return story ? [...out.filter((p) => p.kind !== 'news'), story, ...out.filter((p) => p.kind === 'news')] : out
}
