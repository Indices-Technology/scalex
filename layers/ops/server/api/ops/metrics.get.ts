// GET /api/ops/metrics?tenant= — the Search and AI dashboard for one business. Without tenant: the first.
// Behind the dashboard password (middleware/dashboard-auth.ts), not an API key.
import { z } from 'zod'
import { prisma } from '~~/layers/core/server/utils/db'
import { defineApiHandler } from '~~/layers/core/server/utils/handler'
import { buildMetrics } from '../../utils/metrics'

const query = z.object({ tenant: z.string().max(60).optional() })

export default defineApiHandler(async (event) => {
  const q = query.parse(getQuery(event))
  const tenant = q.tenant ?? (await prisma.business.findFirst({ orderBy: { createdAt: 'asc' }, select: { tenant: true } }))?.tenant
  return tenant ? buildMetrics(tenant) : null
})
