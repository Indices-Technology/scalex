/**
 * Catalog adapters: where a business's products come from. The only place client names may
 * appear (docs/ARCHITECTURE.md §1a, tests/clients.spec.ts). A business picks one in its
 * profile (`catalog.adapter`); everything above this layer sees only CatalogProduct.
 */
import { marketxCatalog } from './marketx/catalog'

export interface CatalogProduct {
  ref: string
  slug: string
  title: string
  description: string
  price: number
  currency: string
  storeName: string
  /** The public product page, where a tracked link sends people. */
  url: string
  /** JPEG stills (Meta takes JPEG only), first three photos. */
  imageUrls: string[]
}

export interface CatalogAdapter {
  /** A store's public products that have at least one photo. */
  photoProducts(store: string): Promise<CatalogProduct[]>
  /** Every public product slug of a store, to match its pages in search data. */
  productSlugs(store: string): Promise<string[]>
}

const CATALOGS: Record<string, CatalogAdapter> = { marketx: marketxCatalog }

export const catalogFor = (adapter?: string): CatalogAdapter | undefined => (adapter ? CATALOGS[adapter] : undefined)
