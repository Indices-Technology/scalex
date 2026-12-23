// POST /api/v1/optimizations/:id/applied — { business?, productRef?, values } → the client published it.
// `values` is what actually went live, seller's edits included. Safe to retry. A market reporting for
// one of its stores names the store's workspace in `business`.
import { defineApiHandler } from '~~/layers/core/server/utils/handler'
import { intakeService } from '~~/layers/evidence/server/services/intake.service'
import { appliedSchema } from '../../../../schemas/optimization.schema'
import { optimizationService } from '../../../../services/optimization.service'

export default defineApiHandler(async (event) => {
  const body = appliedSchema.parse(await readBody(event))
  const tenant = await intakeService.actingFor(event.context.tenant, body.business)
  return optimizationService.applied(tenant, getRouterParam(event, 'id')!, body)
})
