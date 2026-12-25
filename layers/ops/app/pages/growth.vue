<script setup lang="ts">
import type { Growth } from '../../server/utils/growth'
import type { Play, PlayOption } from '../../../think/server/utils/plays'

useHead({ title: 'ScaleX', meta: [{ name: 'robots', content: 'noindex' }] })

type Payload = {
  businesses: { tenant: string; name: string; parent: string | null }[]
  growth: Growth | null
  team: boolean
  playbook: { plays: Play[]; results: { playKey: string; playName: string; won: number; lost: number; inconclusive: number; lessons: string[] }[] }
}

const route = useRoute()
const router = useRouter()
// A store owner sees three things: how it's going, posts to approve, settings. Plays, experiments and the
// playbook are the team's engine room (docs/STRATEGY.md §3).
const TEAM_ONLY = ['plays', 'experiments', 'playbook']
const tab = computed(() => {
  const t = String(route.query.tab ?? 'overview')
  return p.value && !p.value.team && TEAM_ONLY.includes(t) ? 'overview' : t
})
const tenant = computed(() => (route.query.b ? String(route.query.b) : undefined))
const days = ref(28)
// Client-side only: the browser holds the sign-in (team password or Indices Account session).
const { data, pending, error, refresh } = useFetch<{ data: Payload }>('/api/ops/growth', { server: false, query: { tenant, days } })
const p = computed(() => data.value?.data)
const g = computed(() => p.value?.growth ?? null)
const name = computed(() => g.value?.business.name ?? '')
const go = (t: string) => router.push({ query: { ...route.query, tab: t } })

const n = (v: number | null | undefined) => (v === null || v === undefined ? '-' : v.toLocaleString('en-GB'))
const pct = (v: number | null | undefined) => (v === null || v === undefined ? '-' : `${(Math.round(v * 1000) / 10).toLocaleString('en-GB')}%`)
const money = (minor: number) =>
  new Intl.NumberFormat('en', { style: 'currency', currency: g.value?.business.profile?.currency ?? 'NGN', currencyDisplay: 'narrowSymbol', maximumFractionDigits: 0 }).format(minor / 100)
const date = (s: string | Date) => new Date(s).toLocaleDateString('en-GB', { day: 'numeric', month: 'short' })
const ago = (s: string | Date | null) => {
  if (!s) return 'never'
  const m = Math.round((Date.now() - new Date(s).getTime()) / 60000)
  return m < 60 ? `${m} min ago` : m < 2880 ? `${Math.round(m / 60)} h ago` : date(s)
}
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
    msg.value = e?.data?.statusMessage ?? e?.data?.message ?? e?.statusMessage ?? 'Could not save'
    return false
  }
}

// What needs a person right now.
const drafts = computed(() => g.value?.actions.filter((a) => a.status === 'DRAFT') ?? [])
const sent = computed(() => g.value?.actions.filter((a) => a.status !== 'DRAFT') ?? [])
const due = computed(() => g.value?.experiments.filter((e) => e.due) ?? [])
const running = computed(() => g.value?.experiments.filter((e) => e.status === 'RUNNING') ?? [])

// Plays: against the constraint by default, or any stage a person picks.
const keyOf = (t: { actorType: string; stage: string }) => `${t.actorType}:${t.stage}`
const picked = ref('')
watch(
  g,
  (v) => {
    const c = v?.diagnosis.constraint
    if (v && !v.targets.some((t) => keyOf(t) === picked.value))
      picked.value = c && v.targets.some((t) => keyOf(t) === keyOf(c)) ? keyOf(c) : v.targets[0] ? keyOf(v.targets[0]) : ''
  },
  { immediate: true },
)
const target = computed(() => g.value?.targets.find((t) => keyOf(t) === picked.value) ?? null)
const isConstraint = computed(() => !!g.value?.diagnosis.constraint && keyOf(g.value.diagnosis.constraint) === picked.value)
const open = ref<PlayOption | null>(null)
async function start(form: { days: number; sources: string[]; hypothesis?: string }) {
  const t = target.value!
  if (await post('/api/ops/experiments', { playKey: open.value!.key, actorType: t.actorType, stage: t.stage, ...form })) {
    open.value = null
    go('experiments')
  }
}

// Experiments
const stopping = ref<string | null>(null)
const stopForm = reactive({ verdict: 'INCONCLUSIVE', notes: '' })
async function stop(id: string) {
  if (await post(`/api/ops/experiments/${id}/stop`, { ...stopForm })) {
    stopping.value = null
    Object.assign(stopForm, { verdict: 'INCONCLUSIVE', notes: '' })
  }
}
const perDay = (reached: number, d: number) => reached / Math.max(d, 1)

// Drafts
type Post = { caption: string; hashtags: string[]; imageUrl: string; city: string; productSlug: string; hook: { kind: string; ref: string; why: string }; confidence: string }
const postOf = (a: { body: unknown }) => a.body as Post
const playOf = (experimentId: string) => g.value?.experiments.find((e) => e.id === experimentId)?.playName ?? ''
const drafting = ref<string | null>(null)
const busy = ref(false)
const draftForm = reactive({ store: '', city: '', shipsFrom: '', delivery: '', count: 2 })
// A store's own workspace drafts for that store.
watch(g, (v) => (draftForm.store ||= v?.business.profile?.catalog?.store ?? ''), { immediate: true })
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
  if (ok) {
    drafting.value = null
    go('approvals')
  }
}
const captions = reactive<Record<string, string>>({})
watch(drafts, (list) => list.forEach((a) => (captions[a.id] ??= postOf(a).caption)), { immediate: true })
const deciding = ref('')
async function decide(id: string, approve: boolean) {
  // With socials connected, approving posts right away (Instagram can take half a minute).
  deciding.value = approve && socials.value.length ? id : ''
  await post(`/api/ops/actions/${id}/decide`, { approve, ...(approve && { caption: captions[id] }) })
  deciding.value = ''
}

// Socials ScaleX posts to itself.
const socials = computed(() => g.value?.socials.channels ?? [])
const socialNote = computed(() => (route.query.social ? String(route.query.social) : ''))
const PLATFORM: Record<string, string> = { facebook: 'Facebook Page', instagram: 'Instagram' }
const connectFacebook = () => {
  window.location.href = `/api/ops/channels/facebook/start?tenant=${encodeURIComponent(g.value!.business.tenant)}`
}
const removeChannel = (id: string) => post('/api/ops/channels/remove', { id })
const STATUS: Record<string, { text: string; cls: string }> = {
  APPROVED: { text: 'Waiting to post', cls: '' },
  CLAIMED: { text: 'Posting', cls: '' },
  DONE: { text: 'Posted', cls: 'good' },
  FAILED: { text: 'Failed', cls: 'bad' },
  REJECTED: { text: 'Rejected', cls: '' },
}

// Settings
const excludedText = ref('')
watch(g, (v) => (excludedText.value = v?.business.excluded.join('\n') ?? ''), { immediate: true })
const saveExcluded = () => post('/api/ops/excluded', { excluded: excludedText.value.split(/\s+/).filter(Boolean) })

// Profile: who the business is. Every writer reads it. The watched listing changes are kept as they are.
const blankProfile = { about: '', speaksAs: '', voice: '', trust: '', country: '', currency: '', rules: '', adapter: '', store: '', searchConsole: '', merchantCenter: '' }
const profileForm = reactive({ ...blankProfile })
watch(
  g,
  (v) => {
    const pr = v?.business.profile
    Object.assign(profileForm, blankProfile, pr && {
      about: pr.about,
      speaksAs: pr.speaksAs,
      voice: pr.voice,
      trust: pr.trust ?? '',
      country: pr.country,
      currency: pr.currency,
      rules: pr.rules.join('\n'),
      adapter: pr.catalog?.adapter ?? '',
      store: pr.catalog?.store ?? '',
      searchConsole: pr.search?.searchConsole ?? '',
      merchantCenter: pr.search?.merchantCenter ?? '',
    })
  },
  { immediate: true },
)
const opt = (s: string) => s.trim() || undefined
const saveProfile = () => {
  const f = profileForm
  const watchList = g.value?.business.profile?.search?.watch ?? []
  return post('/api/ops/business/profile', {
    profile: {
      about: f.about,
      speaksAs: f.speaksAs,
      voice: f.voice,
      trust: opt(f.trust),
      country: f.country,
      currency: f.currency,
      rules: f.rules.split('\n').map((r) => r.trim()).filter(Boolean),
      catalog: opt(f.adapter) && { adapter: f.adapter.trim(), store: opt(f.store) },
      search: (opt(f.searchConsole) || opt(f.merchantCenter) || watchList.length) && {
        searchConsole: opt(f.searchConsole),
        merchantCenter: opt(f.merchantCenter),
        watch: watchList,
      },
    },
  })
}

// Autonomy: what ScaleX may do on its own.
const KINDS = [
  { key: 'listing', label: 'Listings', hint: 'Titles, descriptions and specs' },
  { key: 'post', label: 'Posts', hint: 'Social posts for running plays' },
] as const
const LEVELS = [
  { key: 'off', label: 'Off' },
  { key: 'suggest', label: 'Ask me first' },
  { key: 'auto', label: 'Just do it' },
] as const
const setConnected = (connected: boolean) => post('/api/ops/business/connection', { connected })
const setLevel = (kind: string, level: string) => post('/api/ops/business/autonomy', { autonomy: { [kind]: level } })
const marketName = computed(() => p.value?.businesses.find((b) => b.tenant === g.value?.business.parent)?.name ?? g.value?.business.parent)

const TITLES: Record<string, [string, string]> = {
  overview: ['Overview', 'Where the business stands and what to do next'],
  plays: ['Plays', 'Proven moves for the stage you want to grow'],
  approvals: ['Approvals', 'Nothing goes out until you approve it'],
  experiments: ['Experiments', 'Every play is a test against the days before it'],
  playbook: ['Playbook', 'What each play has done, across every business'],
  settings: ['Settings', 'Who the business is, what ScaleX may do on its own, who is never counted'],
}
</script>

<template>
  <SxShell :businesses="p?.businesses ?? []" :tenant="g?.business.tenant" :team="p?.team" :active="tab" :badges="{ approvals: drafts.length, experiments: due.length }">
    <template #title>
      <h1>{{ TITLES[tab]?.[0] ?? 'Overview' }}</h1>
      <p class="muted">{{ g ? `${name} · ` : '' }}{{ TITLES[tab]?.[1] }}</p>
    </template>
    <template #actions>
      <select v-if="g && p?.team && (tab === 'overview' || tab === 'experiments')" v-model.number="days" aria-label="Window">
        <option :value="7">Last 7 days</option>
        <option :value="28">Last 28 days</option>
        <option :value="90">Last 90 days</option>
      </select>
      <button type="button" class="btn" :disabled="pending" @click="refresh()">{{ pending ? 'Loading…' : 'Refresh' }}</button>
    </template>

    <p v-if="error" class="panel err">Could not load: {{ error.message }}</p>
    <p v-else-if="!p" class="muted">Loading…</p>

    <!-- A store owner with no workspace yet: it is made from their market -->
    <section v-else-if="!g && !p.team" class="panel onboard">
      <div class="grid" style="gap: 8px">
        <h2>No store connected yet</h2>
        <p class="muted">Open your store's settings on the market you sell on and choose Grow with ScaleX. Your store appears here right after.</p>
      </div>
    </section>

    <!-- No business yet: onboarding -->
    <section v-else-if="!g" class="panel onboard">
      <div class="grid" style="gap: 8px">
        <h2>Connect your first business</h2>
        <p class="muted">ScaleX learns how a business grows from two things it sends: a short description of who it serves, and events as people move through it. Then it finds where growth is stuck and runs plays to fix it.</p>
      </div>
      <ol class="flow">
        <li><span class="num">1</span><div><b>Describe the business</b><p class="muted">Who you serve and the steps they take, from a template.</p></div></li>
        <li><span class="num">2</span><div><b>Send events</b><p class="muted">One call per batch: signups, orders, shares. Past events count too.</p></div></li>
        <li><span class="num">3</span><div><b>See where it is stuck</b><p class="muted">The funnel, the one constraint, and plays to move it.</p></div></li>
      </ol>
      <div class="row">
        <NuxtLink to="/connect" class="btn primary">Connect a business</NuxtLink>
        <span class="faint">Or connect from your own server: send the model and events to the API.</span>
      </div>
    </section>

    <template v-else>
      <p v-if="msg" class="panel err" role="alert">{{ msg }}</p>

      <!-- OVERVIEW -->
      <div v-if="tab === 'overview'" class="grid">
        <section class="kpis" :aria-label="`Last ${g.days} days`">
          <div class="kpi"><span class="k">{{ valueLabel }}</span><span class="v">{{ n(g.value.count) }}</span><span class="faint">last {{ g.days }} days</span></div>
          <div class="kpi"><span class="k">Value</span><span class="v">{{ money(g.value.sumMinor) }}</span><span class="faint">last {{ g.days }} days</span></div>
          <div class="kpi"><span class="k">This week</span><span class="v">{{ n(g.weeklyValue) }}</span><span class="faint">{{ valueLabel.toLowerCase() }}, 7 days</span></div>
          <div v-if="p.team" class="kpi"><span class="k">Events received</span><span class="v">{{ n(g.feed.events) }}</span><span class="faint">last {{ ago(g.feed.lastReceivedAt) }}</span></div>
        </section>

        <section class="panel stuck">
          <div class="grid" style="gap: 6px">
            <span class="badge hot" style="justify-self: start">Where it is stuck</span>
            <p v-if="g.diagnosis.constraint" class="headline">{{ g.diagnosis.constraint.sentence }}</p>
            <p v-else class="headline">Every funnel is at or above its healthy rate. Pick the next stage to push.</p>
          </div>
          <div v-if="p.team" class="row">
            <button type="button" class="btn primary" @click="go('plays')">See plays for this</button>
          </div>
        </section>

        <section v-if="drafts.length || (p.team && due.length)" class="panel">
          <div class="panel-head"><h2>Needs you</h2></div>
          <ul class="todo">
            <li v-if="drafts.length">
              <span>{{ drafts.length }} {{ drafts.length === 1 ? 'post is' : 'posts are' }} waiting for approval</span>
              <button type="button" class="btn sm" @click="go('approvals')">Review</button>
            </li>
            <li v-for="e in p.team ? due : []" :key="e.id">
              <span>{{ e.playName }} has run its course. Decide if it worked.</span>
              <button type="button" class="btn sm" @click="go('experiments')">Decide</button>
            </li>
          </ul>
        </section>

        <section class="panel">
          <DailyBars :title="`${valueLabel} per day`" :days="g.daily.map((d) => ({ date: d.date, value: d.value }))" />
        </section>

        <section class="cols-2">
          <div v-for="a in g.funnel.actors" :key="a.type" class="panel">
            <div class="panel-head">
              <h2>{{ a.label }}</h2>
              <span class="faint">people who ever reached each stage</span>
            </div>
            <SxFunnel :actor="a" :days="g.days" :stuck-stage="g.diagnosis.constraint?.actorType === a.type ? g.diagnosis.constraint.stage : null" />
          </div>
        </section>
      </div>

      <!-- PLAYS -->
      <div v-else-if="tab === 'plays'" class="grid">
        <section class="panel">
          <div class="panel-head">
            <div class="grid" style="gap: 4px">
              <h2>Stage to grow</h2>
              <p class="muted">Plays are matched to who they move and into which stage.</p>
            </div>
            <select v-model="picked" aria-label="Stage to grow">
              <option v-for="t in g.targets" :key="keyOf(t)" :value="keyOf(t)">
                {{ t.label }}{{ g.diagnosis.constraint && keyOf(g.diagnosis.constraint) === keyOf(t) ? ' (stuck here)' : '' }}
              </option>
            </select>
          </div>
          <p v-if="!isConstraint && g.diagnosis.constraint" class="note">This is not where it is stuck. Fine for a test, but fixing "{{ g.diagnosis.constraint.stageLabel }}" moves the business most.</p>
        </section>

        <section v-if="target" class="cards">
          <article v-for="play in target.plays" :key="play.key" class="play" :class="{ off: !play.allowed }">
            <div class="row spread">
              <span class="badge" :class="play.mode">{{ play.mode === 'ready' ? 'Runs itself' : play.mode === 'assisted' ? 'Assisted' : 'Planned' }}</span>
              <span class="faint">{{ play.cost === 'free' ? 'Free' : play.cost === 'ai' ? 'AI' : play.cost === 'per_sale' ? 'Per sale' : 'Per click' }}</span>
            </div>
            <h3>{{ play.name }}</h3>
            <p class="muted">{{ play.what }}</p>
            <div class="chips"><span v-for="c in play.channels" :key="c" class="chip">{{ c.replace(/-/g, ' ') }}</span></div>
            <p v-if="play.blocked" class="faint">{{ play.blocked }}</p>
            <button type="button" class="btn" :class="{ primary: play.allowed && play.mode !== 'planned' }" @click="open = play">
              {{ play.allowed ? 'Preview and start' : 'Preview' }}
            </button>
          </article>
        </section>

        <SxPlayDrawer
          v-if="open && target"
          :play="open"
          :business="name"
          :stage-label="target.label"
          :is-constraint="isConstraint"
          @close="open = null"
          @start="start"
        />
      </div>

      <!-- APPROVALS -->
      <div v-else-if="tab === 'approvals'" class="grid">
        <section v-if="!drafts.length" class="panel empty">
          <b>Nothing waiting</b>
          <template v-if="p.team">Start a "Timely social posts" experiment, then press Draft posts on it.</template>
          <template v-else>New posts for your products show up here for you to approve.</template>
          <div v-if="p.team" class="row" style="justify-content: center; margin-top: 12px">
            <button type="button" class="btn" @click="go('experiments')">Go to experiments</button>
          </div>
        </section>

        <article v-for="a in drafts" :key="a.id" class="panel approve">
          <SxPostPreview :page="name" :caption="captions[a.id] ?? ''" :image-url="postOf(a).imageUrl" :hashtags="postOf(a).hashtags" />
          <div class="grid" style="gap: 12px; align-content: start">
            <div class="row">
              <span class="badge">{{ playOf(a.experimentId) }}</span>
              <span class="badge">For {{ postOf(a).city }}</span>
              <span class="badge">Confidence {{ postOf(a).confidence }}</span>
            </div>
            <label class="field">Caption<textarea v-model="captions[a.id]" rows="8" /></label>
            <p class="faint">{link} becomes a tracked link for each Page, so every visit and order is counted.</p>
            <p v-if="postOf(a).hook.kind !== 'none'" class="muted"><b>Why now:</b> {{ postOf(a).hook.why }}</p>
            <p v-if="a.problems.length" class="note bad">Fix before approving: {{ a.problems.join('; ') }}</p>
            <p v-else class="faint">Passes every check: real price, no delivery promise, no discount or scarcity claims.</p>
            <div class="row">
              <button type="button" class="btn primary" :disabled="!!deciding" @click="decide(a.id, true)">{{ deciding === a.id ? 'Posting…' : 'Approve' }}</button>
              <button type="button" class="btn ghost" @click="decide(a.id, false)">Reject</button>
            </div>
          </div>
        </article>

        <section v-if="sent.length" class="panel">
          <div class="panel-head"><h2>History</h2><span class="faint">{{ socials.length ? 'Approved posts go out straight away' : 'Approved posts go out within the hour' }}</span></div>
          <div class="scroll">
            <table>
              <thead><tr><th>Post</th><th>For</th><th>Status</th><th>Link codes</th><th>Date</th></tr></thead>
              <tbody>
                <tr v-for="a in sent" :key="a.id">
                  <td>{{ postOf(a).caption.slice(0, 90) }}{{ postOf(a).caption.length > 90 ? '…' : '' }}</td>
                  <td>{{ postOf(a).city }}</td>
                  <td>
                    <span class="badge" :class="STATUS[a.status]?.cls">{{ STATUS[a.status]?.text ?? a.status }}</span>
                    <div v-if="a.status === 'FAILED'" class="faint">{{ (a.result as any)?.error }}</div>
                  </td>
                  <td><code v-for="s in (a.result as any)?.sources ?? []" :key="s">{{ s }}</code></td>
                  <td>{{ date(a.doneAt ?? a.decidedAt ?? a.createdAt) }}</td>
                </tr>
              </tbody>
            </table>
          </div>
        </section>
      </div>

      <!-- EXPERIMENTS -->
      <div v-else-if="tab === 'experiments'" class="grid">
        <section v-if="!g.experiments.length" class="panel empty">
          <b>No experiments yet</b>
          Pick a play for the stage that is stuck and start it.
          <div class="row" style="justify-content: center; margin-top: 12px"><button type="button" class="btn primary" @click="go('plays')">Browse plays</button></div>
        </section>

        <article v-for="e in g.experiments" :key="e.id" class="panel exp">
          <div class="exp-head">
            <div class="grid" style="gap: 4px">
              <div class="row">
                <h2>{{ e.playName }}</h2>
                <span v-if="e.status === 'STOPPED'" class="badge" :class="{ good: e.verdict === 'WON', bad: e.verdict === 'LOST' }">{{ e.verdict?.toLowerCase() }}</span>
                <span v-else-if="e.due" class="badge hot">Due: decide</span>
                <span v-else class="badge ready">Running</span>
              </div>
              <p class="muted">{{ e.hypothesis }}</p>
              <p class="faint">{{ stageLabel(e.actorType, e.stage) }} · {{ date(e.startedAt) }} to {{ date(e.endsAt) }}</p>
            </div>
            <div v-if="e.status === 'RUNNING'" class="row">
              <button v-if="e.canDraft" type="button" class="btn" @click="drafting = drafting === e.id ? null : e.id">Draft posts</button>
              <button type="button" class="btn" :class="{ primary: e.due }" @click="stopping = stopping === e.id ? null : e.id">{{ e.due ? 'Decide' : 'Stop' }}</button>
            </div>
          </div>

          <div class="exp-body">
            <SxCompare :before="perDay(e.baseline.reached, e.baseline.days)" :during="perDay(e.result.reached, e.result.days)" :unit="`Reached &quot;${stageLabel(e.actorType, e.stage)}&quot;`" />
            <dl class="facts">
              <dt>Step before</dt><dd>{{ pct(e.baseline.step?.rate) }}</dd>
              <dt>Step now</dt><dd>{{ pct(e.result.step?.rate) }}</dd>
              <dt>From its links</dt><dd>{{ e.attributed === null ? 'No codes yet' : n(e.attributed) }}</dd>
              <dt>Link codes</dt><dd>{{ e.sources.length ? e.sources.join(', ') : '-' }}</dd>
            </dl>
          </div>
          <p v-if="e.status === 'STOPPED' && e.notes" class="lesson">{{ e.notes }}</p>

          <div v-if="drafting === e.id" class="sub">
            <h3>Draft posts</h3>
            <div class="form">
              <label class="field">Store<input v-model="draftForm.store" placeholder="grandeur-store"></label>
              <label class="field">Buyers in<input v-model="draftForm.city" placeholder="Lagos"></label>
              <label class="field">Ships from<input v-model="draftForm.shipsFrom" placeholder="Ibadan"></label>
              <label class="field">How many<input v-model.number="draftForm.count" type="number" min="1" max="3"></label>
              <label class="field span">Delivery line, only what is true
                <input v-model="draftForm.delivery" :placeholder="`Delivery to ${draftForm.city || 'the city'} is available; the fee shows at checkout.`" maxlength="300">
              </label>
            </div>
            <div class="row">
              <button type="button" class="btn primary" :disabled="busy || !draftForm.store || !draftForm.city || !draftForm.shipsFrom" @click="draft(e.id)">
                {{ busy ? 'Writing, about 30 seconds…' : 'Write drafts' }}
              </button>
              <button type="button" class="btn ghost" @click="drafting = null">Cancel</button>
            </div>
          </div>

          <div v-if="stopping === e.id" class="sub">
            <h3>Did it work?</h3>
            <div class="row">
              <select v-model="stopForm.verdict" aria-label="Verdict">
                <option value="WON">Won</option>
                <option value="LOST">Lost</option>
                <option value="INCONCLUSIVE">Inconclusive</option>
              </select>
              <input v-model="stopForm.notes" class="grow" placeholder="What did we learn, in one sentence?" maxlength="1000">
              <button type="button" class="btn primary" @click="stop(e.id)">Save</button>
            </div>
            <p class="faint">Your sentence goes into the playbook, so the next business starts smarter.</p>
          </div>
        </article>
      </div>

      <!-- PLAYBOOK -->
      <div v-else-if="tab === 'playbook'" class="grid">
        <section v-if="!p.playbook.results.length" class="panel empty">
          <b>No finished experiments yet</b>
          When an experiment ends, its verdict and lesson appear here for every business.
        </section>
        <section v-else class="cards">
          <article v-for="r in p.playbook.results" :key="r.playKey" class="play">
            <h3>{{ r.playName }}</h3>
            <div class="record" :aria-label="`${r.won} won, ${r.lost} lost, ${r.inconclusive} unclear`">
              <span><b>{{ r.won }}</b> won</span><span><b>{{ r.lost }}</b> lost</span><span><b>{{ r.inconclusive }}</b> unclear</span>
            </div>
            <ul class="lessons"><li v-for="(l, i) in r.lessons" :key="i">{{ l }}</li></ul>
          </article>
        </section>
        <section class="panel">
          <div class="panel-head"><h2>The play library</h2><span class="faint">{{ p.playbook.plays.length }} plays</span></div>
          <div class="scroll">
            <table>
              <thead><tr><th>Play</th><th>Moves</th><th>For</th><th>Mode</th><th>Cost</th></tr></thead>
              <tbody>
                <tr v-for="pl in p.playbook.plays" :key="pl.key">
                  <td><b>{{ pl.name }}</b><div class="faint">{{ pl.what }}</div></td>
                  <td>{{ pl.moves.join(', ') }}</td>
                  <td>{{ pl.roles.join(', ') }}</td>
                  <td>{{ pl.mode }}</td>
                  <td>{{ pl.cost.replace('_', ' ') }}</td>
                </tr>
              </tbody>
            </table>
          </div>
        </section>
      </div>

      <!-- SETTINGS -->
      <div v-else class="grid">
        <section v-if="p.team && (g.business.parent || g.business.stores.length)" class="panel grid">
          <div class="grid" style="gap: 4px">
            <h2>{{ g.business.parent ? 'Market' : 'Stores in this market' }}</h2>
            <p v-if="g.business.parent" class="muted">Sells on {{ marketName }}. The market sees this store's numbers; the store sees only its own.</p>
            <p v-else class="muted">Each store has its own workspace: its own funnel, plays and approvals.</p>
          </div>
          <div v-if="g.business.stores.length" class="chips">
            <NuxtLink v-for="s in g.business.stores" :key="s.tenant" :to="{ path: '/growth', query: { b: s.tenant, tab: 'overview' } }" class="chip">{{ s.name }}</NuxtLink>
          </div>
        </section>

        <section v-if="g.business.parent" class="panel row spread">
          <div class="grid" style="gap: 4px">
            <h2>ScaleX for this store</h2>
            <p class="muted">{{ g.business.connected ? 'On. ScaleX suggests better listings, follows your numbers and runs the plays you start.' : 'Off. ScaleX does nothing for this store and takes in nothing new. Your history stays.' }}</p>
          </div>
          <button type="button" class="btn" :class="{ primary: !g.business.connected }" @click="setConnected(!g.business.connected)">{{ g.business.connected ? 'Turn off' : 'Turn on' }}</button>
        </section>

        <section class="panel grid">
          <div class="row spread">
            <div class="grid" style="gap: 4px">
              <h2>Your socials</h2>
              <p class="muted">{{ socials.length ? 'Approved posts go to every account here, each with its own tracked link.' : 'Connect your Facebook Page and the Instagram account linked to it. Approved posts then go out from ScaleX.' }}</p>
            </div>
            <button v-if="g.socials.canConnect" type="button" class="btn" :class="{ primary: !socials.length }" @click="connectFacebook">{{ socials.length ? 'Connect again' : 'Connect Facebook and Instagram' }}</button>
            <span v-else class="faint">Connecting is not set up yet</span>
          </div>
          <p v-if="socialNote" class="muted">{{ socialNote }}</p>
          <table v-if="socials.length">
            <tbody>
              <tr v-for="c in socials" :key="c.id">
                <td>{{ c.name }}</td>
                <td class="faint">{{ PLATFORM[c.platform] ?? c.platform }}</td>
                <td><span class="badge" :class="c.brokenAt ? 'bad' : 'good'">{{ c.brokenAt ? (c.error ?? 'Reconnect') : 'Working' }}</span></td>
                <td><button type="button" class="btn ghost" @click="removeChannel(c.id)">Remove</button></td>
              </tr>
            </tbody>
          </table>
        </section>

        <section class="panel grid">
          <div class="grid" style="gap: 4px">
            <h2>What ScaleX may do on its own</h2>
            <p class="muted">On "Just do it", anything that fails a check still waits for you. Merging products is always a suggestion.</p>
          </div>
          <div class="levels">
            <div v-for="k in KINDS" :key="k.key" class="level">
              <div><b>{{ k.label }}</b><p class="faint">{{ k.hint }}</p></div>
              <div class="seg" role="radiogroup" :aria-label="k.label">
                <button
                  v-for="l in LEVELS"
                  :key="l.key"
                  type="button"
                  role="radio"
                  :aria-checked="g.business.autonomy[k.key] === l.key"
                  :class="{ on: g.business.autonomy[k.key] === l.key }"
                  @click="setLevel(k.key, l.key)"
                >{{ l.label }}</button>
              </div>
            </div>
          </div>
        </section>

        <section class="panel grid">
          <div class="grid" style="gap: 4px">
            <h2>Profile</h2>
            <p class="muted">Who the business is. Every post and listing ScaleX writes uses this, so nothing about the business is guessed.</p>
          </div>
          <div class="form">
            <label class="field span">About<textarea v-model="profileForm.about" rows="2" maxlength="600" placeholder="What it sells, to whom, and why people buy from it" /></label>
            <label class="field span">Where posts go out, and whose voice<input v-model="profileForm.speaksAs" maxlength="300" placeholder="Posts go out on our Facebook page, in the shop's voice"></label>
            <label class="field span">How it sounds<textarea v-model="profileForm.voice" rows="2" maxlength="600" placeholder="Warm and short, plain English" /></label>
            <label class="field span">Why it is safe to buy<input v-model="profileForm.trust" maxlength="200" placeholder="Optional, e.g. a warranty or escrow"></label>
            <label class="field">Country<input v-model="profileForm.country" maxlength="2" placeholder="NG"></label>
            <label class="field">Currency<input v-model="profileForm.currency" maxlength="3" placeholder="NGN"></label>
            <label v-if="p.team" class="field">Catalog<input v-model="profileForm.adapter" maxlength="40" placeholder="Where products come from"></label>
            <label v-if="p.team" class="field">Store on that market<input v-model="profileForm.store" maxlength="100" placeholder="Optional"></label>
            <label v-if="p.team" class="field">Search Console property<input v-model="profileForm.searchConsole" maxlength="200" placeholder="sc-domain:example.com"></label>
            <label v-if="p.team" class="field">Merchant Center id<input v-model="profileForm.merchantCenter" maxlength="40" placeholder="Optional"></label>
            <label class="field span">Rules, one per line<textarea v-model="profileForm.rules" rows="3" placeholder="Things to always or never say" /></label>
          </div>
          <div class="row"><button type="button" class="btn primary" @click="saveProfile">Save profile</button><span class="faint">{{ g.business.profile ? 'Saved' : 'Not set yet: ScaleX cannot write for this business until it is' }}</span></div>
        </section>

        <section v-if="p.team" class="panel grid">
          <div class="grid" style="gap: 4px">
            <h2>Never counted</h2>
            <p class="muted">Team and test accounts, one id per line. Their events, and events they cause (a test order's sale), are left out of every number, past and future.</p>
          </div>
          <textarea v-model="excludedText" rows="10" aria-label="Excluded ids" class="mono" />
          <div class="row"><button type="button" class="btn primary" @click="saveExcluded">Save</button><span class="faint">{{ g.business.excluded.length }} ids saved</span></div>
        </section>
        <section v-if="p.team" class="panel row spread">
          <div class="grid" style="gap: 4px"><h2>Business model and connection</h2><p class="muted">Edit who you serve, the stages, and check incoming events.</p></div>
          <NuxtLink :to="{ path: '/connect', query: { b: g.business.tenant } }" class="btn">Open Connect</NuxtLink>
        </section>
      </div>
    </template>
  </SxShell>
</template>

<style scoped>
.onboard { display: grid; gap: 22px; max-width: 760px; }
.flow { list-style: none; margin: 0; padding: 0; display: grid; grid-template-columns: repeat(auto-fit, minmax(190px, 1fr)); gap: 14px; }
.flow li { display: grid; grid-template-columns: 28px 1fr; gap: 10px; }
.num { width: 28px; height: 28px; border-radius: 50%; display: grid; place-items: center; font-size: 12px; font-weight: 650; background: var(--accent-soft); color: var(--accent); }
.kpis { display: grid; grid-template-columns: repeat(auto-fit, minmax(190px, 1fr)); gap: 12px; }
.kpi { display: grid; gap: 2px; background: var(--surface-1); border: 1px solid var(--border); border-radius: 12px; padding: 16px 18px; box-shadow: var(--shadow); }
.k { font-size: 13px; color: var(--text-secondary); font-weight: 500; }
.v { font-size: 28px; font-weight: 650; letter-spacing: -0.02em; font-variant-numeric: tabular-nums; }
.stuck { display: grid; gap: 16px; border-left: 4px solid var(--emphasis); }
.headline { font-size: 18px; line-height: 1.45; font-weight: 500; max-width: 820px; }
.todo { list-style: none; margin: 0; padding: 0; display: grid; }
.todo li { display: flex; justify-content: space-between; align-items: center; gap: 12px; padding: 10px 0; border-top: 1px solid var(--border); }
.todo li:first-child { border-top: 0; padding-top: 0; }
.note { background: var(--warn-soft); border: 1px solid var(--border); border-radius: 8px; padding: 10px 12px; font-size: 13px; margin-top: 4px; }
.note.bad { color: var(--critical); }
.cards { display: grid; grid-template-columns: repeat(auto-fill, minmax(270px, 1fr)); gap: 14px; }
.play { display: grid; gap: 10px; align-content: start; background: var(--surface-1); border: 1px solid var(--border); border-radius: 12px; padding: 18px; box-shadow: var(--shadow); }
.play.off { opacity: 0.75; }
.play .btn { justify-self: start; margin-top: 4px; }
.chips { display: flex; gap: 6px; flex-wrap: wrap; }
.chip { font-size: 12px; padding: 2px 8px; border-radius: 6px; background: var(--surface-sunk); color: var(--text-secondary); }
.approve { display: grid; grid-template-columns: minmax(260px, 380px) 1fr; gap: 24px; }
.exp { display: grid; gap: 16px; }
.exp-head { display: flex; justify-content: space-between; align-items: flex-start; gap: 16px; flex-wrap: wrap; }
.exp-body { display: grid; grid-template-columns: minmax(220px, 1fr) minmax(220px, 1fr); gap: 24px; align-items: start; }
.facts { display: grid; grid-template-columns: max-content 1fr; gap: 6px 16px; margin: 0; font-size: 13px; }
dt { color: var(--text-muted); }
dd { margin: 0; font-variant-numeric: tabular-nums; }
.lesson { border-left: 3px solid var(--border-strong); padding-left: 12px; color: var(--text-secondary); }
.sub { display: grid; gap: 12px; border-top: 1px solid var(--border); padding-top: 16px; }
.form { display: grid; grid-template-columns: repeat(auto-fit, minmax(170px, 1fr)); gap: 10px; }
.span { grid-column: 1 / -1; }
.grow { flex: 1; min-width: 220px; }
.record { display: flex; gap: 14px; font-size: 13px; color: var(--text-secondary); }
.record b { color: var(--text-primary); font-size: 16px; }
.lessons { margin: 0; padding-left: 18px; display: grid; gap: 6px; color: var(--text-secondary); font-size: 13px; }
.mono { font-family: ui-monospace, Consolas, monospace; font-size: 12.5px; }
.levels { display: grid; }
.level { display: flex; justify-content: space-between; align-items: center; gap: 16px; padding: 12px 0; border-top: 1px solid var(--border); flex-wrap: wrap; }
.level:first-child { border-top: 0; padding-top: 0; }
.level p { margin: 2px 0 0; }
.seg { display: inline-flex; border: 1px solid var(--border-strong); border-radius: 8px; overflow: hidden; }
.seg button { border: 0; background: var(--surface-1); color: var(--text-secondary); padding: 7px 12px; font: inherit; font-size: 13px; cursor: pointer; }
.seg button + button { border-left: 1px solid var(--border-strong); }
.seg button.on { background: var(--accent); color: #fff; font-weight: 600; }
.seg button:focus-visible { outline: 2px solid var(--accent); outline-offset: -2px; }
a.chip { text-decoration: none; color: var(--text-primary); }
td code { margin-right: 4px; }
.cards { grid-template-columns: repeat(auto-fill, minmax(min(270px, 100%), 1fr)); }
@media (max-width: 760px) {
  .approve, .exp-body { grid-template-columns: 1fr; }
  .kpis { grid-template-columns: repeat(2, minmax(0, 1fr)); gap: 10px; }
  .kpi { padding: 12px 14px; box-shadow: none; }
  .v { font-size: 24px; }
  .headline { font-size: 16px; }
  .play { box-shadow: none; padding: 16px; }
  .play .btn { justify-self: stretch; }
  /* A setting and its control stack, the control full width. */
  .level { display: grid; gap: 8px; }
  .seg { display: grid; grid-template-columns: repeat(3, 1fr); width: 100%; }
  .form { grid-template-columns: repeat(2, minmax(0, 1fr)); }
  .seg button { padding: 10px 6px; }
  .spread > .btn:last-child { flex: 1 1 100%; }
  .todo li { flex-wrap: wrap; }
  .facts { grid-template-columns: 1fr; gap: 0 0; }
  .facts dd { margin-bottom: 8px; }
}
</style>
