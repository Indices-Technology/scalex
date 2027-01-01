import { mkdtemp, writeFile } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { notFound } from '~~/layers/core/server/types/errors'
import { COUNTRIES } from '~~/layers/sources/server/utils/dataCatalog'
import { marketDataService } from '~~/layers/evidence/server/services/marketData.service'
import { drawCard, type CardLook } from '../utils/storyCard'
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

/** The drawing library reads fonts from disk only, and a serverless build keeps them inside its bundle. */
let fontFiles: Promise<string[]> | null = null
const cardFonts = () =>
  (fontFiles ??= (async () => {
    const dir = await mkdtemp(join(tmpdir(), 'card-fonts-'))
    return Promise.all(['Archivo-Medium.ttf', 'Archivo-ExtraBold.ttf'].map(async (name) => {
      const font = await useStorage('assets:card-fonts').getItemRaw(name)
      if (!font) throw new Error(`Font ${name} is not in the build`)
      await writeFile(join(dir, name), Buffer.from(font))
      return join(dir, name)
    }))
  })().catch((e) => {
    fontFiles = null
    throw e
  }))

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

  /** One story as a picture, by its short name or its full id. An old edition's id is not found, never redrawn with new numbers. */
  async card(country: string, topic: string, story: string, look: CardLook) {
    const told = await this.topic(country, topic)
    const s = told.stories.find((x) => x.slug === story || x.id === story)
    if (!s) throw notFound('Story')
    return drawCard(s, told.source.credit, look, await cardFonts())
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
