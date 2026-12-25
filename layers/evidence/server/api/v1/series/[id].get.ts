// GET /api/v1/series/:id?place=ng/borno&from=&to= — one series over time, ready to draw (default: last 2 years).
import { z } from 'zod'
import { defineApiHandler } from '~~/layers/core/server/utils/handler'
import { isDay } from '~~/layers/sources/server/utils/readings'
import { marketDataService } from '~~/layers/evidence/server/services/marketData.service'

const day = z.string().refine(isDay, 'Dates look like 2026-11-30')
const query = z.object({
  place: z.string().regex(/^[a-z0-9-]+(\/[a-z0-9-]+){0,3}$/, 'Places look like ng/borno'),
  from: day.default(() => new Date(Date.now() - 730 * 864e5).toISOString().slice(0, 10)),
  to: day.default(() => new Date().toISOString().slice(0, 10)),
})

export default defineApiHandler((event) => {
  const q = query.parse(getQuery(event))
  return marketDataService.history(getRouterParam(event, 'id')!, q.place, q.from, q.to)
})
