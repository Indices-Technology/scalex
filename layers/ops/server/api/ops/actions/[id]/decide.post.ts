// POST /api/ops/actions/:id/decide — { tenant, approve, caption? }. Approving is the go-ahead to post.
import { z } from 'zod'
import { defineApiHandler } from '~~/layers/core/server/utils/handler'
import { actionService, decideSchema } from '~~/layers/act/server/services/action.service'

export default defineApiHandler(async (event) => {
  const body = await readBody(event)
  const tenant = z.string().min(1).max(60).parse(body?.tenant)
  return actionService.decide(tenant, z.string().uuid().parse(getRouterParam(event, 'id')), decideSchema.parse(body))
})
