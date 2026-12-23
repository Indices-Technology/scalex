// POST /api/ops/business/connection — { tenant, connected }: a store turns ScaleX off or back on.
// Off: ScaleX takes no events, webhooks or suggestions for it; its history stays.
import { z } from 'zod'
import { defineApiHandler } from '~~/layers/core/server/utils/handler'
import { intakeService } from '~~/layers/evidence/server/services/intake.service'

const bodySchema = z.object({ tenant: z.string().min(1).max(60), connected: z.boolean() })

export default defineApiHandler(async (event) => {
  const { tenant, connected } = bodySchema.parse(await readBody(event))
  await intakeService.setConnection(tenant, { connected })
  return { tenant, connected }
})
