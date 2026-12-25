# ScaleX plan (unified)

> Direction is set by `STRATEGY.md` (2026-12-24). This file is the engineering detail; where they disagree, STRATEGY.md wins.

**Written:** 2026-12-22 · Replaces the 2026-10-29 phase plan (its outcomes are in "Where we stand")
and `../marketX/docs/SCALEX.md` (its move list is §6 here). `DESIGN.md` is the engine spec,
`ARCHITECTURE.md` the layers and guardrails. If this file and `CLAUDE.md` disagree, `CLAUDE.md`'s
Current step wins.

## 1. What ScaleX is

**A growth service any business connects to.** It learns how the business grows, finds where it is
stuck, and does the work to unstick it: better listings, content, posts, links, campaigns,
measured against a baseline, with the lessons kept in a playbook every business benefits from.

- **The customer is a business.** A store on MarketX is a business. MarketX itself (the
  marketplace) is also a business. A shop on Shopify, a restaurant, a delivery company: same.
- **A market is a market.** MarketX is the first market ScaleX connects to, not what ScaleX is
  for. ScaleX helps your store on MarketX grow; the two talk only through APIs.
- **MarketX is the test bed.** Features are built as sophisticated as they need to be for any
  business and tested on MarketX as they progress. A feature is never shrunk or vetoed because
  MarketX's data is thin today.
- **For MarketX, ScaleX is a reason to sell there.** "List on MarketX and you get a growth team:
  your listings written for you, your plain photos turned into scenes, your posts made and
  measured." That is ScaleX's value showing up inside a market.

## 2. How a business uses it

```
CONNECT ─▶ KNOW ─▶ DIAGNOSE ─▶ PLAY ─▶ ACT ─▶ MEASURE ─▶ LEARN
 (market     (model,   (funnel,     (library,  (drafts,   (baseline,   (playbook,
  or API)    events,   constraint)  experiment) approve or  value event) across
             catalog)                           auto)                    businesses)
```

1. **Connect.** Either through a market connector ("Grow with ScaleX" inside MarketX) or directly
   with the API (`/connect`). Connecting creates the business's **workspace**.
2. **Know.** The business model (actors, stages, value event), events as they happen, the catalog,
   and a **business profile**: name, what it sells, audience, country, currency, voice, things to
   always or never say. Every writer reads the profile; no client's voice lives in code.
3. **Diagnose → Play → Measure → Learn.** As built (`DESIGN.md` §3).
4. **Act, at the autonomy the business chose.** Per kind of action: `off`, `suggest` (a person
   approves), `auto` (ScaleX does it and reports). Default `suggest`. Grandeur is `auto` for
   listings. Anything that changes a catalogue's structure (merging products) is always `suggest`.

## 3. Connecting a market (MarketX first)

The Shopify-app model: a store installs ScaleX, ScaleX hears what happens and acts with the
store's permission.

| Direction | What | Notes |
|---|---|---|
| Store connects | Seller taps "Grow with ScaleX" in MarketX → approves → a **grant** scoped to that one store, revocable by the seller | Until Eigen sign-in (§5), MarketX's server vouches for the seller, server to server |
| Market → ScaleX | **Signed webhooks**, sent when it happens: `product.created`, `product.updated`, `product.deleted`, `order.paid`, `order.completed`, `order.refunded`, `link.opened`, `store.updated` | HMAC signature, retries with backoff, ScaleX dedupes by event id. Replaces the hourly pull |
| ScaleX → market | ScaleX calls the **market's API** within the grant: read the store's catalog, update a listing, add styled photos, publish | ScaleX never touches a market's database |
| Catalog | Webhooks keep it current; a standard product feed (Google/Meta format, MarketX serves both) fills it the first time | Shopify and WooCommerce produce the same feed |
| Marketplace view | MarketX's own workspace is the **parent** of its store workspaces: it sees the whole market, each store sees only itself | This replaces the "scope on events" idea from 2026-12-10 |

Client-specific code is allowed only in `sources/adapters/<market>/` and `act/adapters/<market>/`,
and a test fails if a client name appears anywhere else (`ARCHITECTURE.md` §1a).

## 3a. Built to plug into Axioms

Axioms (`../axioms/docs/definition.md`) is four things: capabilities, invocation, events, identity
and delegation. ScaleX is built so joining it is registration, not a rewrite:

1. **ScaleX is a provider.** Every public ScaleX action is shaped as a capability: a versioned
   name with a zod contract, e.g. `scalex.optimize_listing@1`, `scalex.make_scenes@1`,
   `scalex.draft_posts@1`, `scalex.get_growth@1`, `scalex.start_play@1`. One endpoint, one
   capability. Then Dasah can say "make scenes for my abaya" and reach ScaleX through Axioms.
2. **ScaleX is a client.** What ScaleX asks a market to do (update a listing, add photos, publish)
   is named as that market's capability (`marketx.update_listing@1`). Calling MarketX directly
   today and through Axioms later is a transport swap.
3. **Events use Axioms names.** Connector webhooks are `noun.verb` (`product.created`,
   `order.paid`) with one envelope (`id`, `type`, `occurredAt`, `subject`, `data`), so they can
   move onto the Axioms event fabric unchanged.
4. **Identity is Eigen**, Axioms' identity part. Every ScaleX action records who asked and on
   whose behalf (user → Dasah → ScaleX), which is Axioms' delegation and audit rule.

## 4. Capabilities (what plays use)

| Capability | State | Next |
|---|---|---|
| **Listing optimizer**: titles, descriptions, specs, questions for the seller, from visible facts and measured buyer words | Live (MarketX web + mobile add-product; 105 Grandeur listings delivered) | Runs on `product.created` per store at its autonomy level |
| **Post writer**: captions from the business profile, real prices only, checked before approval | Built, MarketX voice hardcoded | Reads the business profile |
| **Studio**: one plain product photo becomes styled scenes (living room, café, studio flat-lay), then short vertical videos and 3-slide story packs; the product must stay exactly itself, checked before anything is shown | New | Model test first (§7) |
| **Links and attribution**: short links, QR cards, bot filtering, taps to orders | In MarketX | Moves (§6) |
| **Channels and publishing**: the business connects Facebook, Instagram, TikTok, Pinterest, Google Business, Search Console inside ScaleX; ScaleX publishes | In MarketX (publishes ScaleX's approved posts today) | Moves (§6) |
| **Campaigns**: scheduled messages to a business's own customers | In MarketX admin | Moves later; the market delivers (it owns contacts and opt-outs) |
| **Search and shopping data**: Search Console, Merchant Center per business | Built for marketx.africa only | Per-business setting |

The trust rule for Studio: the real photo stays the listing's cover; styled scenes are labelled and
used for ads and posts, so a buyer never receives something different from what they saw.

## 5. People and sign-in

- **Now:** the team uses `/growth` with the shared dashboard password; stores reach ScaleX only
  through MarketX.
- **With Eigen (Indices Account):** people sign in to ScaleX directly and belong to one or more
  workspaces (owner, member). Eigen ids are MarketX `Profile.id`s, so a MarketX store owner's
  workspaces are found from the token, no extra call. The dashboard password goes away; team access
  is an admin list of Eigen ids.
- ScaleX is a good first live client for Eigen: the team can sign in with passwords before MarketX
  needs WhatsApp OTP and Google.
- What a store sees: its funnel, plays that fit a store, drafts to approve on the phone, results
  per play. A store has few events, so lead with actions and direct results ("your post Tuesday
  brought 14 visitors and 1 order"), not rates; rates come from pooling similar stores.

## 5a. Mobile apps

- **A market's app talks only to its market.** The MarketX app calls MarketX's API, and MarketX
  calls ScaleX server to server. That is already how the listing optimizer works on mobile. One
  sign-in, one release cycle, and if ScaleX is slow or down the app falls back to its normal
  screens.
- **The app renders, ScaleX decides.** Responses carry ready-to-show content (proposals, drafts,
  scenes, results), so ScaleX improves without an app release.
- **Same endpoints for web and mobile** (MarketX API-first rule): every ScaleX feature MarketX
  exposes is one MarketX endpoint both clients use.
- **What the MarketX app gets (seller mode):** Studio on the product editor next to the optimizer
  (scenes are made in the background, push when ready); a Grow screen with drafts to approve by
  swipe, results per post and the store's funnel; push through MarketX's existing FCM ("3 posts
  ready to approve").
- **Connecting social accounts** opens in the system browser, as the in-app Facebook connect does
  today; after U6 the flow is hosted by ScaleX.
- **iOS payments:** if Studio becomes paid, sell it on the web or fold it into MarketX's fee.
  Selling it inside the iOS app falls under Apple's in-app purchase rules (MarketX already gates
  digital purchases on iOS).
- **ScaleX's own app for non-market businesses** is responsive web first. A native app waits for
  demand; with Eigen it would sign in through the system browser with PKCE (Eigen ADR-0005).

## 6. Moving MarketX's growth code into ScaleX

From MarketX `layers/growth` (107 files). Strangler: MarketX keeps working at every step.

| Moves to ScaleX | Stays in MarketX |
|---|---|
| Short links, `/r/[code]`, attribution events, bot filter, share stats | Product feeds (they become the catalog input) |
| Social connections and OAuth (FB, IG, TikTok, Pinterest, Google Business) and their tokens | Meta Pixel on marketx.africa |
| Publishing: FB photos/video, IG, TikTok, Pinterest, auto-publish, captions, hashtags, social results | Facebook/Instagram import into listings (seller onboarding) |
| Growth assets: share cards, QR, embed | Partner leads |
| Messaging campaigns (ScaleX decides who/what/when; MarketX delivers) | The Promote buttons and panels, as a thin client of ScaleX's API |

Rules for the move:
1. Links already printed or posted (`marketx.africa/r/...`) must work forever: MarketX keeps the
   route and hands off to ScaleX.
2. Orders keep their share code; MarketX reports `order.paid` with it.
3. Moving stored tokens is a database write: shown to Joshua before it runs.

## 7. Build order

Each step ships on its own; stop, verify, report, wait for Joshua.

| Step | What |
|---|---|
| U0 | **Uncouple.** Move MarketX-specific code into `adapters/marketx/` (catalog reader, Search Console property, drafting gate), the post writer's voice into the business profile, add the client-name test. MarketX keeps working through the generic path |
| U1 | **Workspaces.** Business profile, autonomy per action kind, parent/child (market → stores), Grandeur as the first store workspace |
| U2 | **Market connector.** Contract in `docs/CONNECTORS.md` (API first), MarketX signed webhooks out, store grant, ScaleX acting through MarketX's API. First full path: Grandeur adds a product → `product.created` → listing optimized automatically |
| U3 | **Studio, quality test.** 5 Grandeur photos × 3 scenes on two models already paid for (Cloudinary background replace keeps the product's pixels; OpenAI image edit redraws). Needs Joshua's OK (spends credits, sends public photos to OpenAI) |
| U4 | **Studio, product.** Scenes on `product.created` (at the store's autonomy), then FFmpeg vertical video and story packs, then image-to-video only if videos get shared |
| U5 | **Links and attribution move** (§6) |
| U6 | **Channels and publishing move.** FB and IG first |
| U7 | **Eigen sign-in** and the store-facing app; MarketX "Grow" entry. U7a store sign-in built 2026-12-23 (see CLAUDE.md) |
| U8 | **Autonomy and learning.** Daily drafting for running experiments, suggested verdicts, next play from the playbook, pooled results across similar stores |
| U9 | **Client two outside MarketX** (a Shopify store, Posta or Dasah), connected through the API only |

## 7a. Market pulse and market data

What moved in the market and what it tends to mean for people who buy and sell, for any business in a country
(Joshua, 2026-12-25: ScaleX owns this; markets only show it). It is also the base for charts, infographics and a
public data site that search engines can index, with state bureaus of statistics as partners (Joshua, 2026-12-26).
Everything about it is in **`DATA.md`**.

## 8. Decisions open

1. **Social app ownership.** Recommended: MarketX's approved Meta/TikTok/Pinterest apps serve
   MarketX workspaces now (add ScaleX redirect URLs); register Indices apps and start their reviews
   in parallel, since reviews take weeks.
2. **Ads network.** It sells MarketX's own page slots, so default: stays in MarketX. The older plan
   moved it; confirm.
3. **Studio pricing.** Free scenes as the hook with a monthly cap (phone OTP before more), paid
   tier later. Decide after U3 shows quality and cost per scene.

## 9. Where we stand (2026-12-22)

- **Engine (G1–G3) built and live** at scalex.marketx.africa: model, events, funnel, diagnosis,
  plays with steps and sample material, experiments, actions with approval, playbook, `/growth`,
  `/connect`. MarketX connected 2026-12-10 (1,514 events backfilled, 19 team/test ids excluded).
  Live MarketX funnel: 54 buyers signed up → 1 started a checkout → 0 paid.
- **Listing optimizer live** in MarketX web and mobile; 105 Grandeur listings rewritten; HadronPower
  split test prepared.
- **Phase 0 of the old plan done:** purchase path works, shop window audited and fixed, category +
  city pages live, indexing went from 27 to 170 of 279 URLs.
- **Unit economics:** MarketX keeps 2%; cost per sale cap $0.50, which rules out paid search as the
  main reach until volume grows.
- **Open for Joshua:** commit the G3 and MarketX publishing files; scheduler entries for
  `syncScalexEvents` (`5 * * * *`) and `publishScalexActions` (`20 * * * *`); rotate
  `TASKS_SHARED_SECRET`; confirm the applied migration has the Action table.

## 10. Every feature discussed (catalog)

State: **Live** (in production), **Built** (code exists, not live or not wired), **Planned** (in
the build order), **Later** (agreed direction, no step yet), **Parked** (built or designed, on hold).

### Growth engine
| Feature | State |
|---|---|
| Business model (actors, stages, value event) and event intake API | Live |
| Funnel per actor, constraint diagnosis, "where it is stuck" in one sentence | Live |
| Play library (15 plays, each with steps, who does what, sample material, how it is measured) | Live |
| Experiments with a baseline, before vs during, verdict and lesson | Live |
| Cross-business playbook | Live |
| Excluded team and test accounts, applied on read | Live |
| Visitor actor from bot-filtered link taps (salted hash) | Live |
| `/growth` app (overview, plays, approvals, experiments, playbook, settings) and `/connect` | Live |
| Search Console dashboard (clicks, searches, listing changes before/after, AI spend) | Live (marketx.africa only) |
| Next play suggested from the playbook | Planned (U8) |
| Daily automatic drafting, suggested verdicts | Planned (U8) |
| Pooled results across similar stores | Planned (U8) |

### Content and AI
| Feature | State |
|---|---|
| Listing optimizer: buyer-word titles, descriptions, specs, tap-to-answer questions, measured demand terms | Live (MarketX web + mobile) |
| Optimizer on `product.created`, at the store's autonomy level | Built (U2b), not live |
| Merge near-identical products into variants (always a suggestion) | Built (in proposals) |
| Post writer with checks (real price only, no false promises) | Built |
| News and occasions hooks for posts | Built |
| Studio: plain photo to styled scenes, product kept exactly itself, quality check | Planned (U3 test, U4) |
| Studio: vertical video from scenes, 3-slide story packs | Planned (U4) |
| Studio: re-cut sellers' own videos to the best moments, captions | Planned (U4) |
| Studio: how-to clips, style inspiration, AI motion clips (image to video) | Later |
| Seasonal autopilot (scenes regenerated before holidays) | Later |
| Shop-the-look bundles (2 to 3 products in one video) | Later |
| Localization (Yoruba, Hausa, Igbo, French...) | Later |
| Ad-fatigue loop (fresh hooks when a post stops working) | Later |
| AI cost per call, per tenant, daily cap | Live |

### Reach and channels
| Feature | State |
|---|---|
| Approval queue: drafts, edit, approve, publish, link codes back | Live (MarketX publishes) |
| Channel connections in ScaleX: Facebook, Instagram, TikTok, Pinterest, Google Business, Search Console, Merchant Center | Planned (U6) |
| ScaleX publishes itself, posting calendar | Planned (U6) |
| Short links, QR share cards, attribution, bot filter | Live in MarketX, moves (U5) |
| Share kit: links per sharer, reward on a completed sale | Later |
| Messaging campaigns (ScaleX decides, the market delivers) | Live in MarketX, moves later |
| Matched paid search (only matched terms, capped) | Parked (cost per sale cap $0.50) |
| Ads network on MarketX pages | In MarketX (decision open) |

### Demand intelligence (Thinker)
| Feature | State |
|---|---|
| Keyword Planner demand in prompts | Live |
| Category + city landing pages, index audit (MarketX side) | Live |
| Demand store: Keyword Planner API, Trends, X search, with provenance and dedupe | Later (old Phase 2) |
| Match engine: demand signal to product, evidence strength, reach path | Later (`ENGINE.md`) |
| Weekly report: top unmet demand by state | Later |
| Request line and buyer alerts | Later |
| Demand-led seller acquisition (leads loop, invite codes) | Parked (built) |
| "Confirm your listing" prompts to sellers | Later |

### Platform
| Feature | State |
|---|---|
| Workspaces, business profile, autonomy off/suggest/auto | Planned (U1) |
| Market connector: store workspaces, events, `product.created` webhook (`docs/CONNECTORS.md`) | Built (U2a, U2b), not live. Seller Connect button with U7 |
| Uncoupling (client names only in adapters) | Planned (U0) |
| Eigen sign-in, teams, store-facing app | Planned (U7) |
| MarketX app: Studio button, Grow screen, swipe approvals, push | With U4 and U7 |
| Axioms: ScaleX capabilities, market capabilities, shared event names, delegation | Built into the design (§3a); registration when Axioms is ready |
| Client two outside MarketX | Planned (U9) |
| Billing: Studio free tier with a cap, paid tier, per-tenant cost | Later (decision §8.3) |
