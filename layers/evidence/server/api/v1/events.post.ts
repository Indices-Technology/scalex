// POST /api/v1/events — { events: [{ id, actor: { type, ref }, name, at, value?, source?, causedBy?, props? }] }
// Up to 1000 per call; ids already stored are skipped, so resending a window is safe.
import { defineApiHandler } from '~~/layers/core/server/utils/handler'
import { eventsSchema, intakeService } from '../../services/intake.service'

export default defineApiHandler(async (event) =>
  intakeService.addEvents(event.context.tenant, eventsSchema.parse(await readBody(event))),
)
