import { prisma } from '~~/layers/core/server/utils/db'
import { notFound } from '~~/layers/core/server/types/errors'
import { marketDataService } from '~~/layers/evidence/server/services/marketData.service'
import { arrange, buildPulse } from '../utils/pulse'

export const pulseService = {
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

  async one(id: string) {
    const row = await prisma.pulseItem.findFirst({ where: { id, status: 'PUBLISHED' }, omit: { status: true, expiresAt: true } })
    if (!row) throw notFound('Finding')
    return row
  },
}
