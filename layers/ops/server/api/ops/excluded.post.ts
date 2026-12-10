// POST /api/ops/excluded — { tenant, excluded: string[] }: the team and test accounts that never count.
import { z } from 'zod'
import { prisma } from '~~/layers/core/server/utils/db'
import { defineApiHandler } from '~~/layers/core/server/utils/handler'

const body = z.object({
  tenant: z.string().min(1).max(60),
  excluded: z.array(z.string().trim().min(1).max(100)).max(1000),
})

export default defineApiHandler(async (event) => {
  const b = body.parse(await readBody(event))
  const row = await prisma.business.update({ where: { tenant: b.tenant }, data: { excluded: [...new Set(b.excluded)] } })
  return { excluded: row.excluded.length }
})
