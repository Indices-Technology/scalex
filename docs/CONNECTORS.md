# Market connector

How a market (MarketX today, any marketplace or platform later) connects its stores to ScaleX.
Everything here is plain HTTPS against `/api/v1`, so a market needs no ScaleX code. Plan context:
`PLAN.md` §3. Names used here: **market** = the platform with the API key; **store** = one business
on it, with its own ScaleX workspace under the market.

## Auth

`Authorization: Bearer <key>`. One key per market (`SCALEX_API_KEYS`). A call acts for the market
itself, or for one of its stores when it names the store's workspace in `business`. Naming a
business that isn't one of the market's stores is `403 NOT_YOUR_STORE`.

Replies are `{ success: true, data }` or `{ success: false, error: { code, message, field? } }`.

## Calls

| Call | What it does |
|---|---|
| `POST /business` | The market describes itself: `{ name, model, profile? }` |
| `PUT /stores/:ref` | Create or update a store's workspace: `{ name, model, profile? }`. `ref` is the market's own id for the store (`[a-z0-9-]`); the workspace id is `<market>-<ref>`, at most 40 chars. Autonomy and the excluded list are set in ScaleX, never here |
| `GET /stores` | The market's stores that have a workspace: `[{ tenant, name, ref }]`. A store without one is not connected; the market sends nothing for it |
| `POST /events` | Funnel events, `{ business?, events: [...] }`. Ids are the market's own and stable, so resending a window is free |
| `POST /webhooks` | Something happened on the market (below) |
| `POST /optimizations/:id/applied` | The market wrote a proposal: `{ business?, productRef?, values }`, what actually went live |

## Webhooks

One envelope for every type, named `noun.verb` (the Axioms event shape, `PLAN.md` §3a):

```json
{ "id": "product.created:451", "type": "product.created", "occurredAt": "2026-12-23T10:00:00Z",
  "business": "marketx-grandeur-store", "subject": { "type": "product", "ref": "451" }, "data": {} }
```

A type ScaleX doesn't act on yet answers `{ handled: false }`. Send it anyway.

### `product.created`

`data`: `{ sellerRef, product: { title, description, price, currency, imageUrls (https, 1-4), storeName? }, allowedCategories }`.

ScaleX reads the store's **listing** autonomy and answers what the market should do:

| `do` | Market does |
|---|---|
| `apply` | Write `values` (`title`, `description`, `specs`) if its own rules allow (MarketX: the seller turned on auto-optimize), keep the seller's original, then report `applied` |
| `check` | Change nothing; show `notes` to the seller (things only they can confirm) |
| `none` | Nothing. `why` says why: autonomy off or suggest, failed a check, already decided |

The model call happens inside the request (10-30 s): send from a background job, one product at a
time. A product that already has a proposal (here, or from the market's own add-product flow)
gets no second call, so resending is cheap; `check` comes only the first time, `apply` repeats
until the market reports `applied`.

## What ScaleX never does through a market

Post on a store's own accounts, change a price, or change a catalogue's structure. Those stay
suggestions for a person.
