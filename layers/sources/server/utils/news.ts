/**
 * Nigerian news headlines from public RSS feeds. Headline, link, source and date only, never the
 * article (SOURCES.md: store headline/link/date, not full text). Context for posts, never demand.
 */
export interface Headline {
  title: string
  link: string
  source: string
  published: string | null
}

/** Per country. */
export const FEEDS: Record<string, Record<string, string>> = {
  ng: {
    Punch: 'https://punchng.com/feed/',
    Vanguard: 'https://www.vanguardngr.com/feed/',
    'Premium Times': 'https://www.premiumtimesng.com/feed',
    'Daily Trust': 'https://dailytrust.com/feed/',
    'Channels TV': 'https://www.channelstv.com/feed/',
    Nairametrics: 'https://nairametrics.com/feed/',
    BusinessDay: 'https://businessday.ng/feed/',
  },
}

const decode = (s: string) =>
  s
    .replace(/<!\[CDATA\[([\s\S]*?)\]\]>/g, '$1')
    .replace(/&#8217;|&#039;|&apos;/g, "'")
    .replace(/&#8216;/g, "'")
    .replace(/&#822[01];|&quot;/g, '"')
    .replace(/&#8211;|&#8212;/g, '-')
    .replace(/&amp;/g, '&')
    .replace(/‎/g, '')
    .trim()

export function parseRss(xml: string, source: string): Headline[] {
  return [...xml.matchAll(/<item>([\s\S]*?)<\/item>/g)].flatMap(([, item]) => {
    const tag = (t: string) => item!.match(new RegExp(`<${t}[^>]*>([\\s\\S]*?)</${t}>`))?.[1]
    const title = tag('title')
    const link = tag('link')
    if (!title || !link) return []
    const date = tag('pubDate')
    return [{ title: decode(title), link: decode(link), source, published: date ? new Date(decode(date)).toISOString() : null }]
  })
}

/** Headlines from the last `hours`, newest first, one per title. A dead feed is skipped, not fatal. */
export async function fetchHeadlines(hours = 72, now = new Date(), country = 'ng'): Promise<Headline[]> {
  const lists = await Promise.all(
    Object.entries(FEEDS[country] ?? {}).map(([source, url]) =>
      fetch(url, { headers: { 'user-agent': 'Mozilla/5.0 (ScaleX news reader)' }, signal: AbortSignal.timeout(20_000) })
        .then((r) => (r.ok ? r.text() : ''))
        .then((xml) => parseRss(xml, source))
        .catch(() => []),
    ),
  )
  const since = now.getTime() - hours * 3600_000
  const seen = new Set<string>()
  return lists
    .flat()
    .filter((h) => !h.published || Date.parse(h.published) >= since)
    .filter((h) => !seen.has(h.title.toLowerCase()) && seen.add(h.title.toLowerCase()))
    .sort((a, b) => (b.published ?? '').localeCompare(a.published ?? ''))
}
