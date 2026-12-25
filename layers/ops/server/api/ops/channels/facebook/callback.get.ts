// GET /api/ops/channels/facebook/callback — Facebook sends people back here. Checks the state, swaps
// the code for Page tokens, keeps each Page and its Instagram account as a channel, back to settings.
import { connectSession } from '~~/layers/core/server/utils/eigen'
import { logger } from '~~/layers/core/server/utils/logger'
import { exchangeMetaCode } from '~~/layers/act/server/utils/meta'
import { channelService } from '~~/layers/act/server/services/channel.service'
import type { Access } from '../../../../middleware/dashboard-auth'

export default defineEventHandler(async (event) => {
  const cs = await connectSession(event)
  const { state, tenant } = cs.data
  await cs.clear()
  const back = (msg: string) => sendRedirect(event, `/growth?${new URLSearchParams({ ...(tenant && { b: tenant }), tab: 'settings', social: msg })}`)
  const q = getQuery(event)
  if (!state || !tenant || q.state !== state) return back('That took too long. Please try again.')
  const access = event.context.access as Access
  if (!access.team && !access.tenants.includes(tenant)) return back('That business is not one of yours.')
  if (typeof q.error === 'string' || typeof q.code !== 'string') return back('Facebook was not connected.')
  try {
    const base = (process.env.SCALEX_PUBLIC_URL || getRequestURL(event).origin).replace(/\/$/, '')
    const accounts = await exchangeMetaCode(q.code, `${base}/api/ops/channels/facebook/callback`)
    if (!accounts.length) return back('No Facebook Page came back. Pick at least one Page when Facebook asks.')
    await channelService.save(tenant, accounts)
    const ig = accounts.filter((a) => a.platform === 'instagram').length
    return back(`Connected ${accounts.length - ig} Page${accounts.length - ig === 1 ? '' : 's'}${ig ? ` and ${ig} Instagram account${ig === 1 ? '' : 's'}` : ''}.`)
  } catch (err) {
    logger.logError('[channels/facebook/callback]', err, { requestId: event.context.requestId, tenant })
    return back('Facebook did not connect. Please try again.')
  }
})
