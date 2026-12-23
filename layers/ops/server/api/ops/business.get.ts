// GET /api/ops/business?tenant= — the Connect page: every business, and for the chosen one its saved
// model, whether it has an API key, and what it has sent so far (per event name, and the latest ten).
import { z } from 'zod'
import { prisma } from '~~/layers/core/server/utils/db'
import { defineApiHandler } from '~~/layers/core/server/utils/handler'

const tenantNames = () =>
  (process.env.SCALEX_API_KEYS ?? '').split(',').map((p) => p.slice(0, p.indexOf(':')).trim()).filter(Boolean)

export default defineApiHandler(async (event) => {
  const tenant = z.string().trim().max(60).optional().parse(getQuery(event).tenant || undefined)
  const businesses = await prisma.business.findMany({ select: { tenant: true, name: true, parent: true }, orderBy: { createdAt: 'asc' } })
  if (!tenant) return { businesses, business: null, hasKey: false, received: [], recent: [] }
  const [business, byName, recent] = await Promise.all([
    prisma.business.findUnique({ where: { tenant }, select: { tenant: true, name: true, model: true, createdAt: true } }),
    prisma.event.groupBy({ by: ['actorType', 'name'], where: { tenant }, _count: true, _max: { receivedAt: true } }),
    prisma.event.findMany({
      where: { tenant },
      orderBy: { receivedAt: 'desc' },
      take: 10,
      select: { eventId: true, actorType: true, name: true, at: true, source: true, receivedAt: true },
    }),
  ])
  return {
    businesses,
    business,
    hasKey: tenantNames().includes(tenant),
    received: byName.map((r) => ({ actorType: r.actorType, name: r.name, count: r._count, last: r._max.receivedAt })),
    recent,
  }
})
