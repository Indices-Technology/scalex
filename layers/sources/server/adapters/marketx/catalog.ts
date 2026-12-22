/** MarketX's public catalogue, read-only. Used to know which product pages belong to a store. */
const MARKETX = 'https://marketx.africa'

export async function storeProductSlugs(storeSlug: string): Promise<string[]> {
  const slugs: string[] = []
  for (let offset = 0; ; offset += 100) {
    const res = await fetch(`${MARKETX}/api/commerce/products?storeSlug=${encodeURIComponent(storeSlug)}&limit=100&offset=${offset}`)
    if (!res.ok) throw new Error(`MarketX products ${res.status}`)
    const body = await res.json()
    const page: { slug: string }[] = body.data?.products ?? body.products ?? []
    slugs.push(...page.map((p) => p.slug))
    if (page.length < 100) return slugs
  }
}

export interface CatalogProduct {
  ref: string
  slug: string
  title: string
  description: string
  price: number
  currency: string
  storeName: string
  /** JPEG stills (Meta takes JPEG only), first three photos. */
  imageUrls: string[]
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

/** A store's public products that have at least one photo (first 100). */
export async function storePhotoProducts(storeSlug: string): Promise<CatalogProduct[]> {
  const res = await fetch(`${MARKETX}/api/commerce/products?storeSlug=${encodeURIComponent(storeSlug)}&limit=100`)
  if (!res.ok) throw new Error(`MarketX products ${res.status}`)
  const body = await res.json()
  const page: ApiProduct[] = body.data?.products ?? body.products ?? []
  return page
    .filter((p) => p.media.some((m) => m.type === 'IMAGE'))
    .map((p) => ({
      ref: String(p.id),
      slug: p.slug,
      title: p.title.trim(),
      description: plain(p.description).slice(0, 1500),
      price: p.price,
      currency: p.seller.default_currency ?? 'NGN',
      storeName: p.seller.store_name,
      imageUrls: p.media.filter((m) => m.type === 'IMAGE').slice(0, 3).map((m) => still(m.url)),
    }))
}
