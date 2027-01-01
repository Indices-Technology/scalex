# Stories: turning market data into something people come back for

**Written:** 2027-01-01. `DATA.md` is how numbers come in and stay honest. This is what we do with them.

## The rule

Never explain a number. Say what it does to somebody's money. "Food inflation is 17.9%" is a report;
"₦10,000 of food last year costs ₦11,790 now" is a story.

Every story has the same parts, in this order:

1. **Hook.** One surprising line, true as written.
2. **What it means.** Naira, a pot, a shop. One example, worked out from stored numbers.
3. **The honest line.** What the number does not say.
4. **A question** people can answer from their own market.
5. **Source, and a page** where they can put in their own figures.

One topic makes a series: each story answers the question the last one leaves behind. A story whose point no longer
holds (inflation went up, not down) is dropped or replaced by its opposite, by rule, not by hand.

## Who does what

| Role | Job | Today |
|---|---|---|
| Rules | Work out every number. Decide which stories still hold | Code (`analytics/server/utils/stories.ts`) |
| Writer | Words | Written by hand in the code. AI drafts come later, and may only use figures we hand it |
| Editor | Approves, rewrites or skips before anything is posted | The client's admin (MarketX: `/admin/pulse`, web and app) |
| Host | Answers comments, collects "in my market it is..." replies, passes good questions to the writer | Nobody yet. A person first, an agent later |

## What is built (step 1, 2027-01-01)

- NBS price index collected monthly: country since 2023, all 37 states.
- Six inflation stories, rewritten each month. `GET /api/v1/stories/:topic?country=ng`.
- A picture for each story, tall for feeds and WhatsApp, wide for link previews:
  `GET /api/v1/stories/:topic/cards/:story?country=ng&shape=post|link&site=...&accent=...`
  (`analytics/server/utils/storyCard.ts`). The client sends its own web address and colour. Bars start
  at zero; a story about a fall has none.
- `POST /api/v1/pulse/posts` offers one story a day, after the price post and before news.
- ScaleX sends the whole page: words, calculator, table, search title. A client only draws it, so a new topic needs no
  change there. MarketX: `/pulse/stories/:topic`.

## Next, one at a time, each with Joshua's go

| Step | What | Why it brings people |
|---|---|---|
| 2 | Share image per story (built 2027-01-01), and one for the reader's own result | WhatsApp and Facebook show a picture, not a grey link |
| 3 | A page per state (inflation in Lagos) | People search by state |
| 4 | Series two: fuel, transport and cooking gas (NBS) | Everyone pays them |
| 5 | Series three: single foods, beans to beef | The most searched prices. See "Open question" |
| 6 | "How much is it in your market?" Readers answer; shown only once enough people in one place agree | Our own local data, and a reason to return |
| 7 | Weekly 20 to 30 second video from the best story of the week | TikTok and Reels reach people who never search |
| 8 | Weekly WhatsApp or email summary people sign up for | Visits we do not depend on Google or Meta for |
| 9 | Market reporters in one city | The page nobody else has |

**Measure:** people who arrive at `/pulse` from outside MarketX each week, and how many come back within 30 days.
Not posts made. If a series brings nobody in eight weeks, stop it and change the topic.

## Open question: two NBS reports disagree

For May 2026 the NBS food price list has brown beans down 43.6% and white garri down 39.4% in a year, while its food
index is up 17.0% for the same month. Both cannot describe one shopping basket simply. Until we understand why (the index was
rebased to 2024 and has its own basket), never put figures from the two in one story. Ask NBS.
