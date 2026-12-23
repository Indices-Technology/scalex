// POST /api/ops/business/profile — { tenant, profile }: same as PUT /api/v1/business/profile, for the app.
// A store owner edits how their business is described; where its catalog and search data come from
// stays as the market or the team set it.
import { z } from 'zod'
import { prisma } from '~~/layers/core/server/utils/db'
import { defineApiHandler } from '~~/layers/core/server/utils/handler'
import { profileSchema, readProfile } from '~~/layers/core/server/utils/businessProfile'
import { intakeService } from '~~/layers/evidence/server/services/intake.service'
import type { Access } from '../../../middleware/dashboard-auth'

const bodySchema = z.object({ tenant: z.string().min(1).max(60), profile: profileSchema })

export default defineApiHandler(async (event) => {
  const { tenant, profile } = bodySchema.parse(await readBody(event))
  if (!(event.context.access as Access).team) {
    const row = await prisma.business.findUnique({ where: { tenant }, select: { profile: true } })
    const was = readProfile(row?.profile)
    profile.catalog = was?.catalog
    profile.search = was?.search
  }
  return intakeService.setProfile(tenant, profile)
})
