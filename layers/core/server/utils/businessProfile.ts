import { z } from 'zod'

/**
 * Who the business is, in its own words (docs/PLAN.md §2). Every writer reads this, so no
 * business's voice, country or accounts live in code. Stored in Business.profile.
 */
export const profileSchema = z.object({
  /** What the business is and why people buy from it, one or two sentences. */
  about: z.string().trim().min(10).max(600),
  /** Where its posts go out and whose voice they use. */
  speaksAs: z.string().trim().min(5).max(300),
  /** How it sounds. */
  voice: z.string().trim().max(600).default(''),
  /** Why it is safe to buy, if there is a reason worth saying in posts (escrow, warranty). */
  trust: z.string().trim().max(200).optional(),
  /** ISO 3166 country, e.g. NG. Picks local headlines and occasions. */
  country: z.string().trim().length(2).transform((s) => s.toUpperCase()),
  /** ISO 4217 currency, e.g. NGN. */
  currency: z.string().trim().length(3).transform((s) => s.toUpperCase()),
  /** Things to always or never say, in the business's words. */
  rules: z.array(z.string().trim().min(1).max(200)).max(10).default([]),
  /** Where its products come from: a catalog adapter in sources/server/adapters, and for a store on a market, its id there. */
  catalog: z.object({ adapter: z.string().trim().min(1).max(40), store: z.string().trim().min(1).max(100).optional() }).optional(),
  /** Its Google accounts, and listing changes being watched on the dashboard. */
  search: z
    .object({
      searchConsole: z.string().trim().max(200).optional(),
      merchantCenter: z.string().trim().max(40).optional(),
      watch: z
        .array(
          z.object({
            store: z.string().trim().min(1).max(100),
            label: z.string().trim().min(1).max(200),
            changedOn: z.string().regex(/^\d{4}-\d{2}-\d{2}$/),
          }),
        )
        .max(20)
        .default([]),
    })
    .optional(),
})
export type BusinessProfile = z.infer<typeof profileSchema>

/** A saved profile (Business.profile), or null if it has none (or an invalid one). */
export function readProfile(value: unknown): BusinessProfile | null {
  const p = profileSchema.safeParse(value)
  return p.success ? p.data : null
}

/** 35000 NGN → "₦35,000". */
export const formatMoney = (amount: number, currency: string) =>
  new Intl.NumberFormat('en', { style: 'currency', currency, currencyDisplay: 'narrowSymbol', maximumFractionDigits: 0 }).format(amount)
