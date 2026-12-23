// POST /api/ops/business/profile — { tenant, profile }: same as PUT /api/v1/business/profile, for the team.
import { z } from 'zod'
import { defineApiHandler } from '~~/layers/core/server/utils/handler'
import { profileSchema } from '~~/layers/core/server/utils/businessProfile'
import { intakeService } from '~~/layers/evidence/server/services/intake.service'

const bodySchema = z.object({ tenant: z.string().min(1).max(60), profile: profileSchema })

export default defineApiHandler(async (event) => {
  const { tenant, profile } = bodySchema.parse(await readBody(event))
  return intakeService.setProfile(tenant, profile)
})
