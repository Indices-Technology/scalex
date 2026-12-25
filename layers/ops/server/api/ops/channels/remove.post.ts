// POST /api/ops/channels/remove — { tenant, id }: stop posting to one connected account. Its token is deleted.
import { z } from 'zod'
import { defineApiHandler } from '~~/layers/core/server/utils/handler'
import { channelService } from '~~/layers/act/server/services/channel.service'

const bodySchema = z.object({ tenant: z.string().min(1).max(60), id: z.string().uuid() })

export default defineApiHandler(async (event) => {
  const { tenant, id } = bodySchema.parse(await readBody(event))
  await channelService.remove(tenant, id)
  return { removed: id }
})
