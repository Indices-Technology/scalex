// POST /api/ops/experiments/:id/stop — { tenant, verdict, notes }. The notes become the playbook.
// Its drafts and not-yet-claimed approvals are withdrawn.
import { z } from 'zod'
import { defineApiHandler } from '~~/layers/core/server/utils/handler'
import { experimentService, stopSchema } from '~~/layers/decide/server/services/experiment.service'
import { actionService } from '~~/layers/act/server/services/action.service'

export default defineApiHandler(async (event) => {
  const body = await readBody(event)
  const tenant = z.string().min(1).max(60).parse(body?.tenant)
  const id = z.string().uuid().parse(getRouterParam(event, 'id'))
  const row = await experimentService.stop(tenant, id, stopSchema.parse(body))
  await actionService.withdraw(id)
  return row
})
