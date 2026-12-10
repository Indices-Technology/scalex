// POST /api/v1/business — the business describes how it grows: { name, model, excluded? }.
import { defineApiHandler } from '~~/layers/core/server/utils/handler'
import { businessSchema, intakeService } from '../../services/intake.service'

export default defineApiHandler(async (event) =>
  intakeService.setBusiness(event.context.tenant, businessSchema.parse(await readBody(event))),
)
