// GET /api/v1/pulse/:id — one finding at its permanent address, even after newer ones replaced it.
import { defineApiHandler } from '~~/layers/core/server/utils/handler'
import { pulseService } from '~~/layers/analytics/server/services/pulse.service'

export default defineApiHandler((event) => pulseService.one(getRouterParam(event, 'id')!))
