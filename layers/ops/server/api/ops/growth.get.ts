// GET /api/ops/growth?tenant=&days= — the growth page. Without tenant: the first business the caller
// may see (a store owner: one of their own; dashboard-auth.ts has already checked a named one).
import { z } from 'zod'
import { prisma } from '~~/layers/core/server/utils/db'
import { defineApiHandler } from '~~/layers/core/server/utils/handler'
import { buildGrowth, buildPlaybook } from '../../utils/growth'
import type { Access } from '../../middleware/dashboard-auth'

const query = z.object({
  tenant: z.string().max(60).optional(),
  days: z.coerce.number().int().min(7).max(365).default(28),
})

export default defineApiHandler(async (event) => {
  const q = query.parse(getQuery(event))
  const access = event.context.access as Access
  const businesses = await prisma.business.findMany({
    where: access.team ? {} : { tenant: { in: access.tenants } },
    select: { tenant: true, name: true, parent: true },
    orderBy: { createdAt: 'asc' },
  })
  const tenant = q.tenant ?? businesses[0]?.tenant
  return {
    team: access.team,
    businesses,
    growth: tenant ? await buildGrowth(tenant, q.days) : null,
    // A store owner sees how plays did everywhere, but only their own written lessons.
    playbook: await buildPlaybook(access.team ? undefined : access.tenants),
  }
})
