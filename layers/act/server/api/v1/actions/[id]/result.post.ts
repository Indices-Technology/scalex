// POST /api/v1/actions/:id/result — { ok: true, sources, ref? } | { ok: false, error }.
// `sources` are the attribution codes the business put on the links, so the experiment counts them.
import { z } from 'zod'
import { defineApiHandler } from '~~/layers/core/server/utils/handler'
import { actionService, resultSchema } from '../../../../services/action.service'

export default defineApiHandler(async (event) =>
  actionService.report(event.context.tenant, z.string().uuid().parse(getRouterParam(event, 'id')), resultSchema.parse(await readBody(event))),
)
