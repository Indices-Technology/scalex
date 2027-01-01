# Market data

**Written:** 2026-12-26. How ScaleX collects numbers about a country's markets, checks them, explains them and
serves them. The base for the Market pulse, charts, infographics and the public data site. Not tied to any client.

## The pipeline

| Stage | Where | What it does |
|---|---|---|
| 1. Collect | `sources/server/utils/readings.ts`, `news.ts`, `partnerCsv.ts` | Turns each source into one shape: what, where, when, how much, per what |
| 2. Check | `evidence/server/utils/ingest.ts` | New, a correction, already held, or needs a person. Every source passes this same gate |
| 3. Store | `evidence/server/services/marketData.service.ts` | Saves it and records the run |
| 4. Explain | `analytics/server/utils/pulse.ts` | What moved and what it tends to mean, for the country and for each state |
| 5. Publish | `analytics/server/services/pulse.service.ts` | Keeps each finding at a permanent address |
| 5b. Word it | `analytics/server/utils/pulsePost.ts` | A finding as a social post, and which ones to post (3 a day, 2 news, a price story once a week unless it turns round). Preview: `npx tsx scripts/pulse-check.ts posts` |
| 6. Serve | `/api/v1/...` | To apps, charts and the site |

`GET /api/cron/market-data` (Bearer `CRON_SECRET`) runs all of it. Vercel calls it daily at 16:30 UTC. News should
be hourly, and Vercel Hobby runs daily jobs only, so a client with a scheduler calls `POST /api/v1/pulse/refresh`
(MarketX does, at :20). It does nothing within 30 minutes of the last one.

## Tables

- **DataSource**: who publishes, with licence and the credit line to print.
- **Place**: by path, `ng/plateau/jos-north/terminus`. Country, state, local government, market.
- **Series**: what we measure, `food.rice_local`. The catalogue.
- **Observation**: one number. Never edited: a correction is a new revision and the old one stays.
- **CollectionRun**: every attempt or partner file, with counts, problems and errors. Partner files are kept whole.
- **PulseItem**: a finding we published. `method` names the rule and version; `meaningBy` says rule, person or AI.
- **Headline**: title, link, source and date only.

## Rules that keep it honest

1. Only prices in the same unit, from the same source, in the same places are compared.
2. A change needs at least 5 markets or local governments reporting in both months.
3. A number more than 3 times (or under a third of) the last good one in 100 days is held for a person.
   Known gap: a market with no price in those 100 days has nothing to be checked against. In WFP sugar, July to
   September 2026, about 26 doubtful prices got in and about 12 likely good ones in October and November are held.
   So a middle price that doubles or halves in a month is never announced.
4. Every finding shows its source and where it was measured. Old findings leave the live pulse by themselves.
5. A price page's chart compares the same markets month to month (`sameMarketTrend`), never the plain middle price of
   whoever reported: in November 2026 that rose while rice fell 10.3%, because 17 markets became 11.
6. News carries only the paper's headline and link. Politics, crime and tragedy are left out by word (`NEVER`).
7. A person's or AI's words are never overwritten by a rule; a withdrawn finding stays withdrawn.

## Adding a partner (a state bureau of statistics)

1. Agree in writing: what they send, how often, that we may publish it commercially, and the credit line.
2. Add one entry to `DATA_SOURCES` in `dataCatalog.ts`, with `tenant` and `autoPublish: false`.
3. Give them a key: a `tenant:key` pair in `SCALEX_API_KEYS`.
4. They send a CSV:

```
series,state,lga,market,date,value,unit
food.rice_local,Plateau,Jos North,,2026-11,1850,KG
food.rice_local,Plateau,Jos North,Terminus Market,2026-11-15,1900,KG
```

`market` may be empty. Dates are `2026-11-15`, or `2026-11` for a monthly figure. `series` must be in
`GET /api/v1/series`.

```
curl --data-binary @november.csv -H "Authorization: Bearer <key>" -H "Content-Type: text/csv" \
  "https://<scalex>/api/v1/observations?source=<id>&check=1"
```

`check=1` only reports mistakes, line by line. Without it the numbers are saved and **held**. The team reads them at
`GET /api/ops/data?run=<id>` and releases or refuses them with `POST /api/ops/data/review`. When a partner has
proved reliable, set `autoPublish: true`; odd numbers are still held.

Not solved yet: local government and market names are taken as written, so "Jos North" and "Jos N." become two
places. Check names when reviewing; load the official list of 774 local governments before the second partner.

## API

| Call | Gives |
|---|---|
| `GET /api/v1/pulse?place=ng/borno` | The live pulse for a country or state |
| `GET /api/v1/pulse/:id` | One finding, for good. For its web page or infographic |
| `GET /api/v1/pulse/topics?country=ng` | Everything with a lasting page: slug, name, latest finding |
| `GET /api/v1/pulse/topics/:slug?country=ng` | One lasting page (`dollar`): latest finding, two-year trend, earlier findings |
| `POST /api/v1/pulse/posts` | What a posting account should post now. Send `{ country, posted }`; ScaleX keeps no record of who posted what |
| `GET /api/v1/stories?country=ng` | Topics with a story page today |
| `GET /api/v1/stories/:topic/cards/:story?country=ng` | One story as a PNG (`STORIES.md`) |
| `GET /api/v1/stories/:topic?country=ng` | A whole story page, words included (`STORIES.md`). The client only draws it |
| `GET /api/v1/series` | Everything we measure and how far back |
| `GET /api/v1/series/:id?place=&from=&to=` | A chart's data: middle, lowest, highest, number of markets, credit line |
| `GET /api/v1/places?parent=ng` | Places inside a place |
| `POST /api/v1/observations` | A partner's file |
| `GET /api/ops/data` | Team only: is each source alive or late, recent runs, what waits for review |

## Next, each with Joshua's go

Built 2026-12-29: MarketX's public pages `/pulse` and `/pulse/<slug>`, with sitemap and Dataset markup.

MarketX's posting account (`marketxpulse`) and its review page: built 2026-12-29.

1. Lasting pages per state, once more than two states have data.
3. Charts and share images drawn from `series/:id` and `points`.
4. A review page for held numbers.
5. AI-written meaning, checked, saved as `DRAFT` until approved.
