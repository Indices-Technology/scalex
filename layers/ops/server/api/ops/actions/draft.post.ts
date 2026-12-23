// POST /api/ops/actions/draft — { tenant, experimentId, store, city, shipsFrom, delivery?, count? }.
// ScaleX writes the drafts; nothing goes out until a person approves each one. A store owner drafts
// from their own catalog only, whatever `store` says.
import { z } from 'zod'
import { prisma } from '~~/layers/core/server/utils/db'
import { defineApiHandler } from '~~/layers/core/server/utils/handler'
import { AppError } from '~~/layers/core/server/types/errors'
import { readProfile } from '~~/layers/core/server/utils/businessProfile'
import { actionService, draftSchema } from '~~/layers/act/server/services/action.service'
import type { Access } from '../../../middleware/dashboard-auth'

export default defineApiHandler(async (event) => {
  const body = await readBody(event)
  const tenant = z.string().min(1).max(60).parse(body?.tenant)
  const input = draftSchema.parse(body)
  if (!(event.context.access as Access).team) {
    const row = await prisma.business.findUnique({ where: { tenant }, select: { profile: true } })
    const own = readProfile(row?.profile)?.catalog?.store
    if (!own) throw new AppError('NO_STORE', 'This business has no store in its profile yet', 400)
    input.store = own
  }
  return actionService.draftPosts(tenant, input)
})
