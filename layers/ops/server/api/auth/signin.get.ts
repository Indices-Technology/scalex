// GET /api/auth/signin?next= — leave for Indices Account (Eigen) sign-in; back at /api/auth/callback.
import { eigenAuthUrl, eigenSettings, flowSession, safeNext } from '~~/layers/core/server/utils/eigen'

export default defineEventHandler(async (event) => {
  const s = eigenSettings()
  if (!s) throw createError({ statusCode: 404, statusMessage: 'Indices Account sign-in is not set up' })
  const { url, flow } = await eigenAuthUrl(s, safeNext(getQuery(event).next))
  await (await flowSession(event)).update(flow)
  return sendRedirect(event, url.href)
})
