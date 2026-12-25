/**
 * Tracked links: pure helpers for minting, filling captions and telling people from robots.
 * The redirect itself is routes/l/[code].get.ts.
 */
import { createHash, randomBytes } from 'node:crypto'

/** 8 url-safe characters (48 bits). Markets accept [A-Za-z0-9_-]{4,32} as a source code. */
export const newCode = () => randomBytes(6).toString('base64url')

/** Where a tracked link sends people: the product page, with the code the market keeps on the order. */
export function destination(url: string, code: string) {
  const u = new URL(url)
  u.searchParams.set('src', code)
  return u.toString()
}

const tagLine = (tags: string[]) =>
  tags.map((t) => '#' + t.replace(/^#+/, '').replace(/\s+/g, '')).filter((t) => t.length > 1).join(' ')

/** The approved caption exactly as written, `{link}` made a tracked link, hashtags last. */
export function fillCaption(caption: string, link: string, hashtags: string[] = []) {
  const text = caption.includes('{link}') ? caption.replaceAll('{link}', link) : `${caption}\n\n${link}`
  return [text, tagLine(hashtags)].filter(Boolean).join('\n\n')
}

/**
 * Link-preview fetchers and crawlers, by user agent. Facebook opens every posted link to draw its
 * preview; those still get redirected, they just are not counted. No user agent counts as a robot.
 */
const BOT_UA =
  /bot\b|bot\/|crawl|spider|slurp|facebookexternalhit|facebookcatalog|meta-external|preview|headless|python|curl|wget|okhttp|go-http|axios|node-fetch|whatsapp\/|telegram|skypeuripreview|discord|linkedin|embedly|vkshare|pinterest/i

// ponytail: Meta's IPv4 blocks only (its link scanners use a normal Chrome UA); add cloud ranges if
// scanner traffic from them shows up in results.
const META_CIDRS = [
  '31.13.24.0/21', '31.13.64.0/18', '57.141.0.0/16', '66.220.144.0/20', '69.63.176.0/20', '69.171.224.0/19',
  '102.132.96.0/20', '129.134.0.0/16', '157.240.0.0/16', '163.70.128.0/17', '173.252.64.0/18',
  '179.60.192.0/22', '185.60.216.0/22', '204.15.20.0/22',
].map((c) => {
  const [ip, bits] = c.split('/')
  const mask = (~0 << (32 - Number(bits))) >>> 0
  return [(ipv4(ip!)! & mask) >>> 0, mask] as const
})

function ipv4(ip: string): number | null {
  const p = ip.split('.').map(Number)
  if (p.length !== 4 || p.some((n) => !Number.isInteger(n) || n < 0 || n > 255)) return null
  return ((p[0]! << 24) | (p[1]! << 16) | (p[2]! << 8) | p[3]!) >>> 0
}

function isMetaIp(ip: string) {
  if (ip.toLowerCase().startsWith('2a03:2880:')) return true
  const n = ipv4(ip.replace(/^::ffff:/, ''))
  return n !== null && META_CIDRS.some(([net, mask]) => (n & mask) >>> 0 === net)
}

/** A visit that should not count as a person: a crawler's user agent, or Meta's own network. */
export const isBot = (ua?: string | null, ip?: string | null) => !ua || BOT_UA.test(ua) || (!!ip && isMetaIp(ip))

/** A stable, anonymous id for a visitor on one day: the same phone tapping twice counts once. */
export const visitorRef = (ip: string | null | undefined, ua: string, salt: string, day: string) =>
  'v_' + createHash('sha256').update(`${salt}|${day}|${ip ?? ''}|${ua}`).digest('base64url').slice(0, 16)
