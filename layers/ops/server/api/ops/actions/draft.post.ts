// POST /api/ops/actions/draft — { tenant, experimentId, store, city, shipsFrom, delivery?, count? }.
// ScaleX writes the drafts; nothing goes out until a person approves each one.
import { z } from 'zod'
import { defineApiHandler } from '~~/layers/core/server/utils/handler'
import { actionService, draftSchema } from '~~/layers/act/server/services/action.service'

export default defineApiHandler(async (event) => {
  const body = await readBody(event)
  const tenant = z.string().min(1).max(60).parse(body?.tenant)
  return actionService.draftPosts(tenant, draftSchema.parse(body))
})
