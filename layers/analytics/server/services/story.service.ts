import { notFound } from '~~/layers/core/server/types/errors'
import { COUNTRIES } from '~~/layers/sources/server/utils/dataCatalog'
import { marketDataService } from '~~/layers/evidence/server/services/marketData.service'
import { editionIsFresh, inflationNumbers, inflationPage, storyPost, type StoryPage } from '../utils/stories'

type Told = StoryPage & { source: { name: string; url: string; credit: string } }

/** One entry per topic. Null = we don't hold the numbers for it. A client needs no change for a new one. */
const TOPICS: Record<string, (country: string) => Promise<Told | null>> = {
  inflation: async (country) => {
    const { source, rows } = await marketDataService.index(['cpi.food', 'cpi.all'], country)
    const numbers = inflationNumbers(country, rows)
    return source && numbers ? { ...inflationPage(country, COUNTRIES[country]!.name, numbers), source } : null
  },
}

export const storyService = {
  /** Every topic we can tell today. */
  async list(country: string) {
    if (!COUNTRIES[country]) return []
    return (await Promise.all(Object.values(TOPICS).map((tell) => tell(country)))).filter((t) => t !== null)
  },

  async topic(country: string, topic: string) {
    const told = COUNTRIES[country] && Object.hasOwn(TOPICS, topic) ? await TOPICS[topic]!(country) : null
    if (!told) throw notFound('Story')
    return told
  },

  /** The same stories as posts, in the order to tell them. None from numbers that are old. */
  async posts(country: string, now = new Date()) {
    return (await this.list(country)).filter((t) => editionIsFresh(t.at, now)).flatMap((t) =>
      t.stories.map((s) => ({
        id: s.id, kind: 'story', topic: t.topic, title: s.title, seriesId: null, direction: null,
        text: storyPost(s, t.source), source: t.source.name, sourceUrl: t.source.url, at: new Date(t.at),
      })),
    )
  },
}
