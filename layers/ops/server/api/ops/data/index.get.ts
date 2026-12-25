// GET /api/ops/data?run= — the data pipeline for the team: every source, whether it is late, recent runs.
// With `run`, the numbers of that run waiting for review.
import { defineApiHandler } from '~~/layers/core/server/utils/handler'
import { marketDataService } from '~~/layers/evidence/server/services/marketData.service'

export default defineApiHandler<unknown>((event) => {
  const run = getQuery(event).run
  return run ? marketDataService.held(String(run)) : marketDataService.health()
})
