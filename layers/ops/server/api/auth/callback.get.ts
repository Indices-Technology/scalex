// GET /api/auth/callback — Eigen sends people back here. Checks the code (PKCE, state, nonce, signed
// ID token), then starts a ScaleX session. Which workspaces they see comes from Member, not from here.
import { eigenCallback, eigenSettings, flowSession, personSession, safeNext, type EigenFlow } from '~~/layers/core/server/utils/eigen'
import { logger } from '~~/layers/core/server/utils/logger'

export default defineEventHandler(async (event) => {
  const s = eigenSettings()
  const fail = (msg: string) => sendRedirect(event, `/signin?error=${encodeURIComponent(msg)}`)
  if (!s) return fail('Sign-in is not set up.')
  const fs = await flowSession(event)
  const flow = fs.data
  await fs.clear()
  if (!flow.state) return fail('Sign-in expired. Please try again.')
  const q = getQuery(event)
  if (typeof q.error === 'string') return fail(q.error === 'access_denied' ? 'Sign-in was cancelled.' : 'Sign-in failed. Please try again.')
  try {
    // The URL Eigen called, on the public host (a proxy's internal host would not match the registered one).
    const here = getRequestURL(event)
    const person = await eigenCallback(s, new URL(here.pathname + here.search, s.appUrl), flow as EigenFlow)
    await (await personSession(event)).update(person)
    return sendRedirect(event, safeNext(flow.next))
  } catch (err) {
    logger.logError('[auth/callback]', err, { requestId: event.context.requestId })
    return fail('Sign-in failed. Please try again.')
  }
})
