import { prisma } from '~~/layers/core/server/utils/db'
import { notFound } from '~~/layers/core/server/types/errors'
import { fetchHeadlines } from '~~/layers/sources/server/utils/news'
import { slugify } from '~~/layers/sources/server/utils/dataCatalog'
import { marketDataService } from '~~/layers/evidence/server/services/marketData.service'
import { choosePosts, type Posted } from '../utils/pulsePost'
import { storyService } from './story.service'
import { arrange, buildPulse, sameMarketTrend } from '../utils/pulse'

const NEWS_MINUTES = 30

export const pulseService = {
  /** Read the papers now. Headlines we already hold are skipped. */
  async collectNews(country: string) {
    const headlines = await fetchHeadlines(72, new Date(), country)
    return headlines.length ? await marketDataService.saveHeadlines(country, headlines) : null
  },

  /** News and a fresh pulse, for a caller with an hourly scheduler. Soon after the last one it does nothing. */
  async refresh(country: string, now = new Date()) {
    const last = await prisma.headline.findFirst({ where: { country }, orderBy: { fetchedAt: 'desc' }, select: { fetchedAt: true } })
    if (last && now.getTime() - last.fetchedAt.getTime() < NEWS_MINUTES * 60_000) return { fresh: true, added: 0 }
    const added = await this.collectNews(country)
    await this.publish(country, now)
    return { fresh: added !== null, added: added ?? 0 }
  },

  /** Work out the pulse from what we hold and publish it. Older findings stay readable, just not live. */
  async publish(country: string, now = new Date()) {
    const { facts, headlines } = await marketDataService.recent(country, now)
    const items = buildPulse(country, facts, headlines, now)
    const ids = items.map((i) => i.id)
    // Words a person or AI wrote are theirs; the rule must not write over them.
    const written = new Set((await prisma.pulseItem.findMany({ where: { id: { in: ids }, meaningBy: { not: 'RULE' } }, select: { id: true } })).map((r) => r.id))
    await prisma.$transaction([
      prisma.pulseItem.updateMany({ where: { country, current: true, id: { notIn: ids } }, data: { current: false } }),
      ...items.map(({ id, ...item }) => {
        const row = { ...item, country, at: new Date(item.at), expiresAt: new Date(item.expiresAt), current: true }
        const { meaning: _, ...rest } = row
        // `status` is left alone, so a finding someone withdrew stays withdrawn.
        return prisma.pulseItem.upsert({ where: { id }, create: { id, ...row }, update: written.has(id) ? rest : row })
      }),
    ])
    return items.length
  },

  /** The live pulse for a country, or for one state: its own prices plus the country's news and rates. */
  async live(place: string, now = new Date()) {
    const country = place.split('/')[0]!
    const rows = await prisma.pulseItem.findMany({
      where: { country, placeId: { in: [...new Set([country, place])] }, current: true, status: 'PUBLISHED', expiresAt: { gt: now } },
      omit: { country: true, status: true, current: true, expiresAt: true, updatedAt: true },
    })
    return arrange(rows, place)
  },

  /** What an account that posts the pulse should post now, given what it already did. We don't post. */
  async posts(country: string, posted: Posted[], now = new Date()) {
    const [live, stories] = await Promise.all([this.live(country, now), storyService.posts(country, now)])
    return choosePosts(live, posted, now, stories).map(({ id, kind, topic, title, seriesId, direction, text, source, sourceUrl, at }) => ({ id, kind, topic, title, seriesId, direction, text, source, sourceUrl, at }))
  },

  async one(id: string) {
    const row = await prisma.pulseItem.findFirst({ where: { id, status: 'PUBLISHED' }, omit: { status: true, expiresAt: true } })
    if (!row) throw notFound('Finding')
    return row
  },

  /** Everything with a lasting page: one per thing we measure, at an address that never changes ("dollar"). */
  async topics(country: string) {
    const rows = await prisma.pulseItem.findMany({
      where: { country, placeId: country, kind: 'price', status: 'PUBLISHED', seriesId: { not: null } },
      orderBy: { at: 'desc' }, distinct: ['seriesId'],
      omit: { country: true, status: true, expiresAt: true, updatedAt: true, points: true },
    })
    const names = new Map((await prisma.series.findMany({ where: { id: { in: rows.map((r) => r.seriesId!) } } })).map((s) => [s.id, s]))
    return rows.map((latest) => {
      const s = names.get(latest.seriesId!)!
      return { slug: slugify(s.name), name: s.name, category: s.category, latest }
    })
  },

  /** One lasting page: the latest finding, two years to draw, and what we said before. */
  async topic(country: string, slug: string, now = new Date()) {
    const found = (await this.topics(country)).find((t) => t.slug === slug)
    if (!found) throw notFound('Topic')
    const { latest } = found
    const from = new Date(now.getTime() - 730 * 864e5).toISOString().slice(0, 10)
    const read = (area: string) => marketDataService.readings(latest.seriesId!, area, latest.source, latest.unit ?? '', from)
    const [own, earlier] = await Promise.all([
      read(country),
      prisma.pulseItem.findMany({
        where: { seriesId: latest.seriesId, placeId: country, status: 'PUBLISHED', id: { not: latest.id }, direction: { in: ['up', 'down'] } },
        orderBy: { at: 'desc' }, take: 12, select: { id: true, title: true, at: true, direction: true },
      }),
    ])
    // World prices (crude oil) are measured nowhere in the country.
    const { source, rows } = own.rows.length ? own : await read('world')
    const inMarkets = rows.some((r) => r.placeId.includes('/'))
    const points = inMarkets ? sameMarketTrend(rows) : rows.map((r) => ({ at: r.at, value: r.value, markets: 1 }))
    const line = source && points.length ? { unit: latest.unit, source, inMarkets, points } : null
    return { ...found, line, earlier }
  },
}
