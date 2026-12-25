// POST /api/ops/actions/:id/decide — { tenant, approve, caption? }. Approving is the go-ahead to post:
// a business that connected its socials to ScaleX has it posted right away; otherwise its market does.
import { z } from 'zod'
import { defineApiHandler } from '~~/layers/core/server/utils/handler'
import { actionService, decideSchema } from '~~/layers/act/server/services/action.service'
import { channelService } from '~~/layers/act/server/services/channel.service'

export default defineApiHandler(async (event) => {
  const body = await readBody(event)
  const tenant = z.string().min(1).max(60).parse(body?.tenant)
  const id = z.string().uuid().parse(getRouterParam(event, 'id'))
  const decided = await actionService.decide(tenant, id, decideSchema.parse(body))
  if (decided.status !== 'APPROVED') return decided
  const base = (process.env.SCALEX_PUBLIC_URL || getRequestURL(event).origin).replace(/\/$/, '')
  return (await channelService.publish(tenant, id, base)) ?? decided
})
