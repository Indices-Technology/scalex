// POST /api/v1/webhooks — a market tells ScaleX something happened on it (docs/CONNECTORS.md).
// Envelope: { id, type, occurredAt, business?, subject, data }. Types ScaleX doesn't act on yet are
// accepted and ignored, so a market can send everything it has without waiting for us.
//   product.created → { do: 'apply' | 'check' | 'none', why, optimizationId?, values? | notes? }
import { defineApiHandler } from '~~/layers/core/server/utils/handler'
import { intakeService } from '~~/layers/evidence/server/services/intake.service'
import { productCreatedSchema } from '../../schemas/optimization.schema'
import { optimizationService } from '../../services/optimization.service'

export default defineApiHandler(async (event) => {
  const raw = await readBody(event)
  if (raw?.type !== 'product.created') return { handled: false }
  const body = productCreatedSchema.parse(raw)
  const tenant = await intakeService.connectedFor(event.context.tenant, body.business)
  return optimizationService.onProductCreated({ tenant, requestId: event.context.requestId }, body)
})
