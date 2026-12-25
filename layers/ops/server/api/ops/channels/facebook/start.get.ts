// GET /api/ops/channels/facebook/start?tenant= — leave for Facebook to connect the business's Pages
// and their Instagram accounts. Back at ./callback. dashboard-auth.ts has checked the tenant is theirs.
import { randomBytes } from 'node:crypto'
import { z } from 'zod'
import { connectSession } from '~~/layers/core/server/utils/eigen'
import { authorizeUrl, metaConfigured } from '~~/layers/act/server/utils/meta'

export default defineEventHandler(async (event) => {
  const tenant = z.string().min(1).max(60).parse(getQuery(event).tenant)
  if (!metaConfigured() || !process.env.SCALEX_SESSION_SECRET) throw createError({ statusCode: 503, statusMessage: 'Connecting Facebook is not set up yet' })
  const state = randomBytes(16).toString('base64url')
  await (await connectSession(event)).update({ state, tenant })
  const base = (process.env.SCALEX_PUBLIC_URL || getRequestURL(event).origin).replace(/\/$/, '')
  return sendRedirect(event, authorizeUrl(state, `${base}/api/ops/channels/facebook/callback`))
})
