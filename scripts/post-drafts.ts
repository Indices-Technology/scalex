/**
 * Phase 1 reach: draft social posts for real products, for buyers in a chosen city.
 * WRITES NOTHING to MarketX and posts nothing. Output is a review page in reports/.
 *
 *   npx tsx scripts/post-drafts.ts
 *
 * Targets (Joshua, 2026-11-14): Grandeur abayas for Lagos and Abuja, HadronPower for Jos.
 * ponytail: targets and delivery lines hardcoded here; a Campaign table once the approval queue exists.
 */
import 'dotenv/config'
import { readFileSync, writeFileSync } from 'node:fs'
import { profileSchema } from '../layers/core/server/utils/businessProfile'
import { fetchHeadlines } from '../layers/sources/server/utils/news'
import { upcomingOccasions } from '../layers/sources/server/utils/occasions'
import { checkPost, proposePost, type PostInput, type PostProposal } from '../layers/think/server/utils/postProposal'

const MARKETX = 'https://marketx.africa'
const business = { name: 'MarketX', profile: profileSchema.parse(JSON.parse(readFileSync('scripts/profiles/marketx.json', 'utf8'))) }

type Target = { store: string; city: string; delivery: string; shipsFrom: string; slugs?: string[]; count: number }
const TARGETS: Target[] = [
  { store: 'grandeur-store', city: 'Lagos', shipsFrom: 'Ibadan', delivery: 'Ships from Ibadan to Lagos with GIG; the delivery fee shows at checkout.', count: 2 },
  { store: 'grandeur-store', city: 'Abuja', shipsFrom: 'Ibadan', delivery: 'Ships from Ibadan to Abuja with GIG; the delivery fee shows at checkout.', count: 2 },
  {
    store: 'hadronpower',
    city: 'Jos',
    shipsFrom: 'Jos',
    delivery: 'Pick up from the shop in Jos, or have it delivered within Jos; the delivery fee shows at checkout.',
    slugs: [
      'maxi-60x60cm-4-burner-standing-gas-cooker-with-oven-stainless-maxist60mg4g088',
      'itel-portable-power-station-1kwh-lifepo4-500w-solar-input',
    ],
    count: 2,
  },
]

async function get<T>(path: string): Promise<T> {
  const res = await fetch(MARKETX + path)
  if (!res.ok) throw new Error(`GET ${path} → ${res.status}`)
  return ((await res.json()) as { data: T }).data
}

type ApiProduct = {
  id: number
  slug: string
  title: string
  description: string | null
  price: number
  seller: { default_currency: string | null; store_name: string }
  media: { type: 'IMAGE' | 'VIDEO'; url: string }[]
}
const still = (url: string) => url.replace('/image/upload/', '/image/upload/f_jpg,w_768/')
const plain = (html: string | null) => (html ?? '').replace(/<[^>]*>/g, ' ').replace(/&nbsp;/g, ' ').replace(/\s+/g, ' ').trim()

async function pick(t: Target, used: Set<string>): Promise<string[]> {
  if (t.slugs) return t.slugs
  const { products } = await get<{ products: ApiProduct[] }>(`/api/commerce/products?storeSlug=${t.store}&limit=100`)
  // Products with a photo, not already drafted for another city; shuffled so runs differ.
  const pool = products.filter((p) => p.media.filter((m) => m.type === 'IMAGE').length >= 1 && !used.has(p.slug))
  return pool.sort(() => Math.random() - 0.5).slice(0, t.count).map((p) => p.slug)
}

const esc = (s: string) => s.replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' })[c]!)

async function main() {
  const headlines = (await fetchHeadlines(72)).slice(0, 60)
  console.log(`${headlines.length} headlines`)
  const used = new Set<string>()
  const rows: { target: Target; input: PostInput; slug: string; post?: PostProposal; problems: string[]; cost: number | null }[] = []
  for (const t of TARGETS) {
    for (const slug of await pick(t, used)) {
      used.add(slug)
      const p = await get<ApiProduct>(`/api/commerce/products/by-slug/${slug}`)
      const input: PostInput = {
        business,
        product: {
          ref: String(p.id),
          title: p.title.trim(),
          description: plain(p.description).slice(0, 1500),
          price: p.price,
          currency: p.seller.default_currency ?? 'NGN',
          storeName: p.seller.store_name,
          shipsFrom: t.shipsFrom,
          imageUrls: p.media.filter((m) => m.type === 'IMAGE').slice(0, 3).map((m) => still(m.url)),
        },
        city: t.city,
        delivery: t.delivery,
        headlines: headlines.map(({ title, link, source }) => ({ title, link, source })),
        occasions: upcomingOccasions(new Date(), 45, t.city).map(({ name, note }) => ({ name, note })),
      }
      try {
        const res = await proposePost({ tenant: 'marketx', requestId: 'post-drafts' }, input)
        rows.push({ target: t, input, slug, post: res.output, problems: checkPost(input, res.output), cost: res.costUsd })
      } catch (err) {
        if (/invalid x-api-key|credit balance|daily/i.test((err as Error).message)) throw err
        rows.push({ target: t, input, slug, problems: [`failed: ${(err as Error).message}`], cost: null })
      }
      console.log(`${rows.length} ${t.city}: ${p.title}`)
    }
  }

  const date = new Date().toISOString().slice(0, 10)
  const total = rows.reduce((s, r) => s + (r.cost ?? 0), 0)
  writeFileSync(`reports/post-drafts-${date}.json`, JSON.stringify(rows, null, 2))
  const cards = rows
    .map((r) => {
      const hook = r.post?.hook
      const hookLine =
        hook?.kind === 'news'
          ? `News: <a href="${esc(hook.ref)}">${esc(r.input.headlines.find((h) => h.link === hook.ref)?.title ?? hook.ref)}</a>`
          : hook?.kind === 'occasion'
            ? `Occasion: ${esc(hook.ref)}`
            : 'No hook'
      return `<article>
  <header><b>${esc(r.target.city)}</b> · ${esc(r.input.product.storeName)} · <a href="${MARKETX}/product/${r.slug}">${esc(r.input.product.title)}</a></header>
  <div class="row">
    ${r.post ? `<img src="${esc(r.input.product.imageUrls[r.post.photo] ?? '')}" alt="">` : ''}
    <div>
      <pre>${esc(r.post?.caption ?? '').replace('{link}', `<span class="link">${MARKETX}/product/${r.slug}</span>`)}</pre>
      ${r.post?.hashtags.length ? `<p class="tags">${r.post.hashtags.map(esc).join(' ')}</p>` : ''}
      <p class="meta">${hookLine}${hook?.why ? ` · ${esc(hook.why)}` : ''}</p>
      <p class="${r.problems.length ? 'bad' : 'ok'}">${r.problems.length ? 'Checks: ' + r.problems.map(esc).join('; ') : 'Passes all checks'} · confidence ${r.post?.confidence ?? '-'} · $${(r.cost ?? 0).toFixed(3)}</p>
      <details><summary>Claims and sources</summary><ul>${(r.post?.claims ?? []).map((c) => `<li>${esc(c.claim)} <i>(${c.source})</i></li>`).join('')}</ul></details>
    </div>
  </div>
</article>`
    })
    .join('\n')
  const html = `<!doctype html><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>Post drafts ${date}</title>
<style>body{font:15px/1.5 system-ui,sans-serif;max-width:900px;margin:0 auto;padding:24px 16px;background:#f6f6f4;color:#111}article{background:#fff;border:1px solid #e4e3de;border-radius:12px;padding:16px;margin:16px 0}.row{display:flex;gap:16px;flex-wrap:wrap}img{width:220px;max-width:100%;border-radius:8px;object-fit:cover;align-self:flex-start}.row>div{flex:1;min-width:260px}pre{white-space:pre-wrap;font:inherit;margin:8px 0}.link{color:#2a78d6}.tags{color:#2a78d6;margin:4px 0}.meta,.ok,.bad{font-size:13px;color:#555;margin:4px 0}.bad{color:#b42318}.ok{color:#067647}</style>
<h1>Post drafts, ${date}</h1><p>${rows.length} drafts, ${rows.filter((r) => r.post && !r.problems.length).length} pass the checks, AI cost $${total.toFixed(3)}. Nothing was posted. Links will be MarketX trackable links when published.</p>
${cards}`
  writeFileSync(`reports/post-drafts-${date}.html`, html)
  console.log(`→ reports/post-drafts-${date}.html, $${total.toFixed(3)}`)
  process.exit(0)
}

main().catch((e) => {
  console.error(e)
  process.exit(1)
})
