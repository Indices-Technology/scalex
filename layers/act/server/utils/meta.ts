/**
 * Facebook Pages and Instagram business accounts: connect (Facebook Login for Business) and post
 * photos. Ported from the market's working code; Graph params go on the query string, as Graph wants.
 * Env: SCALEX_META_APP_ID, SCALEX_META_APP_SECRET, and SCALEX_META_CONFIG_ID (the Login Configuration
 * that carries the Page and Instagram permissions; without it Meta returns tokens with no Pages).
 */
const GRAPH = 'https://graph.facebook.com/v25.0'

export const metaConfigured = () => Boolean(process.env.SCALEX_META_APP_ID && process.env.SCALEX_META_APP_SECRET)

/** Used only when no Login Configuration is set (works for app testers). */
const SCOPES = 'pages_show_list,pages_read_engagement,pages_manage_posts,business_management,instagram_basic,instagram_content_publish'

/** Graph errors carry the request URL, token included: never let that reach a log or a person. */
function why(e: unknown, who = 'Facebook'): string {
  const err = e as { data?: { error?: { message?: string; error_user_msg?: string } }; statusCode?: number; message?: string }
  const msg = err?.data?.error?.error_user_msg || err?.data?.error?.message || (err?.statusCode ? `request failed (${err.statusCode})` : err?.message) || 'request failed'
  return `${who}: ${msg}`.replace(/access_token=[^&"\s]+/gi, 'access_token=[redacted]')
}

async function graph<T>(path: string, query: Record<string, string>, method: 'GET' | 'POST' = 'GET', who?: string): Promise<T> {
  const res = await fetch(`${GRAPH}${path}?${new URLSearchParams(query)}`, { method, signal: AbortSignal.timeout(30_000) }).catch((e) => {
    throw new Error(why(e, who))
  })
  const data = await res.json().catch(() => ({}))
  if (!res.ok || data?.error) throw new Error(why({ data, statusCode: res.status }, who))
  return data as T
}

export function authorizeUrl(state: string, redirectUri: string) {
  const config = process.env.SCALEX_META_CONFIG_ID
  const q = new URLSearchParams({
    client_id: process.env.SCALEX_META_APP_ID ?? '',
    redirect_uri: redirectUri,
    response_type: 'code',
    state,
    ...(config ? { config_id: config } : { scope: SCOPES }),
  })
  return `https://www.facebook.com/v25.0/dialog/oauth?${q}`
}

export interface MetaAccount {
  platform: 'facebook' | 'instagram'
  accountId: string
  name: string
  /** The Page's token; an Instagram account is posted to with its Page's token. */
  token: string
}

/**
 * Code → user token → long-lived user token → the Pages they manage (each with its own token, which
 * lasts until they change their password or remove the app) → each Page's linked Instagram account.
 */
export async function exchangeMetaCode(code: string, redirectUri: string): Promise<MetaAccount[]> {
  const app = { client_id: process.env.SCALEX_META_APP_ID ?? '', client_secret: process.env.SCALEX_META_APP_SECRET ?? '' }
  const short = await graph<{ access_token: string }>('/oauth/access_token', { ...app, redirect_uri: redirectUri, code })
  const long = await graph<{ access_token?: string }>('/oauth/access_token', { ...app, grant_type: 'fb_exchange_token', fb_exchange_token: short.access_token }).catch(() => ({ access_token: undefined }))
  const user = long.access_token ?? short.access_token

  type Page = { id: string; name: string; access_token: string; instagram_business_account?: { id: string; username?: string } }
  const fields = 'id,name,access_token,instagram_business_account{id,username}'
  let pages = (await graph<{ data?: Page[] }>('/me/accounts', { access_token: user, fields })).data ?? []
  // A Page shared through the Login Configuration's picker shows up here instead.
  if (!pages.length) pages = (await graph<{ data?: Page[] }>('/me/assigned_pages', { access_token: user, fields })).data ?? []

  return pages.flatMap((p): MetaAccount[] => [
    { platform: 'facebook', accountId: p.id, name: p.name, token: p.access_token },
    ...(p.instagram_business_account
      ? [{ platform: 'instagram' as const, accountId: p.instagram_business_account.id, name: p.instagram_business_account.username ?? `${p.name} (Instagram)`, token: p.access_token }]
      : []),
  ])
}

/** One photo, or several as one multi-photo post. Returns the post id. */
export async function postToPage(pageId: string, token: string, photoUrls: string[], message: string): Promise<string> {
  const urls = photoUrls.filter(Boolean).slice(0, 10)
  if (!urls.length) throw new Error('No photos to post')
  if (urls.length === 1) {
    const r = await graph<{ id?: string; post_id?: string }>(`/${pageId}/photos`, { url: urls[0]!, caption: message, access_token: token }, 'POST')
    const id = r.post_id ?? r.id
    if (!id) throw new Error('Facebook returned no post id')
    return id
  }
  // Stage each photo unpublished, then one feed post that attaches them all, in gallery order.
  const staged = await Promise.allSettled(
    urls.map((url) => graph<{ id: string }>(`/${pageId}/photos`, { url, published: 'false', temporary: 'true', access_token: token }, 'POST')),
  )
  const ids = staged.flatMap((s) => (s.status === 'fulfilled' && s.value.id ? [s.value.id] : []))
  if (!ids.length) throw new Error((staged.find((s) => s.status === 'rejected') as PromiseRejectedResult | undefined)?.reason?.message ?? 'Facebook refused every photo')
  const q: Record<string, string> = { message, access_token: token }
  ids.forEach((id, i) => (q[`attached_media[${i}]`] = JSON.stringify({ media_fbid: id })))
  const r = await graph<{ id?: string }>(`/${pageId}/feed`, q, 'POST')
  if (!r.id) throw new Error('Facebook returned no post id')
  return r.id
}

/**
 * Instagram feed takes JPEG at 4:5 to 1.91:1 only. A Cloudinary image is padded (never cropped) to 4:5
 * JPEG in one conversion; any other URL goes as it is and fails loudly at Meta.
 */
export function igImage(url: string) {
  const i = url.indexOf('/image/upload/')
  if (i === -1) return url
  const head = url.slice(0, i + '/image/upload/'.length)
  const parts = url.slice(head.length).split('/')
  while (parts.length > 1 && /^(?:[a-z]{1,4}_[^,/]+)(?:,[a-z]{1,4}_[^,/]+)*$/.test(parts[0]!)) parts.shift()
  return `${head}c_pad,ar_4:5,b_auto,w_1080,f_jpg,q_auto:good/${parts.join('/')}`
}

/** Instagram processes an image before it can be published: wait until it's ready, up to ~40 s. */
async function ready(container: string, token: string) {
  for (let k = 0; k < 20; k++) {
    const r = await graph<{ status_code?: string; status?: string }>(`/${container}`, { fields: 'status_code,status', access_token: token }, 'GET', 'Instagram').catch(() => ({ status_code: undefined, status: undefined }))
    if (r.status_code === 'FINISHED' || r.status_code === 'PUBLISHED') return
    if (r.status_code === 'ERROR' || r.status_code === 'EXPIRED') throw new Error(`Instagram could not process the image (${r.status ?? r.status_code})`)
    await new Promise((res) => setTimeout(res, 2000))
  }
  throw new Error('Instagram took too long to process the image')
}

/** One photo, or a carousel of up to 10. Returns the post id. */
export async function postToInstagram(igUserId: string, token: string, photoUrls: string[], caption: string): Promise<string> {
  const urls = photoUrls.filter(Boolean).slice(0, 10)
  if (!urls.length) throw new Error('No photos to post')
  const container = (q: Record<string, string>) => graph<{ id: string }>(`/${igUserId}/media`, { ...q, access_token: token }, 'POST', 'Instagram').then((r) => r.id)
  let id: string
  if (urls.length === 1) {
    id = await container({ image_url: igImage(urls[0]!), caption })
  } else {
    const children: string[] = []
    for (const url of urls) children.push(await container({ image_url: igImage(url), is_carousel_item: 'true' }))
    for (const c of children) await ready(c, token)
    id = await container({ media_type: 'CAROUSEL', children: children.join(','), caption })
  }
  await ready(id, token)
  const r = await graph<{ id?: string }>(`/${igUserId}/media_publish`, { creation_id: id, access_token: token }, 'POST', 'Instagram')
  if (!r.id) throw new Error('Instagram returned no post id')
  return r.id
}

/** Meta said the token is no good (expired, password changed, app removed): the person must reconnect. */
export const isTokenError = (message: string) => /session has expired|invalid oauth|error validating access token|has not authorized|code 190|\(#190\)/i.test(message)
