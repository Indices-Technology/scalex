// GET /api/v1/growth?days= — the calling business's own funnel, constraint, plays and experiments.
import { z } from 'zod'
import { defineApiHandler } from '~~/layers/core/server/utils/handler'
import { buildGrowth } from '../../utils/growth'

export default defineApiHandler(async (event) => {
  const days = z.coerce.number().int().min(7).max(365).default(28).parse(getQuery(event).days)
  return buildGrowth(event.context.tenant, days)
})
