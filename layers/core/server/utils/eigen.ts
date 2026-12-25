import * as client from 'openid-client'
import type { H3Event } from 'h3'

/**
 * ScaleX as a client of Eigen, the Indices Account service: authorization code + PKCE, then a signed
 * ID token checked against Eigen's keys (signature, issuer, audience, expiry, nonce). Eigen says WHO
 * someone is; ScaleX keeps its own short session, because an ID token can't be recalled.
 */

export interface EigenSettings {
  issuer: string
  clientId: string
  clientSecret: string
  /** Where people reach ScaleX, e.g. https://scalex.indicestech.com. The callback is registered on it. */
  appUrl: string
}

/** Null until ScaleX is registered with Eigen: then the team password is the only way in. */
export function eigenSettings(): EigenSettings | null {
  const { EIGEN_ISSUER: issuer, EIGEN_CLIENT_ID: clientId, EIGEN_CLIENT_SECRET: clientSecret, SCALEX_PUBLIC_URL: appUrl } = process.env
  return issuer && clientId && clientSecret && appUrl && sessionPassword() ? { issuer, clientId, clientSecret, appUrl: appUrl.replace(/\/$/, '') } : null
}

let discovered: Promise<client.Configuration> | undefined
export function eigenConfig(s: EigenSettings) {
  if (!discovered) {
    discovered = client.discovery(new URL(s.issuer), s.clientId, undefined, client.ClientSecretBasic(s.clientSecret))
    discovered.catch(() => (discovered = undefined))
  }
  return discovered
}

/** What waits in a sealed cookie between leaving for Eigen and coming back. */
export interface EigenFlow {
  verifier: string
  state: string
  nonce: string
  next: string
}

export async function eigenAuthUrl(s: EigenSettings, next: string) {
  const flow: EigenFlow = { verifier: client.randomPKCECodeVerifier(), state: client.randomState(), nonce: client.randomNonce(), next }
  const url = client.buildAuthorizationUrl(await eigenConfig(s), {
    redirect_uri: `${s.appUrl}/api/auth/callback`,
    scope: 'openid email',
    code_challenge: await client.calculatePKCECodeChallenge(flow.verifier),
    code_challenge_method: 'S256',
    state: flow.state,
    nonce: flow.nonce,
  })
  return { url, flow }
}

/** Eigen's verified answer. Throws on any failed check. */
export async function eigenCallback(s: EigenSettings, currentUrl: URL, flow: EigenFlow) {
  const tokens = await client.authorizationCodeGrant(await eigenConfig(s), currentUrl, {
    pkceCodeVerifier: flow.verifier,
    expectedState: flow.state,
    expectedNonce: flow.nonce,
    idTokenExpected: true,
  })
  const c = tokens.claims()!
  return { sub: c.sub, email: typeof c.email === 'string' ? c.email.toLowerCase() : undefined }
}

// Sessions: h3's sealed cookies (encrypted and signed with SCALEX_SESSION_SECRET, 32+ chars).
const sessionPassword = () => {
  const p = process.env.SCALEX_SESSION_SECRET
  return p && p.length >= 32 ? p : null
}
const sealed = (name: string, maxAge: number) => ({ name, maxAge, password: sessionPassword()!, cookie: { sameSite: 'lax' as const, httpOnly: true, secure: !import.meta.dev } })

export interface Person {
  sub?: string
  email?: string
}
export const personSession = (event: H3Event) => useSession<Person>(event, sealed('sx', 7 * 86_400))
export const flowSession = (event: H3Event) => useSession<Partial<EigenFlow>>(event, sealed('sx_flow', 600))
/** Connecting a social account: which business it's for, between leaving for the platform and coming back. */
export const connectSession = (event: H3Event) => useSession<{ state?: string; tenant?: string }>(event, sealed('sx_connect', 600))

/** The signed-in person's Indices Account id, or null. */
export async function signedInSub(event: H3Event) {
  if (!sessionPassword()) return null
  return (await personSession(event)).data.sub ?? null
}

/** Team members who sign in with their Indices Account: SCALEX_TEAM_SUBS, comma separated. */
export const isTeam = (sub: string) => (process.env.SCALEX_TEAM_SUBS ?? '').split(',').map((s) => s.trim()).filter(Boolean).includes(sub)

/** Only a path on this site: no `//host`, no backslash tricks. */
export const safeNext = (v: unknown) => (typeof v === 'string' && /^\/(?![/\\])[^\s]*$/.test(v) ? v : '/growth')
