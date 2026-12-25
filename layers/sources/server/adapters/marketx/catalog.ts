/** MarketX's public catalogue, read-only, through its public products API. */
import type { CatalogAdapter, CatalogProduct } from '../index'

const MARKETX = 'https://marketx.africa'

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

async function page(store: string, offset: number): Promise<ApiProduct[]> {
  const res = await fetch(`${MARKETX}/api/commerce/products?storeSlug=${encodeURIComponent(store)}&limit=100&offset=${offset}`)
  if (!res.ok) throw new Error(`MarketX products ${res.status}`)
  const body = await res.json()
  return body.data?.products ?? body.products ?? []
}

export const marketxCatalog: CatalogAdapter = {
  async productSlugs(store) {
    const slugs: string[] = []
    for (let offset = 0; ; offset += 100) {
      const rows = await page(store, offset)
      slugs.push(...rows.map((p) => p.slug))
      if (rows.length < 100) return slugs
    }
  },

  // ponytail: first 100 products only; page through like productSlugs when a store has more.
  async photoProducts(store) {
    return (await page(store, 0))
      .filter((p) => p.media.some((m) => m.type === 'IMAGE'))
      .map(
        (p): CatalogProduct => ({
          ref: String(p.id),
          slug: p.slug,
          url: `${MARKETX}/product/${p.slug}`,
          title: p.title.trim(),
          description: plain(p.description).slice(0, 1500),
          price: p.price,
          currency: p.seller.default_currency ?? 'NGN',
          storeName: p.seller.store_name,
          imageUrls: p.media.filter((m) => m.type === 'IMAGE').slice(0, 3).map((m) => still(m.url)),
        }),
      )
  },
}
