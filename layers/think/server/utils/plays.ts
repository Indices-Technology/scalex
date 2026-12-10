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
}

export const PLAYS: Play[] = [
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
