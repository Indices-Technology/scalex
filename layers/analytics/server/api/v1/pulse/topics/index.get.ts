// GET /api/v1/pulse/topics?country=ng — everything with a lasting page, for a site's index and sitemap.
import { z } from 'zod'
import { defineApiHandler } from '~~/layers/core/server/utils/handler'
import { pulseService } from '~~/layers/analytics/server/services/pulse.service'

const query = z.object({ country: z.string().regex(/^[a-z]{2}$/, 'Send a country, like ng') })

export default defineApiHandler((event) => pulseService.topics(query.parse(getQuery(event)).country))
