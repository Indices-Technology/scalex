/**
 * Social post proposal: one Facebook/Instagram post about one real product for buyers in one
 * city, optionally hooked to a news headline or an occasion. Phase 1 reach (PLAN.md).
 *
 * Same shape as listingProposal: the model proposes, `checkPost` (plain code) decides whether
 * it is usable, a human approves, the client publishes on its own pages. Nothing here posts.
 */
import { z } from 'zod/v4'
import { callModel, type CallContext, type ModelBlock, type ModelResult } from '../../../core/server/utils/modelGateway'

export const POST_PROMPT_VERSION = 'post-proposal@1'
export const MAX_CAPTION = 900
export const MAX_HASHTAGS = 5
/** Where the product link goes. The client swaps in its own trackable link when it publishes. */
export const LINK = '{link}'

export interface PostInput {
  product: {
    ref: string
    title: string
    description: string
    price: number
    currency: string
    storeName: string
    shipsFrom: string
    imageUrls: string[]
  }
  /** The buyers this post is for. */
  city: string
  /** What may be said about delivery to that city. */
  delivery: string
  headlines: { title: string; link: string; source: string }[]
  occasions: { name: string; note: string }[]
}

export const PostProposalSchema = z.object({
  hook: z.object({
    kind: z.enum(['news', 'occasion', 'none']),
    ref: z.string().describe('For news: the headline link exactly as given. For occasion: its name. For none: empty'),
    why: z.string().describe('One sentence: why this hook honestly connects to this product for these buyers'),
  }),
  caption: z.string().describe(`The post text, under ${MAX_CAPTION} characters, with ${LINK} where the product link goes`),
  photo: z.number().int().describe('Index of the product photo to post (0 = first)'),
  hashtags: z.array(z.string()).describe(`0 to ${MAX_HASHTAGS} hashtags people in this city actually follow`),
  claims: z
    .array(z.object({ claim: z.string(), source: z.enum(['photo', 'seller', 'price', 'headline', 'occasion', 'delivery']) }))
    .describe('Every factual statement in the caption and where it comes from'),
  confidence: z.enum(['high', 'medium', 'low']),
})
export type PostProposal = z.infer<typeof PostProposalSchema>

const SYSTEM = `You write social posts for MarketX, a Nigerian marketplace where buyers pay through escrow: the money is held until they confirm delivery. Each post is about one real product from one real shop, for buyers in one city. It goes out on MarketX's own Facebook page and Instagram, so it speaks as MarketX, never as a person or as the seller.

Sound like a sharp Nigerian friend who knows where to buy things, not like an advert:
- Plain Nigerian English. A light touch of everyday expression is fine where it is natural; never force pidgin.
- Open with the moment or the problem, not the product. Then the product, the price, who it is for, and why it is safe to buy (escrow).
- Short lines. One or two emojis at most, or none. No hashtag walls. No em dashes. No ALL CAPS, no "!!!", no hype words ("amazing", "unbeatable", "best quality", "hurry").
- End with the link: put ${LINK} on its own line where it should go.

Hooks: you get recent Nigerian headlines and upcoming occasions. Use at most one, and only if it honestly connects to this product for these buyers (gas prices and cooking; harmattan cold in Jos; wedding season and outfits). Most headlines will not fit; then use an occasion, or no hook at all. Never use news about death, crime, violence, accidents, disasters, illness, religion or political conflict to sell anything. Never imply the source endorses the product. Refer to a headline in your own words; do not quote it.

Facts: state only what the photos show, what the seller wrote, the price, the delivery line you are given, and the hook. Never invent discounts, stock levels, delivery times, delivery prices, warranties or sizes. The price is the price given, in naira, written like ₦35,000. List every factual statement in claims with its source.

Photo: pick the clearest photo of the product itself.`

function describe(input: PostInput): string {
  const p = input.product
  return [
    `Buyers in: ${input.city}`,
    `Product: ${p.title}`,
    `Price: ${p.price} ${p.currency}`,
    `Shop: ${p.storeName}, ships from ${p.shipsFrom}`,
    `Seller's description: ${p.description || '(none)'}`,
    `Delivery: ${input.delivery}`,
    `Photos: ${p.imageUrls.length} (index 0 to ${p.imageUrls.length - 1}, in the order shown)`,
    '',
    'Upcoming occasions:',
    ...(input.occasions.length ? input.occasions.map((o) => `- ${o.name}: ${o.note}`) : ['- (none)']),
    '',
    'Recent headlines:',
    ...input.headlines.map((h) => `- [${h.source}] ${h.title} | ${h.link}`),
  ].join('\n')
}

export function proposePost(ctx: CallContext, input: PostInput): Promise<ModelResult<PostProposal>> {
  const content: ModelBlock[] = [
    ...input.product.imageUrls.map((url): ModelBlock => ({ type: 'image', source: { type: 'url', url } })),
    { type: 'text', text: describe(input) },
  ]
  return callModel({ ctx, task: 'post-proposal', promptVersion: POST_PROMPT_VERSION, system: SYSTEM, content, schema: PostProposalSchema })
}

const naira = (n: number) => `₦${Math.round(n).toLocaleString('en-US')}`

/** Code decides: the reasons a post can't go out as written. Empty = usable. */
export function checkPost(input: PostInput, post: PostProposal): string[] {
  const problems: string[] = []
  const text = post.caption
  if (text.length > MAX_CAPTION) problems.push(`caption over ${MAX_CAPTION} chars`)
  if (!text.includes(LINK)) problems.push('no product link')
  if (/[—–]/.test(text)) problems.push('em dash')
  if (/!{2,}|\b[A-Z]{5,}\b/.test(text)) problems.push('shouting (!!! or ALL CAPS)')
  if (post.hashtags.length > MAX_HASHTAGS) problems.push(`over ${MAX_HASHTAGS} hashtags`)
  if (post.photo < 0 || post.photo >= input.product.imageUrls.length) problems.push('photo index out of range')
  // Any naira amount must be the real price: a made-up discount is the fastest way to lose trust.
  const amounts = [...text.matchAll(/(?:₦|NGN\s?|N)(\d{1,3}(?:,\d{3})+|\d{4,})/g)].map((m) => Number(m[1]!.replace(/,/g, '')))
  if (amounts.some((a) => a !== Math.round(input.product.price))) problems.push(`amount other than the price ${naira(input.product.price)}`)
  if (/\b(\d+\s*(hours?|hrs?|days?)|same[- ]day|next[- ]day|free delivery|free shipping)\b/i.test(text)) problems.push('delivery promise')
  if (/\b(\d+\s*%\s*off|discount|slashed|was ₦)/i.test(text)) problems.push('discount claim')
  if (/\b(only \d+ left|selling fast|last few|limited stock)\b/i.test(text)) problems.push('scarcity claim')
  // Spaces removed first, so "0803 123 4567" and "Call 0803..." are caught alike.
  if (/(?:\+?234|0)[789][01]\d{8}(?!\d)/.test(text.replace(/[\s-]/g, ''))) problems.push('phone number')
  if (post.hook.kind === 'news' && !input.headlines.some((h) => h.link === post.hook.ref)) problems.push('news hook not from the given headlines')
  if (post.hook.kind === 'occasion' && !input.occasions.some((o) => o.name === post.hook.ref)) problems.push('occasion not from the given list')
  return problems
}
