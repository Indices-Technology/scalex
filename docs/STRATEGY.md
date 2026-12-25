# ScaleX strategy, 2027

Written 2026-12-24. This is the document every ScaleX decision is checked against. `PLAN.md` is
the engineering detail underneath it; where the two disagree, this one wins.

---

## 1. Where we are, honestly

We started in 2025. A year and a lot of money later:

- **Zero real sales.** Every order MarketX has ever taken (20) was a team test. No real buyer has
  ever tried to pay.
- **Zero real reach.** Almost every click on a shared link came from Meta's link scanners and cloud
  servers, not people.
- **26 stores, 17 with something for sale, 2 with more than 30 products.** Most of them are ours or
  friends'.
- **A lot of product.** Marketplace, escrow, social feed, reels, stories, squares, an ads network,
  digital products, pay links, support desk, admin, Android and iOS apps, plus Eigen, Axioms,
  Posta, Dasah and ScaleX. Much of it is good engineering.

### Why it didn't sell

1. **We built for buyers who never came.** A new marketplace has no buyers of its own. Buyers follow
   sellers, and sellers only bring their buyers to a place that helps them sell more. We built the
   shop and waited for traffic.
2. **We built breadth instead of one thing that works.** One founder, part time, studying for a
   master's, spread across about ten products. Each feature was reasonable; together they made an
   app even its creator finds crowded.
3. **We measured activity, not sales.** Signups, shares and clicks looked like movement. None of
   them were orders.
4. **We never ran a sales motion.** No seller was personally signed up, followed up, and helped to
   their first sale. We expected the product to pull.
5. **Platforms slowed us.** Meta Shops is closed to Nigeria, Play Store needed a D-U-N-S number,
   and TikTok and Pinterest need app approval. Real, but not the main reason.

The lesson is not "commerce is saturated". It is that **a seller's real problem is distribution,
and we never solved it for a single seller.**

---

## 2. The problem ScaleX solves

> **Small sellers can't get their products in front of people who will pay, without an audience,
> without money, and without marketing skill.**

A seller on WhatsApp, Instagram or Facebook is held back by two limits:

1. **Their own hours.** They are the photographer, writer, poster, customer service, cashier and
   dispatcher. Sales can only grow as fast as their hours, and their hours ran out long ago.
2. **Their own contact list.** WhatsApp Status reaches the same few hundred people who already know
   them. Instagram and Facebook show posts to few people unless you pay, and paying takes money and
   know-how they don't have. Many want to run ads and don't know where to start: X or Facebook,
   how much, for whom, with what picture.

**Scaling, for this seller, means more sales without more of their hours, from people who don't
know them yet.** That is the test for every ScaleX feature: does it save the seller time, or put
their product in front of a stranger who buys? If neither, it isn't ScaleX.

### The seller's chain, and who owns each link

| Link | The seller's pain, in their words | Owner |
|---|---|---|
| 1. Be seen | "Same people view my status." "I don't know what to post." "Ads are expensive and confusing." | **ScaleX** |
| 2. Be believed | "Strangers won't pay first. Pay on delivery, they refuse at the door." | MarketX (escrow, reviews) |
| 3. Close | "Fifty ask how much, three buy." "I reply late and lose them." | MarketX (pay link), ScaleX later |
| 4. Deliver | "Every delivery is a negotiation." | MarketX (GIG, Posta) |
| 5. Come back | "I've sold to 200 people and can't sell to them again." | **ScaleX** |
| 6. Know what works | "I don't know which post brought the sale." | **ScaleX** |
| 7. Money to grow | "My money is tied up in stock." Escrow slows payouts. | MarketX, later (credit) |

MarketX solves the buyer's fear and the plumbing. ScaleX solves the seller's reach, time and
knowledge. Escrow makes a stranger willing to pay; ScaleX brings the stranger.

---

## 3. What ScaleX is, in one screen

ScaleX is the seller's **distribution team in their pocket**. For a MarketX seller it is one tab,
**Grow**, inside the MarketX app. Not a second app, not a second sign-in.

The tab has four things and nothing else:

1. **This week.** One sentence and one button. "People view your products but nobody buys. Your
   photos are dark: fix these 3." The engine that finds the one stuck point already exists; it has
   been talking to the wrong person.
2. **Make content.** Pick a product, get five angles as ready posts and short videos. Not generic
   AI images: stories and overlooked benefits. "Still awake at 2am? It might be your sheets." "How
   to match these shoes with three outfits." "Six hours at a wedding and your feet still fine."
   The seller's real photos stay the product shots; AI tells the story around them.
3. **Post everywhere.** Connect Facebook and Instagram once and posts go out by themselves.
   WhatsApp Status in one tap. Every post ends with a tracked buy link.
4. **Promote.** When a post is already selling, ScaleX says where to spend, how much, for whom and
   with which creative, and later runs it for them. Ads only amplify what has already sold.

Plus one number everywhere: **orders this brought you.** Not views, not likes.

Everything else built so far (funnels, plays, autonomy, the connector, store sign-in) stays as the
engine and the team's console. The seller never needs to see it.

### MarketX is the way in

MarketX is how a seller reaches ScaleX. It gives the products, the checkout, the escrow and the
tracked links that prove a sale came from a post. ScaleX stays a separate service with its own API
(so a Shopify store or Posta can use it later), but for a MarketX seller it lives inside the
MarketX app, served through MarketX's server, with the account they already have.

---

## 4. How a seller with no audience gets buyers

The Grow tab is only as good as the channels behind it. A seller with no followers and no money
can still reach buyers in six ways, ordered by how fast each brings a first sale. ScaleX's job is to
pick the next one for each seller, make the thing to post, and count the orders it brings.

| # | Channel | Who sees it | What we already have | What to add |
|---|---|---|---|---|
| 1 | **Their own circle, unlocked by trust** | Contacts, and contacts of contacts | Store link and card, Seller ID, tracked links, pay links with escrow, WhatsApp share | "Send to 3 people who'd like this" after each post |
| 2 | **Search, where strangers already look** | People typing "abaya gown Ibadan" into Google | Google Shopping feed (204 products live), sitemap, product pages, listing optimizer, Search Console | Check Merchant Center approvals; titles from real search phrases; Google Business Profile for stores with a shop |
| 3 | **Groups where buyers already gather** | WhatsApp, Facebook, estate, church and campus groups; MarketX Squares | Share row, Squares | Seller lists their groups once; ScaleX writes a post that suits each group and rotates products so no group gets spammed |
| 4 | **MarketX's own audience, shared by every seller** | MarketX's Facebook, Instagram, Pinterest and WhatsApp Channel followers | Posting on MarketX's own pages (`publishScalexActions`), Pinterest auto-pin (testers only) | A weekly "finds" post per category; a MarketX WhatsApp Channel |
| 5 | **Algorithms that show strangers interesting content** | Reels, TikTok, Shorts viewers who follow nobody in particular | Facebook and Instagram posting | The angle engine and short videos (§8, Phase 1); TikTok once approved |
| 6 | **Buyers who bring buyers** | Each buyer's own circle | Reviews, share cards | After delivery: a review prompt and a "look what I got" card with the seller's link; reorder reminders |

Paid ads come after these, under §6's gates.

### Why this order

1. **Channel 1 is the quickest first sale, and escrow is what unlocks it.** Most of a seller's
   contacts never bought because paying first to someone informal feels risky. "Pay through
   MarketX; your money is held until you receive it" turns contacts who were only watching into
   buyers, and their contacts after them. Nobody else gives a WhatsApp seller that line to use.
2. **Channels 2 and 4 are where a marketplace beats a lone seller.** One seller can't rank on Google
   or build a big page. MarketX can, for all of them at once, and every new follower or ranking
   helps every seller. That is the reason to sell through MarketX instead of only on WhatsApp.
3. **Channel 5 is the only way a seller with no followers reaches thousands of strangers**, and it
   only works with content people want to watch. That's why content matters, but it isn't the first
   step.
4. **Channel 6 is what makes it grow without us.** Each sale should start the next.

### What "This week" picks

- **No sales yet:** channel 1 (a trusted link to their own circle) and fixing listings for
  channel 2.
- **Some sales from their circle:** channels 3 and 4.
- **Steady sales:** content for channel 5, then a guided boost on the post that sold.
- **After every delivered order:** channel 6.

Every channel uses a tracked link, so we can tell which one brought each order. That is how ScaleX
learns which channel works for which kind of seller, and how a seller sees that it's working.

---

## 5. How MarketX gets its first sellers

The plan can't assume sellers. They come for one promise: **we bring you buyers, and we make the
content for you.** So:

1. **Pick one category and one or two cities to start**, so MarketX's shared audience means
   something: a page that posts abayas and bubu every week builds followers who buy abayas.
   Women's fashion is the natural start (Grandeur is already real). The second category is a
   decision for you.
2. **Lead with a free sample, not a pitch.** Find 50 sellers in that category on Instagram and
   WhatsApp. Send each one five ready posts made from their own product photos: "I made these for
   you, free. Want more, with a safe-pay link buyers trust?" Content is the hook, escrow is the
   reason to stay. All of it works remotely.
3. **Set each new seller up with them**, on a call or in chat: store, 5 products, pay links, groups
   listed, Facebook and Instagram connected. Then run channels 1 to 4 for them for two weeks.
4. **Sellers bring sellers.** Squares (associations and markets) bring a whole group at once. A
   seller who invites a seller gets a week of featured posts on MarketX's pages.
5. **Publish real results** ("Grandeur: 6 orders from strangers this month") as the story we tell
   the next sellers.

---

## 6. Ads: how ScaleX does it properly

Sellers asking "should I advertise on X or Facebook?" is a real, unsolved problem. ScaleX answers
it in three stages, each opened only by the one before working.

| Stage | What ScaleX does | Opens when |
|---|---|---|
| A. Organic first | Content and auto-posting, measured in orders | Now |
| B. Guided boosts | Picks the post that already sold, the platform, the city, the budget ("₦5,000 over 5 days in Lagos"), writes the ad; the seller pays on their own account in a few taps | Organic brings 10 real paid orders a week for 4 weeks (the gate agreed on 2026-11-16) |
| C. Done for you | ScaleX runs the campaign through Meta's (and later others') ads API, the seller tops up a ScaleX budget, reports in orders and cost per order | Guided boosts beat our cost-per-sale cap and Meta grants the ads permissions |

Rules for every stage:

- **Cost per order is the only measure.** Our cap is about $0.50 a sale (roughly the 2% fee on a
  ₦35k item) until a seller decides their own margin allows more.
- **Channels are chosen by test, not opinion.** Facebook and Instagram first: city targeting works
  and Nigerian buyers already shop there. **To verify before planning on them:** whether Nigerian
  advertisers can self-serve ads on TikTok and X today, and how Meta bills Nigerian cards.
- Stage C means handling sellers' money. It needs its own design for top-ups, refunds and
  unspent budget before it is built.

---

## 7. How we work this year

### Focus

ScaleX distribution, with MarketX as the way in, until sellers are getting real orders.

**Paused until the first gate is met**, unless they block a sale: new MarketX features, the
ads network (selling MarketX's own slots), squares, Axioms, new Eigen work beyond sign-in, Posta
and Dasah features. Paused, not deleted.

### Do things that don't scale, first

Before the app makes content automatically, **we make it by hand for real sellers**, with the same
cheap tools, and see what sells. Automate only what sold. This is the fastest route to a first
sale, and it tells us what to build. Everything here works remotely: calls, WhatsApp, shared
folders.

### Every feature answers three questions before it is built

1. Which link of the chain does it fix, for which seller?
2. What number moves if it works?
3. What is the smallest version a real seller can use this week?

### One review a week

Thirty minutes, every Friday, fixed even during exams. Real paid orders per seller, what we tried,
what we stop. A feature with no orders after a fair test is removed from the seller's screen.

---

## 8. The plan

The dates below are the business plan. What gets built, and in what order, is §12 (the seller
promise, built simplest first).

### Phase 0: Stop, listen, fix the floor (1 to 14 January)

1. **Deploy what's waiting** (ScaleX migrations, Eigen setup) and freeze new features.
2. **Prove a stranger can pay.** One real purchase end to end by someone outside the team: browse,
   pay, delivery, payout. Fix whatever breaks. Without this, nothing else counts.
3. **Talk to 10 to 15 sellers**, on MarketX and off it (WhatsApp and Instagram sellers). Ask about
   last week, not wishes: hours spent posting, people who asked versus bought, where a sale last
   fell through, what they'd pay to make go away. Write it up as the pain map, `SELLER_PAINS.md`.
4. **Choose the starting category and cities** (§5).
5. **Check the free channels are actually open:** Merchant Center approvals for the 204 products in
   the Google feed, MarketX's Facebook and Instagram posting, the tracked links.
6. **Build the outreach list:** 50 sellers in that category on Instagram and WhatsApp.
7. **Pick 5 to 10 pilot sellers** with stock (current stores and the first from the list), and
   record their baseline: orders a week, where they come from.

**Done when:** a stranger has paid, the pain map exists, the free channels work, the pilots are chosen.

### Phase 1: Run the channels by hand, measured in orders (15 January to 28 February)

For each pilot seller, every week, the channels in §4 in order, by hand:

1. **Circle:** a trusted pay link and store card to their contacts, with "send to 3 people".
2. **Search:** fix their listings so they show in Google Shopping and search.
3. **Groups:** posts written for the groups they listed, one product per group per week.
4. **MarketX's pages:** their best product in the weekly category post.
5. **After each delivery:** the review prompt and share card.

At the same time, build the content for channel 5 and use it as the outreach sample (§5):

1. **Angle engine** in ScaleX: product in, five angles with hooks and scripts out. A few cents per
   product.
2. **Cheap video from real photos:** motion, captions, voice and music with open-source tools
   (FFmpeg, background removal, an open voice model). Nearly free per video.
3. For each pilot seller, every week: five pieces of content from their products, posted on their
   pages, MarketX's pages and WhatsApp Status, each with a tracked link.
4. **Outreach:** send the free five-post sample to the 50 sellers on the list; set up those who reply.
5. **Test AI story scenes** (open video models on rented GPUs) on 3 products in parallel. Keep them
   only if a viewer can't tell, and never for the product shot itself.

**Gate 1:** the first real orders from strangers, and at least 10 across the pilots by the end of
February, each traced to the channel that brought it. If not, the pain map tells us which link to fix before going further.

### Phase 2: The Grow tab (March and April)

Only the parts that sold in Phase 1, in the MarketX app, phone first:

1. **This week:** the one problem and one fix, in a sentence, including which channel to use next (§4).
2. **Make content:** product to five angles to preview in three taps.
3. **Post everywhere:** their circle (pay link and card), their groups, Facebook and Instagram connected once, WhatsApp Status.
4. **Results:** orders per post.
5. **Hide the rest of MarketX's seller tools** that pilots didn't use.

**Gate 2:** pilot sellers make content themselves without our help, and 10 real paid orders a week
for 4 weeks in a row.

### Phase 3: Guided ads (May and June)

1. Boost suggestions on posts that already sold: platform, city, budget, the ad itself.
2. A small test budget from us for 3 sellers, to learn the real cost per order.
3. Open MarketX's seller signup publicly, with real sellers' results as the story: "made with
   ScaleX on MarketX".

**Gate 3:** boosted posts bring orders under the cost cap.

### Phase 4: Scale (July to December)

1. Done-for-you ads (stage C), once Gate 3 holds and the money design is approved.
2. Story video at scale, if the Phase 1 test passed.
3. TikTok and Pinterest posting as their approvals land.
4. ScaleX for a business outside MarketX, through the existing connector.
5. **Pricing**, from what sellers proved they'd pay for. Starting guess: content and posting free
   with a monthly cap, paid beyond it, and a fee on ad spend.

---

## 9. How we'll know it's working

| By | Real paid orders a week, from people outside the team |
|---|---|
| 31 January | First one |
| 28 February | 10 in total across the pilots |
| 30 April | 10 a week, 4 weeks running |
| 30 June | 50 a week |
| 31 December | 500 a week, from sellers we never personally onboarded |

Nothing else (signups, shares, followers, views) counts as progress on its own.

---

## 10. Risks

1. **Founder time.** Exams and a master's. The plan assumes one weekly review is protected and
   Phase 1's manual work can be shared with one helper.
2. **AI looks like AI.** Mitigated by keeping real product shots and leading with ideas, not
   effects. We stop any format sellers or buyers call fake.
3. **Platforms.** Meta permissions, TikTok and X ad availability, posting limits. We build on
   Facebook and Instagram first and treat the rest as upside.
4. **Sellers won't hand over their accounts.** WhatsApp Status sharing and MarketX's own pages work
   without it.
5. **Escrow slows sellers' cash.** Fast payout on carrier scan stays; credit comes later.

---

## 11. What already exists, and where it fits

| Built | Use in this plan |
|---|---|
| Funnel, one stuck point, plays, experiments | Powers "This week"; stays the team's console |
| Post writer with checks, approvals, tracked links | The start of Make content and Post everywhere |
| Listing optimizer (add product, new products, on by default) | Fixes the photos and words before posting |
| Facebook and Instagram posting, tracked links, attribution | Post everywhere and Results |
| Store workspaces, autonomy, connector, store sign-in | The engine and the path to businesses outside MarketX |
| News and occasion calendar, Search Console | Timely hooks and real search phrases for angles |

---

## 12. The seller promise, and how we build it (simplest first)

### What a seller hears

Apart from fixing their listings, ScaleX promises a seller eight things:

1. **Post once, reach every social you connect.**
2. **We find you customers.**
3. **Marketing materials and product videos, at almost no cost.**
4. **Auto-posting: a week of posts goes out without you.**
5. **Ads planned for you, on the socials you connect, only when something is selling.**
6. **Your business on Google Maps.**
7. **Your catalog on WhatsApp, and a ready Status every day.**
8. **More:** resellers who sell for you, a trust line on every post, buyers who bring buyers, and
   one screen showing which post brought each order.

ScaleX does all of it. The market (MarketX first) only supplies, through the connector
(`CONNECTORS.md`): the catalog and product links, checkout and escrow, order events, a way to
notify its own buyers, and payouts. Social accounts, content, posting, schedules and results live
in ScaleX. The posting code that works today inside MarketX's growth layer (Facebook, Instagram,
TikTok, Pinterest, tracked links) moves into ScaleX in Stage 1 rather than being rewritten.

### What is possible on each social

| Social | Possible? | What it takes |
|---|---|---|
| Facebook Page | Yes (works today) | Photos, multi-photo, video, clickable links |
| Instagram business account | Yes (works today) | Photos and Reels; 100 posts a day, JPEG only |
| Threads | Yes | Free API; not built |
| Telegram channel | Yes | Free bot API; not built |
| TikTok | Built, waiting | TikTok must audit the app; until then posts are private or drafts |
| Pinterest | Built, waiting | Standard access; testers only today |
| YouTube Shorts | Yes, with limits | About 6 uploads a day on the free quota; audit for public posts |
| X/Twitter | Yes, paid | The free tier is too small to use |
| LinkedIn page | Needs approval | Low value for most sellers; last |
| WhatsApp Status and Channels | No API | One-tap Status pack instead |
| WhatsApp catalog | Maybe | Through Meta's catalog feed (we already generate one); Nigeria is blocked from some Meta commerce features, so test on one seller first |

### The product video studio (open source, product stays exactly itself)

The one rule: **the product must look exactly like what the buyer receives.** Generative video
models redraw things. A dress whose pattern changes between frames is a lie and a refund. So the
studio is built in four levels, cheapest and safest first, and the higher levels only paint the
world *around* a product they are not allowed to touch.

| Level | What the seller gets | Open-source tools | Runs on | Product kept exact? |
|---|---|---|---|---|
| **V1. Motion from photos** | 15 to 30 second vertical videos from the seller's own photos: slow zoom and depth parallax, price and offer text, captions, music, the trust line, the buy link | rembg or BiRefNet (cut-out), Depth Anything V2 (depth for parallax), FFmpeg (assembly), Kokoro or Piper (voice-over) | CPU worker | Yes: the real pixels only move |
| **V2. Re-cut the seller's own videos** | The best moments of a long phone video, steadied, captioned, cut to 9:16 | PySceneDetect (best moments), FFmpeg (stabilise, cut), Whisper (captions) | CPU worker | Yes: it is their footage |
| **V3. Styled scenes** | The product placed in a bedroom, café, wedding hall or flat-lay, matched for light | A generated background around the fixed cut-out (FLUX.1 schnell or SDXL inpainting), IC-Light (relight), then the original product pixels pasted back on top | GPU, paid per run | Yes: the product layer is the original, and a check compares it with the photo |
| **V4. AI motion clips** | Short lifestyle clips: fabric moving, a shoe on a walking foot, steam off a pot | Wan 2.2 or LTX-Video (image to video) | GPU, paid per run | Not guaranteed, so every clip passes a frame-by-frame check (the product region compared with the original photo); clips that drift are thrown away, and a person approves before posting |

Rules for all four:

1. **The real photo stays the listing cover.** Studio output is for posts and is marked as styled.
2. **Every video ends the same way:** the product, the price, "Pay safely, money held until
   delivery", and a tracked buy link.
3. **The story comes first, then the visuals.** For each product the writer picks five angles (the
   problem it solves, how to style it, a demo, a close-up of quality, a customer's proof), and
   each angle becomes a post, a Status image and a video.
4. **Licences are checked before shipping.** Each tool above must be confirmed free for commercial
   use at the version we install (some open-weight models are not; FLUX.1 dev, for example, is
   non-commercial, so we use schnell).
5. **Cost is counted per seller.** V1 and V2 are close to free. V3 and V4 run on pay-per-second GPU
   (serverless, so nothing runs while idle) and get a free monthly cap per seller.

### Build order: four stages, simplest first

Each stage only starts when the one before it works for the pilot sellers. Applications that need
someone else's approval are sent in Stage 1, so they have time to come back.

#### Stage 1: No approvals, no new costs

| # | Build | Reuses |
|---|---|---|
| 1 | Move Facebook and Instagram posting, social connections and tracked links into ScaleX | MarketX growth layer code |
| 2 | **Marketing materials:** cut-out, price card, offer card, story slides, carousel, captions, the trust line on each | Post writer, card generator, Cloudinary |
| 3 | **Five angles per product**, each turned into a post, a Status image and a caption | Post writer with checks |
| 4 | **Video V1 and V2** on a CPU worker | FFmpeg in the worker |
| 5 | **Auto-posting:** a queue the seller approves once (or "just post"), best times from their own results, product rotation, occasion calendar | Actions claim and publish, occasion calendar |
| 6 | **Threads and Telegram** posting | Same queue |
| 7 | **WhatsApp Status pack:** 3 images and captions a day, saved or shared in one tap | Studio output |
| 8 | **Results screen:** orders per post, per social, per link | Tracked links, attribution |
| 9 | **Send applications:** TikTok audit, Pinterest Standard, YouTube audit, Google Business Profile API, Meta ads permissions | |

Done when: a pilot seller gets five pieces and a video for each product, and a week of posts
goes out on every social they connected without them touching anything.

#### Stage 2: Uses data we already have

| # | Build | Notes |
|---|---|---|
| 10 | **Customers for you:** people who viewed, saved or asked about similar products but didn't buy get a nudge from the market; chats that went quiet get a follow-up the seller sends in one tap; groups that suit the seller's products | The market sends the nudge to its own buyers. The seller sees counts, never strangers' numbers |
| 11 | **After delivery:** review prompt, "look what I got" card with the seller's link, reorder reminder, friend discount the seller chooses to fund | Needs the `order.delivered` event |
| 12 | **Price-drop and back-in-stock alerts** to people who saved an item | Market notifications |
| 13 | **Video V3, styled scenes** | First paid GPU use; free monthly cap |

#### Stage 3: Needs a platform's approval or a live test

| # | Build | Waiting on |
|---|---|---|
| 14 | TikTok public posting | TikTok audit |
| 15 | Pinterest for every seller | Standard access |
| 16 | YouTube Shorts | YouTube audit |
| 17 | **Google Maps:** ScaleX prepares the listing (name, category, hours, photos, address) and walks the seller through Google's own verification, then posts updates and replies to reviews | Business Profile API access; the owner must verify by video or postcard |
| 18 | **WhatsApp catalog** for one seller, then all | Test whether Meta allows it for Nigerian sellers |
| 19 | WhatsApp broadcast to the seller's own customers | Paid per message; template approval |

#### Stage 4: Moves money, or costs real money

| # | Build | Notes |
|---|---|---|
| 20 | **Video V4, AI motion clips** | GPU per run, frame check, human approval |
| 21 | **Resellers:** anyone shares a product with their own link and earns a cut when it sells | The market pays the cut from escrow; needs payout support in the connector |
| 22 | **Ads:** ScaleX picks the post that already sold, the audience, the budget, the days and times; starts with ₦2,000 to ₦5,000 tests and stops what doesn't work; seller pays with their own card | Meta ads permissions; §6's gates |
| 23 | X/Twitter and LinkedIn | Paid API, low value; last |

### What each stage needs from the market (connector)

| Stage | New from the market |
|---|---|
| 1 | Product photos and links (exists), order events with link attribution (exists) |
| 2 | `product.viewed` / `product.saved` counts, `order.delivered`, "notify these buyers" |
| 3 | Nothing new |
| 4 | Reseller payouts from escrow |
