// POST /api/ops/business/autonomy — { tenant, autonomy: { listing?, post?, scenes? } }: off, suggest or auto.
import { z } from 'zod'
import { defineApiHandler } from '~~/layers/core/server/utils/handler'
import { autonomySchema } from '~~/layers/core/server/utils/autonomy'
import { intakeService } from '~~/layers/evidence/server/services/intake.service'

const bodySchema = z.object({ tenant: z.string().min(1).max(60), autonomy: autonomySchema })

export default defineApiHandler(async (event) => {
  const { tenant, autonomy } = bodySchema.parse(await readBody(event))
  return intakeService.setAutonomy(tenant, autonomy)
})
