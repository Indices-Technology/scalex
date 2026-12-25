// GET /api/v1/places?parent=ng — the places inside a place: states, then local governments, then markets.
import { z } from 'zod'
import { defineApiHandler } from '~~/layers/core/server/utils/handler'
import { marketDataService } from '~~/layers/evidence/server/services/marketData.service'

const query = z.object({ parent: z.string().min(2).max(200) })

export default defineApiHandler((event) => marketDataService.places(query.parse(getQuery(event)).parent))
