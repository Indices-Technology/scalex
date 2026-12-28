// POST /api/ops/data/review — { run, release }: let a run's held numbers out (and refresh the pulse), or refuse them.
import { z } from 'zod'
import { defineApiHandler } from '~~/layers/core/server/utils/handler'
import { COUNTRIES } from '~~/layers/sources/server/utils/dataCatalog'
import { marketDataService } from '~~/layers/evidence/server/services/marketData.service'
import { pulseService } from '~~/layers/analytics/server/services/pulse.service'

const body = z.object({ run: z.string().uuid(), release: z.boolean() })

export default defineApiHandler(async (event) => {
  const b = body.parse(await readBody(event))
  const count = await marketDataService.review(b.run, b.release)
  if (b.release) for (const country of Object.keys(COUNTRIES)) await pulseService.publish(country)
  return { count }
})
