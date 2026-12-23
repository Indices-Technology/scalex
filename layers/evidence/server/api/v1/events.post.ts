// POST /api/v1/events — { business?, events: [{ id, actor: { type, ref }, name, at, value?, source?, causedBy?, props? }] }
// Up to 1000 per call; ids already stored are skipped, so resending a window is safe.
// `business`: a market sending for one of its stores (its workspace id, from GET /api/v1/stores).
import { defineApiHandler } from '~~/layers/core/server/utils/handler'
import { eventsSchema, intakeService } from '../../services/intake.service'

export default defineApiHandler(async (event) => {
  const body = eventsSchema.parse(await readBody(event))
  return intakeService.addEvents(await intakeService.connectedFor(event.context.tenant, body.business), body)
})
