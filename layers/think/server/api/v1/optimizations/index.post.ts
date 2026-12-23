// POST /api/v1/optimizations — propose a better listing for one product (step 0.4b).
// { business?, sellerRef, product, allowedCategories } or { business?, sellerRef, parentId, answers } → the proposal.
// 503 AI_UNAVAILABLE / 429 AI_CAP_REACHED / 409 DISCONNECTED mean "show your normal form": never block the seller.
import { defineApiHandler } from '~~/layers/core/server/utils/handler'
import { intakeService } from '~~/layers/evidence/server/services/intake.service'
import { createSchema } from '../../../schemas/optimization.schema'
import { optimizationService } from '../../../services/optimization.service'

export default defineApiHandler(async (event) => {
  const body = createSchema.parse(await readBody(event))
  const tenant = await intakeService.connectedFor(event.context.tenant, body.business)
  return optimizationService.create({ tenant, requestId: event.context.requestId }, body)
})
