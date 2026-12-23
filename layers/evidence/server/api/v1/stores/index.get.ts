// GET /api/v1/stores — a market's stores that have a ScaleX workspace: [{ tenant, name, ref }].
// The market sends each one's events with { business: tenant }.
import { defineApiHandler } from '~~/layers/core/server/utils/handler'
import { intakeService } from '../../../services/intake.service'

export default defineApiHandler((event) => intakeService.stores(event.context.tenant))
