// POST /api/ops/experiments — start a play: { tenant, playKey, actorType, stage, days?, sources?, hypothesis? }.
// Starting it here IS the human approval.
import { z } from 'zod'
import { defineApiHandler } from '~~/layers/core/server/utils/handler'
import { experimentService, startSchema } from '~~/layers/decide/server/services/experiment.service'

export default defineApiHandler(async (event) => {
  const body = await readBody(event)
  const tenant = z.string().min(1).max(60).parse(body?.tenant)
  return experimentService.start(tenant, startSchema.parse(body))
})
