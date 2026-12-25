// GET /api/v1/series — everything we measure: id, name, category, first and last day.
import { defineApiHandler } from '~~/layers/core/server/utils/handler'
import { marketDataService } from '~~/layers/evidence/server/services/marketData.service'

export default defineApiHandler(() => marketDataService.catalogue())
