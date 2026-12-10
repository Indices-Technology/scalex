import type { ActorRole, StageKind } from '../../../core/server/utils/businessModel'
import type { Constraint } from './diagnosis'

/**
 * The play library: reusable growth moves for any business. A play says which kind of actor it
 * moves and into which kind of stage, so the engine can offer it against a diagnosed constraint
 * without knowing the business. New plays are added here; what each one achieved lives in
 * Experiment rows (the playbook).
 */
export interface Play {
  key: string
  name: string
  what: string
  roles: ActorRole[]
  moves: StageKind[]
  channels: string[]
  /** What it costs per run: free, AI spend, or a reward/fee per outcome or click. */
  cost: 'free' | 'ai' | 'per_sale' | 'per_click'
  /** ready: ScaleX runs it. assisted: ScaleX prepares it, a person does it. planned: not built. */
  mode: 'ready' | 'assisted' | 'planned'
  /** Value events per week the business must already have before this play is allowed. */
  minWeeklyValue?: number
  /** How it runs, in order, and who does each step. */
  steps: PlayStep[]
  /** A sample of what it produces, with {business} {product} {city} {price} {link} {name} to fill in. */
  material: Material
}

export interface PlayStep {
  who: 'scalex' | 'you' | 'business'
  text: string
}

export interface Material {
  kind: 'post' | 'message' | 'email' | 'card' | 'listing' | 'search' | 'notice' | 'checklist' | 'ad'
  /** Channel or surface it appears on, e.g. "WhatsApp status". */
  where: string
  title?: string
  body: string
  /** listing: the text before. */
  before?: string
  /** checklist items, or extra lines. */
  items?: string[]
  cta?: string
}

const BASE: Omit<Play, 'steps' | 'material'>[] = [
  {
    key: 'listing-optimizer',
    name: 'Listing optimizer',
    what: 'Rewrite titles and descriptions in the words buyers actually search, from visible facts only.',
    roles: ['demand'],
    moves: ['reach', 'visit'],
    channels: ['search'],
    cost: 'ai',
    mode: 'ready',
  },
  {
    key: 'search-pages',
    name: 'Search pages and free listings',
    what: 'Find pages Google skips or marks empty, fix them, and keep products in free shopping listings.',
    roles: ['demand', 'user'],
    moves: ['reach', 'visit'],
    channels: ['search', 'google-shopping'],
    cost: 'free',
    mode: 'ready',
  },
  {
    key: 'social-posts',
    name: 'Timely social posts',
    what: 'Posts tied to what people care about this week (occasions, local news), one product, one city.',
    roles: ['demand'],
    moves: ['reach', 'visit'],
    channels: ['facebook', 'instagram'],
    cost: 'ai',
    mode: 'assisted',
  },
  {
    key: 'share-kit',
    name: 'Share kit with reward',
    what: 'Personal links and ready-to-post images for customers and fans, paid only when a share becomes a sale.',
    roles: ['demand', 'partner'],
    moves: ['reach', 'visit', 'signup'],
    channels: ['whatsapp', 'status', 'groups'],
    cost: 'per_sale',
    mode: 'assisted',
  },
  {
    key: 'supply-led-sharing',
    name: 'Sellers bring their own audience',
    what: 'Give each seller a card and link for their own followers, so their audience buys through the platform.',
    roles: ['demand', 'supply'],
    moves: ['reach', 'visit', 'refer'],
    channels: ['whatsapp', 'instagram', 'facebook'],
    cost: 'free',
    mode: 'assisted',
  },
  {
    key: 'community-seeding',
    name: 'Community seeding',
    what: 'City groups, campus reps and local communities, each with its own link so results are counted.',
    roles: ['demand', 'user'],
    moves: ['reach', 'visit', 'signup'],
    channels: ['groups', 'events'],
    cost: 'free',
    mode: 'assisted',
  },
  {
    key: 'first-value-trust',
    name: 'Trust before the first purchase',
    what: 'Show new people why it is safe (protected payment, reviews, delivery) at the moment they hesitate.',
    roles: ['demand', 'user'],
    moves: ['activate', 'value'],
    channels: ['in-app', 'email'],
    cost: 'free',
    mode: 'planned',
  },
  {
    key: 'checkout-rescue',
    name: 'Checkout rescue',
    what: 'People who started but did not finish get help (delivery fee, payment issue) within the hour, on a channel they opted into.',
    roles: ['demand', 'user'],
    moves: ['value'],
    channels: ['email', 'push', 'whatsapp-opt-in'],
    cost: 'free',
    mode: 'planned',
  },
  {
    key: 'first-order-credit',
    name: 'First order credit',
    what: 'A small credit on the first order, paid only when it completes, capped per sale.',
    roles: ['demand'],
    moves: ['value'],
    channels: ['in-app'],
    cost: 'per_sale',
    mode: 'planned',
  },
  {
    key: 'win-back',
    name: 'Win back past customers',
    what: 'Past customers hear about new stock in what they bought before, in their city.',
    roles: ['demand', 'user'],
    moves: ['repeat'],
    channels: ['email', 'push'],
    cost: 'free',
    mode: 'planned',
  },
  {
    key: 'referral-reward',
    name: 'Invite and earn',
    what: 'Customers invite friends; both are rewarded after the friend completes a first purchase.',
    roles: ['demand', 'user'],
    moves: ['refer', 'signup'],
    channels: ['whatsapp', 'in-app'],
    cost: 'per_sale',
    mode: 'assisted',
  },
  {
    key: 'supply-recruit',
    name: 'Recruit suppliers',
    what: 'Find businesses that already sell what buyers search for, rank them, and invite them with a personal link.',
    roles: ['supply', 'partner'],
    moves: ['reach', 'signup'],
    channels: ['instagram', 'whatsapp', 'in-person'],
    cost: 'free',
    mode: 'assisted',
  },
  {
    key: 'supply-setup-help',
    name: 'Supplier setup help',
    what: 'New suppliers get the one missing setup step (photos, prices, delivery, payout) done with them.',
    roles: ['supply'],
    moves: ['activate'],
    channels: ['email', 'whatsapp-opt-in', 'call'],
    cost: 'free',
    mode: 'assisted',
  },
  {
    key: 'supply-first-sale',
    name: 'First sale for new suppliers',
    what: 'Put new suppliers\' best items first in every reach play until they make a first sale.',
    roles: ['supply'],
    moves: ['value'],
    channels: ['search', 'facebook', 'instagram'],
    cost: 'free',
    mode: 'assisted',
  },
  {
    key: 'paid-ads',
    name: 'Paid ads',
    what: 'Paid search or social ads to proven products, only once organic sales show what converts.',
    roles: ['demand', 'user', 'supply'],
    moves: ['reach', 'visit'],
    channels: ['google-ads', 'meta-ads'],
    cost: 'per_click',
    mode: 'planned',
    minWeeklyValue: 10,
  },
]

const S = (who: PlayStep['who'], text: string): PlayStep => ({ who, text })
const MEASURE = S('scalex', 'Counts the people its links bring and compares the stage with the same number of days before.')

/** What each play looks like in practice. Copy rules: no em-dashes, no made-up discounts or deadlines. */
const GUIDES: Record<string, Pick<Play, 'steps' | 'material'>> = {
  'listing-optimizer': {
    steps: [
      S('scalex', 'Reads each listing and its photos, and the words buyers search with.'),
      S('scalex', 'Rewrites the title and description using only facts it can see or the seller gave.'),
      S('scalex', 'Checks every claim in code; anything it cannot confirm becomes a question for the seller.'),
      S('business', 'Applies the changes for stores that opted in, keeps the original for undo.'),
      MEASURE,
    ],
    material: { kind: 'listing', where: 'Product page and search', before: 'Abaya new stock', body: 'Black Crepe Abaya with Stone Cuffs, Free Size', items: ['Fabric: crepe', 'Sleeve: long, stone cuffs', 'Size: free size'] },
  },
  'search-pages': {
    steps: [
      S('scalex', 'Reads Search Console and Merchant Center every day.'),
      S('scalex', 'Lists pages Google skipped or marked empty, and products rejected from free listings, with the reason.'),
      S('business', 'Fixes the cause (missing price, empty page, broken image).'),
      S('scalex', 'Asks Google to look again and watches the pages come back.'),
      MEASURE,
    ],
    material: { kind: 'search', where: 'Google search and Shopping', title: '{product} in {city} | {business}', body: '{price}. Pay safely, the seller is paid after you confirm delivery. Delivery across Nigeria.' },
  },
  'social-posts': {
    steps: [
      S('scalex', 'Picks products with good photos for one city and finds this week\'s occasions and local news.'),
      S('scalex', 'Writes one post per product and checks it: real price, no delivery promise, no discount claims.'),
      S('you', 'Read each draft on the Approvals tab, edit if you like, approve or reject.'),
      S('business', 'Posts approved drafts on its own Facebook Page and Instagram with a tracked link per Page.'),
      MEASURE,
    ],
    material: {
      kind: 'post',
      where: 'Facebook Page and Instagram',
      body: 'Getting ready for the weekend in {city}? The {product} is {price}, from a shop that ships to you. Your money is held until it arrives.\n\nSee it here: {link}',
      items: ['#{city}', '#Abaya', '#ShopSafe'],
    },
  },
  'share-kit': {
    steps: [
      S('scalex', 'Makes each customer a personal link and a ready-to-post image for their favourite product.'),
      S('business', 'Shows the kit after a purchase and on the product page.'),
      S('you', 'Set the reward, paid only when a shared link becomes a completed sale.'),
      MEASURE,
    ],
    material: { kind: 'message', where: 'WhatsApp status', body: 'Got my {product} from {business} and it came exactly as shown. {price}, payment held until delivery: {link}' },
  },
  'supply-led-sharing': {
    steps: [
      S('scalex', 'Makes each seller a share card with photo, price, QR and their own link.'),
      S('business', 'Puts the card one tap away in the seller\'s dashboard.'),
      S('scalex', 'Reminds sellers who have not shared this week, with their best item.'),
      MEASURE,
    ],
    material: { kind: 'card', where: 'Seller\'s WhatsApp and Instagram', title: '{product}', body: '{price} · Pay on {business}, protected until delivery', cta: 'Scan or tap to order' },
  },
  'community-seeding': {
    steps: [
      S('you', 'Choose the groups and people: city groups, campus reps, associations.'),
      S('scalex', 'Gives each one a separate link and a short post that fits the group.'),
      S('you', 'Share with the group owner or rep, who posts it.'),
      MEASURE,
    ],
    material: { kind: 'message', where: 'Community group', body: 'For everyone in {city}: {business} lists local shops where your payment is held until you receive the item. This week: {product} at {price}. {link}' },
  },
  'first-value-trust': {
    steps: [
      S('scalex', 'Finds the moment new people stop (product page, delivery fee, payment).'),
      S('business', 'Shows the trust message right there: protected payment, reviews, delivery.'),
      MEASURE,
    ],
    material: { kind: 'notice', where: 'Product and checkout page', title: 'Your money is safe', body: 'We hold your payment until you confirm delivery. If it does not arrive as shown, you get it back.' },
  },
  'checkout-rescue': {
    steps: [
      S('scalex', 'Spots checkouts not finished after an hour, and why (delivery fee, failed payment).'),
      S('business', 'Sends one helpful message on a channel the person opted into.'),
      MEASURE,
    ],
    material: { kind: 'email', where: 'Email', title: 'Your {product} is still waiting', body: 'Hi {name}, your order did not go through. If the payment failed, you can try again here: {link}. Your money is only released to the seller after delivery.', cta: 'Finish my order' },
  },
  'first-order-credit': {
    steps: [
      S('you', 'Set the credit and the cap per sale.'),
      S('business', 'Shows it to first-time buyers and pays it only when the order completes.'),
      MEASURE,
    ],
    material: { kind: 'notice', where: 'Checkout', title: 'First order', body: 'A credit is applied to your first order on {business} when it completes.' },
  },
  'win-back': {
    steps: [
      S('scalex', 'Finds past customers whose category has new stock in their city.'),
      S('business', 'Sends one message with three new items.'),
      MEASURE,
    ],
    material: { kind: 'email', where: 'Email or push', title: 'New in {city}: more like your last order', body: 'Hi {name}, sellers near you just listed new items like the one you bought. {product} is {price}.', cta: 'See what is new' },
  },
  'referral-reward': {
    steps: [
      S('business', 'Gives each customer an invite link.'),
      S('scalex', 'Tracks invites through to a first completed purchase.'),
      S('business', 'Rewards both people only after that purchase completes.'),
      MEASURE,
    ],
    material: { kind: 'message', where: 'WhatsApp', body: 'I use {business} to buy from shops in {city}, the payment is held until delivery. Join with my link and we both get a reward after your first order: {link}' },
  },
  'supply-recruit': {
    steps: [
      S('scalex', 'Finds businesses already selling what buyers search for, from permitted sources only.'),
      S('scalex', 'Ranks them and writes a short personal invite with their own link.'),
      S('you', 'Send each invite yourself, never as a bulk or cold business message.'),
      MEASURE,
    ],
    material: { kind: 'message', where: 'Instagram DM', body: 'Hi {name}, people in {city} are searching for what you sell. {business} lists your shop for free and holds buyers\' payments until delivery, so they buy with confidence. Your invite: {link}' },
  },
  'supply-setup-help': {
    steps: [
      S('scalex', 'Finds new suppliers stuck on one setup step.'),
      S('you', 'Do that step with them: a call or a message they opted into.'),
      MEASURE,
    ],
    material: { kind: 'checklist', where: 'Supplier onboarding', title: 'Ready to sell', body: 'One step left before buyers can order:', items: ['Clear photos on a plain background', 'Price for every size', 'Delivery cities set', 'Payout account added'] },
  },
  'supply-first-sale': {
    steps: [
      S('scalex', 'Marks new suppliers without a sale yet.'),
      S('scalex', 'Puts their best items first in every running reach play.'),
      S('business', 'Tells the supplier when their item goes out, so they share it too.'),
      MEASURE,
    ],
    material: { kind: 'checklist', where: 'Reach plays', title: 'First sale boost', body: 'For each new supplier:', items: ['Best photo picked', 'Featured in this week\'s posts', 'Share card sent to the supplier'] },
  },
  'paid-ads': {
    steps: [
      S('scalex', 'Picks products that already sell without ads.'),
      S('you', 'Set a daily budget and approve each ad.'),
      S('business', 'Runs the ad from its own ad account.'),
      S('scalex', 'Counts cost per completed sale, not per click, and stops what does not pay.'),
    ],
    material: { kind: 'ad', where: 'Facebook and Instagram ads', title: '{product}', body: '{price} in {city}. Pay safely: the seller is paid after you receive it.', cta: 'Shop now' },
  },
}

export const PLAYS: Play[] = BASE.map((p) => ({ ...p, ...GUIDES[p.key]! }))

export const playByKey = (key: string) => PLAYS.find((p) => p.key === key)

export interface PlayOption extends Play {
  allowed: boolean
  /** Why it can't be started, when it can't. */
  blocked: string | null
}

const MODE_ORDER = { ready: 0, assisted: 1, planned: 2 }
const COST_ORDER = { free: 0, ai: 1, per_sale: 2, per_click: 3 }

/** Pure: the plays that move this constraint, best first, with the ones that can't run yet marked. */
export function playsFor(c: Pick<Constraint, 'role' | 'stageKind'>, weeklyValue: number, running: string[]): PlayOption[] {
  return PLAYS.filter((p) => p.roles.includes(c.role) && p.moves.includes(c.stageKind))
    .map((p) => {
      const blocked =
        p.minWeeklyValue && weeklyValue < p.minWeeklyValue
          ? `Needs ${p.minWeeklyValue} value events a week first (now ${weeklyValue}).`
          : running.includes(p.key)
            ? 'Already running.'
            : null
      return { ...p, allowed: !blocked, blocked }
    })
    .sort((a, b) => Number(b.allowed) - Number(a.allowed) || MODE_ORDER[a.mode] - MODE_ORDER[b.mode] || COST_ORDER[a.cost] - COST_ORDER[b.cost])
}
