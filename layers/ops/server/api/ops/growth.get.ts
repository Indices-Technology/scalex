// GET /api/ops/growth?tenant=&days= — the growth page. Without tenant: the first business.
import { z } from 'zod'
import { prisma } from '~~/layers/core/server/utils/db'
import { defineApiHandler } from '~~/layers/core/server/utils/handler'
import { buildGrowth, buildPlaybook } from '../../utils/growth'

const query = z.object({
  tenant: z.string().max(60).optional(),
  days: z.coerce.number().int().min(7).max(365).default(28),
})

export default defineApiHandler(async (event) => {
  const q = query.parse(getQuery(event))
  const businesses = await prisma.business.findMany({ select: { tenant: true, name: true, parent: true }, orderBy: { createdAt: 'asc' } })
  const tenant = q.tenant ?? businesses[0]?.tenant
  return {
    businesses,
    growth: tenant ? await buildGrowth(tenant, q.days) : null,
    playbook: await buildPlaybook(),
  }
})
