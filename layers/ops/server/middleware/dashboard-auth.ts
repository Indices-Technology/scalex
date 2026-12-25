import { timingSafeEqual } from 'node:crypto'
import { prisma } from '~~/layers/core/server/utils/db'
import { eigenSettings, isTeam, signedInSub } from '~~/layers/core/server/utils/eigen'

/**
 * Who may use the app, and for which businesses. Sets `event.context.access`:
 *   team   the team password (Basic, SCALEX_DASHBOARD_PASSWORD), or an Indices Account in SCALEX_TEAM_SUBS: everything
 *   member an Indices Account listed in Member: only their own workspaces, and only the store-facing parts
 * The team password stays for scripts and for before Eigen is set up; once it is, the browser goes to
 * /signin instead of the password prompt.
 */
export interface Access {
  team: boolean
  sub?: string
  /** A member's workspaces. Empty for the team, who see all. */
  tenants: string[]
}

const PAGES = ['/dashboard', '/growth', '/connect']
// What a store owner may use: their growth page and what it does. Connecting businesses, the team's
// excluded lists and the Search and AI dashboard stay with the team.
const MEMBER_PATHS = [
  /^\/growth$/,
  /^\/api\/ops\/growth$/,
  /^\/api\/ops\/experiments(\/[^/]+\/stop)?$/,
  /^\/api\/ops\/actions\/(draft|[^/]+\/decide)$/,
  /^\/api\/ops\/business\/(autonomy|profile|connection)$/,
  /^\/api\/ops\/channels\/(facebook\/(start|callback)|remove)$/,
]

function teamPassword(event: Parameters<typeof getHeader>[0]) {
  const want = process.env.SCALEX_DASHBOARD_PASSWORD
  const basic = (getHeader(event, 'authorization') ?? '').match(/^Basic (.+)$/)?.[1]
  if (!want || !basic) return false
  const given = Buffer.from(Buffer.from(basic, 'base64').toString('utf8').split(':').slice(1).join(':'))
  return given.length === Buffer.byteLength(want) && timingSafeEqual(given, Buffer.from(want))
}

export default defineEventHandler(async (event) => {
  const path = event.path.split('?')[0]!
  const page = PAGES.includes(path)
  if (!page && !path.startsWith('/api/ops/')) return
  // Ops writes are JSON only: a cross-site form can't send that without a CORS preflight, so a
  // remembered sign-in can't be used to start or stop experiments from elsewhere.
  if (event.method !== 'GET' && !(getHeader(event, 'content-type') ?? '').includes('application/json')) {
    throw createError({ statusCode: 415, statusMessage: 'JSON only' })
  }

  if (teamPassword(event)) {
    event.context.access = { team: true, tenants: [] } satisfies Access
    return
  }

  const sub = await signedInSub(event)
  if (sub) {
    if (isTeam(sub)) {
      event.context.access = { team: true, sub, tenants: [] } satisfies Access
      return
    }
    const tenants = (await prisma.member.findMany({ where: { sub }, select: { tenant: true } })).map((m) => m.tenant)
    if (!MEMBER_PATHS.some((r) => r.test(path))) {
      if (page) return sendRedirect(event, '/growth')
      throw createError({ statusCode: 403, statusMessage: 'That part of ScaleX is for the ScaleX team' })
    }
    // Every ops call names its business in `tenant` (query or JSON body). Missing = the page picks one of theirs.
    const asked = getQuery(event).tenant ?? (event.method === 'GET' ? undefined : (await readBody(event))?.tenant)
    if (asked !== undefined && !tenants.includes(String(asked))) {
      throw createError({ statusCode: 403, statusMessage: 'That business is not one of yours' })
    }
    event.context.access = { team: false, sub, tenants } satisfies Access
    return
  }

  if (eigenSettings()) {
    if (page) return sendRedirect(event, `/signin?next=${encodeURIComponent(event.path)}`)
    throw createError({ statusCode: 401, statusMessage: 'Sign in' })
  }
  if (!process.env.SCALEX_DASHBOARD_PASSWORD) throw createError({ statusCode: 503, statusMessage: 'Dashboard not configured' })
  setHeader(event, 'www-authenticate', 'Basic realm="ScaleX", charset="UTF-8"')
  throw createError({ statusCode: 401, statusMessage: 'Sign in' })
})
