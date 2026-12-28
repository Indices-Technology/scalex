# ScaleX implementation audit: what the five Grow screens need

Date: 2026-12-27. Read-only: no migrations, config or data were changed.

Purpose: get the five "Action first" mobile screens (Grow, Customers, Check and post, Where we post,
Proper names) working with the least new engineering. Design canvas:
https://claude.ai/artifact/QnCtNqiwVYQZUma8Ac7usC

**How to read the Verification column**
- **Code** means I read the code, nothing more. It says nothing about production.
- **Tested** means it was run (named where it applies).
- **Memory** means a fact recorded in an earlier session that I did not re-check today.

Nothing here proves a migration is applied, a key is set on a server, or Meta has approved anything.

## Summary

| Area | Status | One line |
|---|---|---|
| Dasah product facts (stock, price, sizes) | Working in code | `product_detail` returns live variant stock and price |
| Dasah delivery price | Defective for this use | Uses its own GIG call, not MarketX's quote, so prices would not match checkout |
| Dasah replying to a buyer for a seller | Missing | No skill, endpoint or chat hook exists; `Message.isAiResponse` is an unused column |
| MarketX seller inbox and "waiting" count | Working in code | Store inbox with unread per conversation, owner-checked |
| Product conversation count | Partial | Counts chats whose *current* product is this one; no time window |
| Messaging campaigns for old customers | Partial | Admin broadcast to ALL, SELLERS or BUYERS only; no "this store's buyers" audience; migration status unknown |
| Link attribution post → click → order | Partial | Code lands on the order and reaches ScaleX; nothing totals "orders from posts" |
| Link attribution → chat | Missing | A conversation does not record the link code it came from |
| Meta publishing (two paths) | Partial | Code for both; ScaleX path has no keys locally and its migration is unapplied |
| WhatsApp status pack | Missing | No 9:16 image set, no share-sheet package in the mobile app |
| Batch proper names | Partial | Per-product optimizer keeps stock codes; no "all code-only products" batch or batch apply |
| Mobile access to Grow data | Missing | MarketX proxies only store settings to ScaleX |
| Seller isolation for AI replies | Unverified | Nothing to verify yet; existing chat and inbox checks look correct |

## 1. Already built: don't rebuild

### 1.1 Dasah product facts
- **Exists:** `Dassah/apps/api/skills/product_detail/index.js`, which calls MarketX `GET /api/commerce/products/by-slug/:slug`.
- **Does:**
  - Returns price, discount, each variant's size, stock and `inStock`, and the available sizes.
  - Also returns the description, the seller's location and pay-on-delivery flag.
  - Loaded for the buyer and seller channels by `apps/api/src/services/skills.registry.ts`.
- **Missing:** nothing for reading facts. It looks up by slug, though, so it can read any store's product (see 3.7).
- **Verification:** code.

### 1.2 MarketX seller inbox and unread counts
- **Exists:**
  - `marketX/layers/seller/server/api/seller/[id]/messages.get.ts`
  - `chatService.getStoreConversations` in `layers/profile/server/services/chat.service.ts:141`
  - `GET /api/chat/unread-count`
  - the WebSocket at `layers/profile/server/api/chat/ws.ts`
- **Does:**
  - Lists a store's conversations, with unread counts relative to the store owner.
  - Rejects anyone but the owner (403).
  - "2 customers waiting" can be computed as conversations with unread buyer messages.
- **Missing:** an "oldest unanswered for N minutes" value for the nudge. It's small and can be computed from `lastMessageAt` plus the last sender.
- **Verification:** code. Tests exist in `layers/profile/server/api/chat/__tests__/` (chat-security, chat-messages) but were not run today.

### 1.3 MarketX delivery quote
- **Exists:** `marketX/layers/shipping/server/api/shipping/quote.post.ts` (multi-carrier, needs origin and destination state plus items).
- **Does:** ranked quotes across carriers. This is the price the buyer will see at checkout.
- **Verification:**
  - Code.
  - Memory: GIG live on production (2026-09-22).
  - Memory: Posta quotes sit behind `SHIPPING_VIA_POSTA`.

### 1.4 Order carries the link code to ScaleX
- **Exists:**
  - `marketX/server/middleware/share-src.ts`: `?src=` sets the cookie. It's committed in bd986cb and on remote `dev-test-2`; its deploy to production isn't verified.
  - `resolveShareCode` in `server/utils/share-src.ts`, used by:
    - `orders/index.post.ts`
    - `payments/initialize.post.ts`
    - `payments/pod-initialize.post.ts`
    - `payments/paypal/create.post.ts`
  - `layers/ai/server/utils/scalexEvents.ts:123-165`, which sends `checkout_started` and order events with `source = shareCode`.
- **Does:**
  - Every order keeps the code, including a ScaleX `/l/` code that MarketX's own AssetDistribution doesn't know. `paymentConfirmation.service.ts:117` simply skips those for its own credit.
  - The code reaches ScaleX as `Event.source`.
- **Verification:** code.

### 1.5 ScaleX tracked links
- **Exists:**
  - `scalex/layers/act/server/routes/l/[code].get.ts`
  - `Link` model
  - `layers/act/server/utils/links.ts` (bot filter, visitor ref)
- **Does:**
  - Records `link_opened` for non-bot visitors and redirects to the product with `?src=code`.
  - Each link row keeps `actionId` and `channel`.
- **Dependencies:** migration `20261226120000_channels` (unapplied, see 2.4).
- **Verification:** code. The 101 unit tests passed on 2026-12-26.

### 1.6 Listing optimizer that keeps stock codes
- **Exists:**
  - `scalex/layers/think/server/utils/listingProposal.ts` (prompt `listing-proposal@6`)
  - `layers/think/server/services/optimization.service.ts`
  - `/api/v1/optimizations` plus `applied` and `rejected`
  - MarketX side: `layers/ai/server/api/ai/listing-proposal*`
- **Does:**
  - Reads the photos and writes a title in the form "item, detail, detail, CODE".
  - The prompt keeps the code at the end, and `checkProposal` (`:144`) rejects a proposal that drops it.
  - Treats code prefixes as a hint only ("ADR may mean adire").
- **Verification:** code. Memory: Grandeur is opted in to auto-optimize.

### 1.7 Post drafts and approval
- **Exists:**
  - `layers/think/server/utils/postProposal.ts`
  - `actionService` (claim, report)
  - `/api/ops/actions/[id]/decide`
  - On MarketX, `layers/ai/server/services/scalexActions.service.ts`, run by `server/tasks/publishScalexActions.ts`
- **Does:**
  - ScaleX drafts the captions.
  - Approved posts go out either through MarketX to **MarketX's own** Page and Instagram, with MarketX tracked links, or, when the store has connected channels, through ScaleX `channelService.publish` to the **seller's own** accounts.
- **Verification:** code.

## 2. Partially built: finish the connection

### 2.1 Product conversation count
- **Exists:** `_count.conversations` in `marketX/layers/commerce/server/repositories/product.repository.ts` (commit cd2946b).
- **Does:** counts conversations whose `currentProductId` is this product.
- **Missing:**
  - **Wrong when the topic moves:** a chat that moves on to another product stops counting for the first one.
  - **No time window:** there's no count for "this week".
  - **No index** on `Conversation.currentProductId`, as its own ponytail note says.
- **Fix:** good enough as a diagnostic. For "asked for price this month", count first messages by `Message.productId` and `sentAt`.
- **Verification:** code.

### 2.2 Messaging campaigns (old customers)
- **Exists:**
  - Migration `marketX/prisma/migrations/20260902100000_message_campaigns`
  - `layers/admin/server/services/campaign.service.ts`
  - `layers/admin/server/api/admin/campaigns/*`
  - WhatsApp template guard `server/utils/whatsappTemplates.ts`
- **Does:**
  - Admin-only scheduled broadcasts across in-app, email and WhatsApp, with consent, an unsubscribe link and an audit trail.
  - The audience enum is `ALL | SELLERS | BUYERS`.
- **Missing:**
  - A seller-run campaign to **their own past buyers**: a new audience and a seller-facing endpoint.
  - The seller can only reach buyers who opted in to promotions.
- **Dependencies:**
  - **Migration:** applied or not is unknown from code. Memory, 2026-09-02, says unapplied.
  - **WhatsApp templates:** the 3 MARKETING templates hadn't been submitted to Meta, per memory.
- **Recommendation:** test by hand with Grandeur first, as agreed. Don't build this yet.
- **Verification:** code plus memory.

### 2.3 "Orders from your posts"
- **Exists:** `Event.source` on order events (1.4); `Link` rows with `tenant`, `actionId` and `channel` (1.5).
- **Missing:**
  - One query that joins paid-order events to the store's `Link` codes and returns the total, per post and per channel.
  - Today `layers/ops/server/utils/growth.ts` and `layers/outcomes/server/utils/funnel.ts` don't use `source` at all.
- **Caveat:** posts that go through MarketX's own Page use MarketX AssetDistribution codes, not ScaleX `Link` codes. To count both, the query must also accept the codes that MarketX reports back with `report`.
- **Verification:** code.

### 2.4 Meta publishing
- **Two paths exist:**
  - **MarketX, `layers/growth`:**
    - `socialConnection.service`, `autoPublish.service`
    - `utils/facebook.posting.ts`, `utils/instagram.posting.ts`
    - Uses the `OAUTH_FACEBOOK_CLIENT_ID` app, which is set in MarketX `.env`.
    - Memory: Facebook Page multi-photo posts were shipped there (2026-08-25).
  - **ScaleX, S1.1:**
    - `layers/act/server/utils/meta.ts`, `channel.service.ts`
    - `/api/ops/channels/facebook/*`
    - Uses Facebook Login for Business with `config_id`.
- **Missing or blocked:**
  - ScaleX `.env` has none of `SCALEX_META_APP_ID`, `SCALEX_META_APP_SECRET`, `SCALEX_META_CONFIG_ID` or `SCALEX_TOKEN_KEY`. Checked by name only today.
  - ScaleX migration `20261226120000_channels` is unapplied. Until it is applied, `/api/ops/growth` returns 500 after deploy.
  - Meta approval for `pages_manage_posts` and `instagram_content_publish` can't be seen from code.
  - Sellers already connected in MarketX aren't moved to ScaleX. That needs a data copy, which needs your OK.
- **Recommendation:** have ScaleX use **the same Meta app** MarketX already uses: add ScaleX's callback URL to it and create a Login for Business config. That avoids a second App Review. Then copy the existing connections across, once approved.
- **Verification:** code; environment variable names checked; nothing tested against Meta.

### 2.5 Batch proper names
- **Exists:** the per-product optimizer (1.6).
- **Missing:**
  - A sweep: "propose for every product whose title is only a code". The `STOCK_CODE` pattern is already there to find them.
  - Batch apply ("Use all 38").
- **Constraint:** ScaleX runs on Vercel with a 60-second limit per request, so 38 model calls must be spread across runs. Use the existing cron or a claim-per-call pattern, never one long request.
- **Verification:** code.

## 3. Not built: new work

### 3.1 Suggested replies to buyers (Dasah stage 1)
- **Exists:**
  - Dasah talks only to the signed-in user (a buyer or seller asking Dasah).
  - Nothing reads a buyer's message in MarketX chat and drafts a reply for the seller.
  - `Message.isAiResponse` exists but nothing in the code uses it.
- **Build:**
  1. A MarketX endpoint, for the store owner only, that takes one conversation and returns up to 3 suggested replies, each tagged with where its facts came from.
  2. Facts come from code, not from the model:
     - stock and price from the conversation's product (`currentProductId` or `Message.productId`);
     - delivery from MarketX `quote.post` (1.3), using the store's state and the buyer's state when the message names it.
  3. The model only phrases the reply. If a fact is missing, the suggestion is "Let me check and get back to you".
  4. Nothing is sent automatically. Stages 2 to 4 (approved automatic replies, automatic for defined questions, hand-over to the seller) come later.
- **Do not use** Dasah's `logistics` skill for prices (`Dassah/apps/api/skills/logistics/index.js`):
  - It calls a GIG `/rates` URL with a bearer key, while MarketX's GIG integration signs in with email and password.
  - At best it returns different numbers from checkout; most likely it returns nothing.
- **Where it lives:** a ScaleX capability called through the MarketX proxy, per the "AI lives in ScaleX" rule.

### 3.2 Chat → post attribution
- **Build:**
  - `conversations.post.ts` reads `resolveShareCode(event)` and stores it on the Conversation. That's a new nullable column and a migration.
  - Send a `chat_started` event with `source`.
- **Result:** the Customers screen can honestly say "from your Instagram post".

### 3.3 WhatsApp status pack
- **Build:**
  - A 9:16 version of each post image. Cloudinary, the same idea as `igImage` in `meta.ts`.
  - In the mobile app, a share sheet with the files. `share_plus` isn't in `pubspec.yaml`; it's a standard package, but a new one.
- **Note:** there is no API to post to WhatsApp status. She shares the pictures herself.

### 3.4 Mobile Grow endpoint
- **Today:** MarketX proxies only `GET` and `POST /api/ai/scalex/store` (settings). `/api/v1/growth` works on the API key's own business, not on a store.
- **Build:** one MarketX endpoint (`GET /api/ai/scalex/today`) for the store owner that returns:
  - the waiting customers count (1.2);
  - the posts ready, from ScaleX actions for the store;
  - the count of code-only names (2.5);
  - orders from posts (2.3);
  - the health of each channel (`Channel.brokenAt`).
- Plus `POST` to approve the posts.

### 3.5 Reply nudge
- A push notification when a buyer has waited 15 or more minutes. Push already exists (FCM, memory 2026-09-30); this only needs a trigger.

### 3.6 Hide Ads and Boost
- Nothing to build. Don't ship those screens until the pilot gate opens (STRATEGY.md §6).

### 3.7 Seller isolation (must be tested, not assumed)
- **Existing checks, looked at in code:**
  - The store inbox checks ownership.
  - `getConversation` allows only participants or the owner.
  - ScaleX store owners are limited to their own businesses (`dashboard-auth.ts`).
- **Risk:** Dasah's `product_detail` reads any product by slug. The suggested-reply endpoint must take the product from the conversation row and check that it belongs to `conversation.sellerId`, never from model output.
- **History:** a cross-user leak happened before (`user.userId` undefined in a Prisma filter, 2026-09-13, memory).
- **Before turning replies on, write one test:** store A's owner asks for suggestions on store B's conversation and gets a 403, and a product from another store is never quoted.

## 4. Plan, in dependency order

Each step is small. Steps that need your OK are marked.

1. **Unblock posting (needs your OK and setup):**
   1. Apply ScaleX migration `20261226120000_channels` over the direct URL.
   2. Set the 4 ScaleX Meta keys, reusing MarketX's Meta app.
   3. Register the callback URL.
   4. Deploy ScaleX, then MarketX.
   5. Then copy the existing seller connections (a data copy, needs your OK).
2. **Orders from posts (2.3):** one query, plus tests. This turns on the number Grow shows.
3. **Mobile Grow endpoint (3.4):** the to-do list data plus approving posts.
4. **Batch names (2.5):** the sweep plus batch apply, spread across cron runs.
5. **Suggested replies (3.1)** with the isolation test (3.7), then the reply nudge (3.5).
6. **Chat attribution (3.2):** one column, needs a migration and your OK.
7. **WhatsApp status pack (3.3):** server images plus `share_plus` in the app.
8. **Old customers (2.2):** a manual test with Grandeur first; decide after.
9. **Mobile screens:** built last, on the endpoints above.

Not in this plan: Ads, Boost, Telegram, Threads, video.
