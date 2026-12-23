# ScaleX: a growth engine for any business

**Written:** 2026-12-10 · The engine spec. The product plan (workspaces, market connector, Studio,
build order U0–U9) is `PLAN.md` (unified 2026-12-22); "MarketX only" below is a coupling U0 removes. `ARCHITECTURE.md`
(layers, guardrails, "no black hole") still holds.

## The idea

Every business grows the same way: people move through stages until they produce value, and some
bring more people. What differs is *who* (buyers and sellers, diners, riders, users) and *what
value is* (a paid order, a paid seat, a delivered shipment). ScaleX models that, finds where the
business is stuck, runs plays to unstick it, and learns which plays work across businesses.

MarketX is client zero: the hardest case, two-sided and cold. Client one should be a different
shape (Posta or Dasah) to prove "any business" without new code.

## 1. The business model (the business sends it)

`POST /api/v1/business` `{ name, model, excluded? }`

- **Actors**: `{ type, role: demand | supply | user | partner, label, stages[] }`
- **Stages**: `{ name, kind, label, expect? }`, in funnel order. A stage is reached by the first
  event of that name for that actor. `kind` is generic: `reach, visit, signup, activate, value,
  repeat, refer`. `expect` is the healthy conversion from the previous stage (defaults by kind).
- **valueEvent**: the stage that means the business got what it exists for.
- **excluded**: team and test accounts. Applied on read, so adding one corrects all history.

Code: `layers/core/server/utils/businessModel.ts`.

## 2. Events (the business sends them)

`POST /api/v1/events` `{ events: [{ id, actor: { type, ref }, name, at, value?, source?, causedBy?, props? }] }`

- `id` is the business's own: resending is harmless.
- `source` is the attribution code (share link, campaign) the actor came through.
- `causedBy` is another actor behind it (the buyer behind a seller's sale): an excluded causer
  makes the event not count, so team test orders never become seller "sales".

MarketX sends them from `server/tasks/syncScalexEvents.ts` (hourly, last 3 days, derived from its
own tables; `{ "full": true }` backfills everything).

## 3. The engine

| Step | What | Where |
|---|---|---|
| Funnel | Per actor: stage counts (ever, in window) and step rates (all history, and the window's cohort) | `outcomes/server/utils/funnel.ts` |
| Diagnose | Per actor, the worst step below its expected rate; with too few people to measure, "grow the top" (volume). The most severe across actors is **the constraint** | `think/server/utils/diagnosis.ts` |
| Plays | Library of reusable moves, each tagged by actor role and stage kind it moves, cost, mode (ready / assisted / planned), and gates (paid ads need 10 value events a week) | `think/server/utils/plays.ts` |
| Decide | Starting an experiment is the approval: checks the play fits the stage, the gate, no duplicate, snapshots a baseline (same length of time before) | `decide/server/services/experiment.service.ts` |
| Measure | Per experiment: stage reached per day before vs during, step rate before vs during, actors reached through its own codes | same |
| Learn | Stopping needs a verdict and a one-sentence lesson; the playbook aggregates them across all businesses | same, `playbook()` |

Rules unchanged: the AI proposes, code decides; nothing acts without a recorded decision; success
is the value event, never clicks.

## 4. What people see

Since G3: one app shell (`ops/app/components/sx/Shell.vue`, sidebar + business switcher) with
`/growth` tabs Overview (value tiles, value per day, where it is stuck, "needs you", funnel bars
per actor), Plays (stage picker, play cards, a drawer with the steps, who does each, a sample of
the material and how it is measured), Approvals (post preview beside the editable caption),
Experiments (before vs during bars), Playbook, Settings; and `/connect` (template → model editor
→ API key status and code → live check of which steps receive events). Chart colors follow the
dataviz reference palette (blue data, orange only for the constraint, always with a text label).

`/growth` (Basic auth, same password as `/dashboard`): value tiles, **where it is stuck** in one
sentence, the funnel per actor with the constraint row marked, the plays for it with a Start
button, running and finished experiments, the cross-business playbook, and the "never counted"
list. `GET /api/v1/growth` gives a business the same data for its own pages.

## 5. Build order

1. ✅ Model, event intake, funnel, diagnosis, play library, experiments, playbook, `/growth`, MarketX event feed.
2. Plays that run themselves.
   - ✅ Actions (`act/server/services/action.service.ts`): ScaleX drafts for a running experiment
     (social-posts, MarketX only: the writer speaks as MarketX), a person approves or edits on
     `/growth` (an edited caption is checked again; a failing draft can't be approved), the
     business claims approved ones (`POST /api/v1/actions/claim`), carries them out and reports
     its link codes (`POST /api/v1/actions/:id/result`), which join the experiment's sources.
     Stopping an experiment withdraws its unclaimed actions. MarketX: `publishScalexActions` task.
   - Share kit links per sharer with reward on completed sale; listing optimizer as a play.
3. ✅ (MarketX) Leading signals: bot-filtered link taps are `link_opened` events of a separate
   `visitor` actor (salted hash of IP and browser, never the raw values). Separate because a
   visitor can't be matched to the buyer they become. `/growth` also lets a person push any stage,
   not only the constraint.
4. Suggest the next play from the playbook (which play won for this role and stage kind elsewhere).
5. Client one: a second Indices product with different actors, onboarded through the API only.

## Not now

Per-industry benchmarks (one global `DEFAULT_EXPECT` table), statistical significance (volumes
are too small; verdicts are human), automatic play execution without approval, paid ads before the gate.
