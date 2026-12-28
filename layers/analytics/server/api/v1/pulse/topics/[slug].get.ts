// GET /api/v1/pulse/topics/:slug?country=ng — one lasting page's data ("dollar", "imported-rice").
import { z } from 'zod'
import { defineApiHandler } from '~~/layers/core/server/utils/handler'
import { pulseService } from '~~/layers/analytics/server/services/pulse.service'

const query = z.object({ country: z.string().regex(/^[a-z]{2}$/, 'Send a country, like ng') })

export default defineApiHandler((event) => pulseService.topic(query.parse(getQuery(event)).country, getRouterParam(event, 'slug')!))
