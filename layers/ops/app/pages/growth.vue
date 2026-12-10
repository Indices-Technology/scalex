<script setup lang="ts">
import type { Growth } from '../../server/utils/growth'
import type { PlayOption } from '../../../think/server/utils/plays'

useHead({ title: 'ScaleX growth', meta: [{ name: 'robots', content: 'noindex' }] })

type Payload = {
  businesses: { tenant: string; name: string }[]
  growth: Growth | null
  playbook: { plays: PlayOption[]; results: { playKey: string; playName: string; won: number; lost: number; inconclusive: number; lessons: string[] }[] }
}

const tenant = ref<string | undefined>()
const days = ref(28)
// Client-side only: the browser holds the Basic sign-in.
const { data, pending, error, refresh } = useFetch<{ data: Payload }>('/api/ops/growth', {
  server: false,
  query: { tenant, days },
})
const p = computed(() => data.value?.data)
const g = computed(() => p.value?.growth ?? null)
watch(g, (v) => {
  if (v && !tenant.value) tenant.value = v.business.tenant
})

const n = (v: number | null | undefined) => (v === null || v === undefined ? '-' : v.toLocaleString('en-GB'))
const pct = (v: number | null | undefined) => (v === null || v === undefined ? '-' : `${(Math.round(v * 1000) / 10).toLocaleString('en-GB')}%`)
const money = (minor: number) => (minor / 100).toLocaleString('en-GB', { maximumFractionDigits: 0 })
const date = (s: string | Date) => new Date(s).toLocaleDateString('en-GB', { day: 'numeric', month: 'short' })
const perDay = (reached: number, d: number) => (Math.round((reached / d) * 10) / 10).toLocaleString('en-GB')
const stageLabel = (actorType: string, stage: string) =>
  g.value?.business.model.actors.find((a) => a.type === actorType)?.stages.find((s) => s.name === stage)?.label ?? stage

const valueLabel = computed(() => {
  const m = g.value?.business.model
  return m?.actors.flatMap((a) => a.stages).find((s) => s.name === m.valueEvent)?.label ?? 'Value events'
})

const msg = ref('')
async function post(url: string, body: Record<string, unknown>) {
  msg.value = ''
  try {
    await $fetch(url, { method: 'POST', body: { tenant: g.value!.business.tenant, ...body } })
    await refresh()
    return true
  } catch (e: any) {
    msg.value = e?.data?.statusMessage ?? e?.statusMessage ?? 'Could not save'
    return false
  }
}

// Start a play: against the constraint by default, or any stage a person picks.
const keyOf = (t: { actorType: string; stage: string }) => `${t.actorType}:${t.stage}`
const picked = ref('')
watch(g, (v) => {
  const c = v?.diagnosis.constraint
  if (v && !v.targets.some((t) => keyOf(t) === picked.value)) picked.value = c && v.targets.some((t) => keyOf(t) === keyOf(c)) ? keyOf(c) : (v.targets[0] ? keyOf(v.targets[0]) : '')
}, { immediate: true })
const target = computed(() => g.value?.targets.find((t) => keyOf(t) === picked.value) ?? null)
const isConstraint = computed(() => !!g.value?.diagnosis.constraint && keyOf(g.value.diagnosis.constraint) === picked.value)

const starting = ref<string | null>(null)
const form = reactive({ days: 14, sources: '', hypothesis: '' })
async function start(play: PlayOption) {
  const t = target.value!
  const ok = await post('/api/ops/experiments', {
    playKey: play.key,
    actorType: t.actorType,
    stage: t.stage,
    days: form.days,
    sources: form.sources.split(/[\s,]+/).filter(Boolean),
    ...(form.hypothesis && { hypothesis: form.hypothesis }),
  })
  if (ok) {
    starting.value = null
    Object.assign(form, { days: 14, sources: '', hypothesis: '' })
  }
}

const stopping = ref<string | null>(null)
const stopForm = reactive({ verdict: 'INCONCLUSIVE', notes: '' })
async function stop(id: string) {
  if (await post(`/api/ops/experiments/${id}/stop`, { ...stopForm })) {
    stopping.value = null
    Object.assign(stopForm, { verdict: 'INCONCLUSIVE', notes: '' })
  }
}

// Drafts: ScaleX writes posts for a running experiment; each one waits for a person.
type Post = { caption: string; hashtags: string[]; imageUrl: string; city: string; productSlug: string; hook: { kind: string; ref: string; why: string }; confidence: string }
const postOf = (a: { body: unknown }) => a.body as Post
const drafts = computed(() => g.value?.actions.filter((a) => a.status === 'DRAFT') ?? [])
const sent = computed(() => g.value?.actions.filter((a) => a.status !== 'DRAFT') ?? [])
const playOf = (experimentId: string) => g.value?.experiments.find((e) => e.id === experimentId)?.playName ?? ''

const drafting = ref<string | null>(null)
const busy = ref(false)
const draftForm = reactive({ store: '', city: '', shipsFrom: '', delivery: '', count: 2 })
async function draft(experimentId: string) {
  busy.value = true
  const ok = await post('/api/ops/actions/draft', {
    experimentId,
    store: draftForm.store,
    city: draftForm.city,
    shipsFrom: draftForm.shipsFrom,
    count: draftForm.count,
    ...(draftForm.delivery && { delivery: draftForm.delivery }),
  })
  busy.value = false
  if (ok) drafting.value = null
}

const captions = reactive<Record<string, string>>({})
watch(drafts, (list) => list.forEach((a) => (captions[a.id] ??= postOf(a).caption)), { immediate: true })
const decide = (id: string, approve: boolean) => post(`/api/ops/actions/${id}/decide`, { approve, ...(approve && { caption: captions[id] }) })
const statusText: Record<string, string> = { APPROVED: 'Waiting to post', CLAIMED: 'Posting', DONE: 'Posted', FAILED: 'Failed', REJECTED: 'Rejected' }

const excludedText = ref('')
watch(g, (v) => (excludedText.value = v?.business.excluded.join('\n') ?? ''), { immediate: true })
const saveExcluded = () => post('/api/ops/excluded', { excluded: excludedText.value.split(/\s+/).filter(Boolean) })
</script>

<template>
  <main>
    <header>
      <div>
        <h1>Growth</h1>
        <p class="muted"><NuxtLink to="/dashboard">Search and AI dashboard</NuxtLink></p>
      </div>
      <div class="controls">
        <select v-if="p?.businesses.length" v-model="tenant" aria-label="Business">
          <option v-for="b in p.businesses" :key="b.tenant" :value="b.tenant">{{ b.name }}</option>
        </select>
        <select v-model.number="days" aria-label="Window">
          <option :value="7">7 days</option>
          <option :value="28">28 days</option>
          <option :value="90">90 days</option>
        </select>
        <button type="button" :disabled="pending" @click="refresh()">{{ pending ? 'Loading…' : 'Refresh' }}</button>
      </div>
    </header>

    <p v-if="error" class="err">Could not load: {{ error.message }}</p>
    <p v-else-if="!p" class="muted">Loading…</p>
    <p v-else-if="!g" class="notice">
      No business yet. A business connects by sending <code>POST /api/v1/business</code> with its model, then its events to
      <code>POST /api/v1/events</code>.
    </p>

    <template v-else>
      <p v-if="msg" class="err">{{ msg }}</p>

      <section class="tiles" :aria-label="`Last ${g.days} days`">
        <div class="tile">
          <span class="label">{{ valueLabel }}, {{ g.days }} days</span>
          <span class="value">{{ n(g.value.count) }}</span>
        </div>
        <div class="tile">
          <span class="label">Value, {{ g.days }} days</span>
          <span class="value">{{ money(g.value.sumMinor) }}</span>
        </div>
        <div class="tile">
          <span class="label">Last 7 days</span>
          <span class="value">{{ n(g.weeklyValue) }}</span>
        </div>
        <div class="tile">
          <span class="label">Events received</span>
          <span class="value">{{ n(g.feed.events) }}</span>
          <span class="muted">{{ g.feed.lastReceivedAt ? `Last ${date(g.feed.lastReceivedAt)}` : 'None yet' }}</span>
        </div>
      </section>

      <section class="card focus">
        <h2>Where it is stuck</h2>
        <p v-if="g.diagnosis.constraint" class="big">{{ g.diagnosis.constraint.sentence }}</p>
        <p v-else class="big">Every funnel is at or above its expected rate. Pick the next stage to push.</p>
        <ul class="muted plain">
          <li v-for="b in g.diagnosis.byActor" :key="b.actorType">
            <b>{{ g.business.model.actors.find((a) => a.type === b.actorType)?.label }}:</b>
            {{ b.constraint ? b.constraint.sentence : 'healthy' }}
          </li>
        </ul>
      </section>

      <section v-if="drafts.length" class="card">
        <h2>Posts to approve ({{ drafts.length }})</h2>
        <p class="muted">Nothing goes out until you approve it. Edit the caption if you like; it is checked again. {link} becomes the tracked product link.</p>
        <div class="posts">
          <article v-for="a in drafts" :key="a.id" class="post">
            <img :src="postOf(a).imageUrl" alt="" loading="lazy">
            <div class="post-body">
              <p class="muted">{{ playOf(a.experimentId) }} · for {{ postOf(a).city }} · confidence {{ postOf(a).confidence }}</p>
              <textarea v-model="captions[a.id]" rows="7" aria-label="Caption" />
              <p v-if="postOf(a).hashtags.length" class="muted">{{ postOf(a).hashtags.join(' ') }}</p>
              <p v-if="postOf(a).hook.kind !== 'none'" class="muted">Hook ({{ postOf(a).hook.kind }}): {{ postOf(a).hook.why }}</p>
              <p v-if="a.problems.length" class="err">Fix before approving: {{ a.problems.join('; ') }}</p>
              <div class="row start">
                <button type="button" @click="decide(a.id, true)">Approve</button>
                <button type="button" class="ghost" @click="decide(a.id, false)">Reject</button>
              </div>
            </div>
          </article>
        </div>
      </section>

      <section class="two">
        <div v-for="a in g.funnel.actors" :key="a.type" class="card">
          <h2>{{ a.label }}</h2>
          <div class="scroll">
            <table>
              <thead>
                <tr><th>Stage</th><th class="r">Ever</th><th class="r">New, {{ g.days }}d</th><th class="r">From previous</th><th class="r">Healthy</th></tr>
              </thead>
              <tbody>
                <tr v-for="(s, i) in a.stages" :key="s.name" :class="{ hot: g.diagnosis.constraint?.actorType === a.type && g.diagnosis.constraint?.stage === s.name }">
                  <td>{{ s.label }}</td>
                  <td class="r">{{ n(s.ever) }}</td>
                  <td class="r">{{ n(s.inWindow) }}</td>
                  <td class="r">{{ i ? pct(a.steps[i - 1]!.ever.rate) : '' }}</td>
                  <td class="r muted">{{ i ? pct(a.steps[i - 1]!.expect) : '' }}</td>
                </tr>
              </tbody>
            </table>
          </div>
        </div>
      </section>

      <section v-if="target" class="card">
        <div class="row">
          <h2>Plays</h2>
          <label class="inline">Push
            <select v-model="picked" aria-label="Stage to push">
              <option v-for="t in g.targets" :key="keyOf(t)" :value="keyOf(t)">
                {{ t.label }}{{ g.diagnosis.constraint && keyOf(g.diagnosis.constraint) === keyOf(t) ? ' (stuck here)' : '' }}
              </option>
            </select>
          </label>
        </div>
        <p v-if="!isConstraint && g.diagnosis.constraint" class="notice">This is not where it is stuck. Fine for a test, but the constraint moves the business most.</p>
        <p class="muted">Ready: ScaleX runs it. Assisted: ScaleX prepares it, a person does it. Planned: not built yet. Starting one is your approval.</p>
        <div class="plays">
          <article v-for="play in target.plays" :key="play.key" class="play">
            <div class="row">
              <b>{{ play.name }}</b>
              <span class="badge" :class="play.mode">{{ play.mode }}</span>
            </div>
            <p>{{ play.what }}</p>
            <p class="muted">Cost: {{ play.cost.replace('_', ' ') }} · {{ play.channels.join(', ') }}</p>
            <p v-if="play.blocked" class="muted">{{ play.blocked }}</p>
            <template v-else-if="starting === play.key">
              <label>Days <input v-model.number="form.days" type="number" min="7" max="90"></label>
              <label>Link or campaign codes (optional) <input v-model="form.sources" placeholder="g7Kp2Q, jos-dec"></label>
              <label>Hypothesis (optional) <input v-model="form.hypothesis" maxlength="500"></label>
              <div class="row">
                <button type="button" @click="start(play)">Start</button>
                <button type="button" class="ghost" @click="starting = null">Cancel</button>
              </div>
            </template>
            <button v-else type="button" @click="starting = play.key">Start experiment</button>
          </article>
        </div>
      </section>

      <section class="card">
        <h2>Experiments</h2>
        <p v-if="!g.experiments.length" class="muted">None yet. Start one from the plays above.</p>
        <div v-else class="scroll">
          <table class="wide">
            <thead>
              <tr>
                <th>Play</th><th>Stage</th><th>Dates</th><th class="r">Per day before</th><th class="r">Per day now</th>
                <th class="r">Step before</th><th class="r">Step now</th><th class="r">From its links</th><th>Status</th>
              </tr>
            </thead>
            <tbody>
              <template v-for="e in g.experiments" :key="e.id">
                <tr>
                  <td>{{ e.playName }}<div class="muted">{{ e.hypothesis }}</div></td>
                  <td>{{ stageLabel(e.actorType, e.stage) }}</td>
                  <td>{{ date(e.startedAt) }} to {{ date(e.endsAt) }}</td>
                  <td class="r">{{ perDay(e.baseline.reached, e.baseline.days) }}</td>
                  <td class="r">{{ perDay(e.result.reached, e.result.days) }}</td>
                  <td class="r">{{ pct(e.baseline.step?.rate) }}</td>
                  <td class="r">{{ pct(e.result.step?.rate) }}</td>
                  <td class="r">{{ e.attributed === null ? '-' : n(e.attributed) }}</td>
                  <td>
                    <template v-if="e.status === 'STOPPED'">{{ e.verdict?.toLowerCase() }}<div class="muted">{{ e.notes }}</div></template>
                    <div v-else class="stack">
                      <button v-if="e.canDraft" type="button" @click="drafting = drafting === e.id ? null : e.id">Draft posts</button>
                      <button type="button" :class="{ ghost: !e.due }" @click="stopping = e.id">{{ e.due ? 'Due: decide' : 'Stop' }}</button>
                    </div>
                  </td>
                </tr>
                <tr v-if="drafting === e.id">
                  <td colspan="9">
                    <div class="form">
                      <label>Store <input v-model="draftForm.store" placeholder="grandeur-store"></label>
                      <label>Buyers in <input v-model="draftForm.city" placeholder="Lagos"></label>
                      <label>Ships from <input v-model="draftForm.shipsFrom" placeholder="Ibadan"></label>
                      <label>How many <input v-model.number="draftForm.count" type="number" min="1" max="3"></label>
                      <label class="span">Delivery line (optional, only what is true)
                        <input v-model="draftForm.delivery" :placeholder="`Delivery to ${draftForm.city || 'the city'} is available; the fee shows at checkout.`" maxlength="300">
                      </label>
                    </div>
                    <div class="row start">
                      <button type="button" :disabled="busy || !draftForm.store || !draftForm.city || !draftForm.shipsFrom" @click="draft(e.id)">
                        {{ busy ? 'Writing, about 30 seconds…' : 'Write drafts' }}
                      </button>
                      <button type="button" class="ghost" @click="drafting = null">Cancel</button>
                    </div>
                  </td>
                </tr>
                <tr v-if="stopping === e.id">
                  <td colspan="9">
                    <div class="row">
                      <select v-model="stopForm.verdict" aria-label="Verdict">
                        <option value="WON">Won</option>
                        <option value="LOST">Lost</option>
                        <option value="INCONCLUSIVE">Inconclusive</option>
                      </select>
                      <input v-model="stopForm.notes" class="grow" placeholder="What did we learn, in one sentence?" maxlength="1000">
                      <button type="button" @click="stop(e.id)">Save</button>
                      <button type="button" class="ghost" @click="stopping = null">Cancel</button>
                    </div>
                  </td>
                </tr>
              </template>
            </tbody>
          </table>
        </div>
      </section>

      <section v-if="sent.length" class="card">
        <h2>Posts</h2>
        <p class="muted">Approved posts are picked up by {{ g.business.name }} within the hour and posted on its own pages.</p>
        <div class="scroll">
          <table>
            <thead><tr><th>Post</th><th>For</th><th>Status</th><th>Link codes</th><th>Date</th></tr></thead>
            <tbody>
              <tr v-for="a in sent" :key="a.id">
                <td>{{ postOf(a).caption.slice(0, 80) }}{{ postOf(a).caption.length > 80 ? '…' : '' }}</td>
                <td>{{ postOf(a).city }}</td>
                <td :class="{ err: a.status === 'FAILED' }">
                  {{ statusText[a.status] ?? a.status }}
                  <div v-if="a.status === 'FAILED'" class="muted">{{ (a.result as any)?.error }}</div>
                </td>
                <td>{{ ((a.result as any)?.sources ?? []).join(', ') || '-' }}</td>
                <td>{{ date(a.doneAt ?? a.decidedAt ?? a.createdAt) }}</td>
              </tr>
            </tbody>
          </table>
        </div>
      </section>

      <section class="two">
        <div class="card">
          <h2>Playbook</h2>
          <p class="muted">What each play has done, across every business.</p>
          <p v-if="!p.playbook.results.length" class="muted">No finished experiments yet.</p>
          <ul v-else class="plain">
            <li v-for="r in p.playbook.results" :key="r.playKey">
              <b>{{ r.playName }}</b>: {{ r.won }} won, {{ r.lost }} lost, {{ r.inconclusive }} unclear
              <div v-for="(l, i) in r.lessons" :key="i" class="muted">{{ l }}</div>
            </li>
          </ul>
        </div>
        <div class="card">
          <h2>Never counted</h2>
          <p class="muted">Team and test accounts, one id per line. Their events, and events they cause, are left out of every number.</p>
          <textarea v-model="excludedText" rows="8" aria-label="Excluded ids" />
          <div><button type="button" @click="saveExcluded">Save</button></div>
        </div>
      </section>
    </template>
  </main>
</template>

<style>
:root {
  color-scheme: light;
  --surface: #f6f6f4; --surface-1: #fcfcfb; --surface-raised: #ffffff;
  --text-primary: #0b0b0b; --text-secondary: #52514e;
  --border: #e4e3de; --border-strong: #c9c8c1;
  --accent: #2a78d6; --critical: #b42318; --hot: #fff4e5;
}
@media (prefers-color-scheme: dark) {
  :root:not([data-theme='light']) {
    color-scheme: dark;
    --surface: #111110; --surface-1: #1a1a19; --surface-raised: #242422;
    --text-primary: #f0efec; --text-secondary: #c3c2b7;
    --border: #2e2e2b; --border-strong: #4a4945;
    --accent: #3987e5; --critical: #f97066; --hot: #2e2416;
  }
}
:root[data-theme='dark'] {
  color-scheme: dark;
  --surface: #111110; --surface-1: #1a1a19; --surface-raised: #242422;
  --text-primary: #f0efec; --text-secondary: #c3c2b7;
  --border: #2e2e2b; --border-strong: #4a4945;
  --accent: #3987e5; --critical: #f97066; --hot: #2e2416;
}
body { margin: 0; background: var(--surface); color: var(--text-primary); font: 15px/1.5 system-ui, -apple-system, 'Segoe UI', sans-serif; }
</style>

<style scoped>
main { max-width: 1100px; margin: 0 auto; padding: 24px 16px 64px; }
header { display: flex; justify-content: space-between; align-items: flex-start; gap: 16px; margin-bottom: 20px; flex-wrap: wrap; }
.controls { display: flex; gap: 8px; flex-wrap: wrap; }
h1 { margin: 0; font-size: 24px; }
h2 { margin: 0 0 8px; font-size: 17px; }
.muted { color: var(--text-secondary); font-size: 13px; margin: 2px 0 0; }
.err { color: var(--critical); }
a { color: var(--text-primary); }
button, select, input, textarea { font: inherit; padding: 8px 12px; border-radius: 8px; border: 1px solid var(--border-strong); background: var(--surface-raised); color: var(--text-primary); }
button { cursor: pointer; }
button.ghost { background: transparent; }
button:disabled { opacity: 0.6; cursor: default; }
textarea { width: 100%; box-sizing: border-box; font-family: ui-monospace, monospace; font-size: 13px; }
label { display: grid; gap: 4px; font-size: 13px; color: var(--text-secondary); }
.tiles { display: grid; grid-template-columns: repeat(auto-fit, minmax(200px, 1fr)); gap: 12px; margin-bottom: 16px; }
.tile { display: flex; flex-direction: column; gap: 2px; background: var(--surface-1); border: 1px solid var(--border); border-radius: 12px; padding: 14px 16px; }
.label { font-size: 13px; color: var(--text-secondary); }
.value { font-size: 30px; font-weight: 650; font-variant-numeric: tabular-nums; }
.card { background: var(--surface-1); border: 1px solid var(--border); border-radius: 12px; padding: 18px; margin-bottom: 16px; display: grid; gap: 12px; min-width: 0; }
.focus { border-color: var(--border-strong); }
.big { font-size: 18px; margin: 0; }
.two { display: grid; grid-template-columns: repeat(auto-fit, minmax(320px, 1fr)); gap: 16px; margin-bottom: 16px; }
.two .card { margin-bottom: 0; align-content: start; }
.scroll { overflow-x: auto; }
table { width: 100%; border-collapse: collapse; font-size: 14px; font-variant-numeric: tabular-nums; }
table.wide { min-width: 820px; }
th { text-align: left; font-weight: 500; color: var(--text-secondary); font-size: 13px; padding: 6px 8px; border-bottom: 1px solid var(--border-strong); white-space: nowrap; }
td { padding: 7px 8px; border-bottom: 1px solid var(--border); vertical-align: top; }
tr.hot td { background: var(--hot); }
.r { text-align: right; }
.plain { list-style: none; padding: 0; margin: 0; display: grid; gap: 8px; }
.plays { display: grid; grid-template-columns: repeat(auto-fill, minmax(260px, 1fr)); gap: 12px; }
.play { border: 1px solid var(--border); border-radius: 10px; padding: 14px; display: grid; gap: 8px; align-content: start; background: var(--surface-raised); }
.play p { margin: 0; }
.row { display: flex; gap: 8px; align-items: center; flex-wrap: wrap; justify-content: space-between; }
.grow { flex: 1; min-width: 200px; }
.badge { font-size: 12px; padding: 2px 8px; border-radius: 999px; border: 1px solid var(--border-strong); color: var(--text-secondary); }
.badge.ready { border-color: var(--accent); color: var(--accent); }
.notice { background: var(--surface-1); border: 1px solid var(--border); border-radius: 8px; padding: 12px 14px; font-size: 14px; }
code { font-size: 13px; background: var(--surface-raised); padding: 1px 5px; border-radius: 4px; border: 1px solid var(--border); }
.row.start { justify-content: flex-start; }
label.inline { display: flex; align-items: center; gap: 8px; }
.stack { display: grid; gap: 6px; justify-items: start; }
.form { display: grid; grid-template-columns: repeat(auto-fit, minmax(180px, 1fr)); gap: 10px; margin-bottom: 10px; }
.form .span { grid-column: 1 / -1; }
.posts { display: grid; gap: 14px; }
.post { display: grid; grid-template-columns: 180px 1fr; gap: 14px; border: 1px solid var(--border); border-radius: 10px; padding: 12px; background: var(--surface-raised); }
.post img { width: 180px; aspect-ratio: 1; object-fit: cover; border-radius: 8px; background: var(--surface); }
.post-body { display: grid; gap: 8px; align-content: start; min-width: 0; }
.post-body p { margin: 0; }
.post-body textarea { font-family: inherit; font-size: 14px; }
@media (max-width: 600px) {
  .value { font-size: 26px; }
  .post { grid-template-columns: 1fr; }
  .post img { width: 100%; }
}
</style>
