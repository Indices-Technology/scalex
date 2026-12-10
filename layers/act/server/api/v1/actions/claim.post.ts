// POST /api/v1/actions/claim — { kind?, limit? } → approved actions, each handed out once.
// The business carries them out on its own accounts, then reports to /actions/:id/result.
import { defineApiHandler } from '~~/layers/core/server/utils/handler'
import { actionService, claimSchema } from '../../../services/action.service'

export default defineApiHandler(async (event) =>
  actionService.claim(event.context.tenant, claimSchema.parse((await readBody(event)) ?? {})),
)
