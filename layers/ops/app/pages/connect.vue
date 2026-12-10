<script setup lang="ts">
import type { BusinessModel } from '../../../core/server/utils/businessModel'
import { BUSINESS_TEMPLATES } from '../utils/businessTemplates'

useHead({ title: 'Connect a business · ScaleX', meta: [{ name: 'robots', content: 'noindex' }] })

type Status = {
  businesses: { tenant: string; name: string }[]
  business: { tenant: string; name: string; model: BusinessModel; createdAt: string } | null
  hasKey: boolean
  received: { actorType: string; name: string; count: number; last: string | null }[]
  recent: { eventId: string; actorType: string; name: string; at: string; source: string | null; receivedAt: string }[]
}

const route = useRoute()
const router = useRouter()
const tenant = computed(() => (route.query.b ? String(route.query.b) : ''))
const { data, refresh, pending } = useFetch<{ data: Status }>('/api/ops/business', { server: false, query: { tenant } })
const s = computed(() => data.value?.data)

const KINDS = [
  { v: 'reach', t: 'Reached' },
  { v: 'visit', t: 'Visited' },
  { v: 'signup', t: 'Signed up' },
  { v: 'activate', t: 'Took the key step' },
  { v: 'value', t: 'Paid or got value' },
  { v: 'repeat', t: 'Came back' },
  { v: 'refer', t: 'Brought someone' },
] as const
const ROLES = [
  { v: 'demand', t: 'Customers (they buy)' },
  { v: 'supply', t: 'Suppliers (they sell or serve)' },
  { v: 'user', t: 'Users (they use the product)' },
  { v: 'partner', t: 'Partners (they refer)' },
] as const

const clone = <T,>(v: T): T => JSON.parse(JSON.stringify(v))
const form = reactive({ tenant: '', name: '', model: clone(BUSINESS_TEMPLATES[0]!.model) as BusinessModel })
const templateKey = ref<string | null>('marketplace')
watch(
  () => s.value?.business,
  (b) => {
    if (b) Object.assign(form, { tenant: b.tenant, name: b.name, model: clone(b.model) }), (templateKey.value = null)
  },
  { immediate: true },
)
const isNew = computed(() => !s.value?.business)
function useTemplate(key: string) {
  templateKey.value = key
  form.model = clone(BUSINESS_TEMPLATES.find((t) => t.key === key)!.model)
}
const snake = (t: string) => t.toLowerCase().trim().replace(/[^a-z0-9]+/g, '_').replace(/^_+|_+$/g, '').replace(/^(\d)/, 's_$1').slice(0, 60)
const addStage = (ai: number) => form.model.actors[ai]!.stages.push({ name: '', kind: 'activate', label: '' })
const addActor = () => form.model.actors.push({ type: 'partner', role: 'partner', label: 'Partners', stages: [{ name: 'joined', kind: 'signup', label: 'Joined' }] })
const allStages = computed(() => form.model.actors.flatMap((a) => a.stages.filter((x) => x.name).map((x) => ({ name: x.name, label: `${a.label}: ${x.label}` }))))

const msg = ref('')
const saved = ref(false)
async function save() {
  msg.value = ''
  saved.value = false
  for (const a of form.model.actors) for (const st of a.stages) st.name ||= snake(st.label)
  try {
    await $fetch('/api/ops/business', { method: 'POST', body: { tenant: form.tenant, name: form.name, model: form.model } })
    saved.value = true
    if (tenant.value !== form.tenant) await router.replace({ query: { b: form.tenant } })
    else await refresh()
  } catch (e: any) {
    const d = e?.data
    msg.value = d?.data?.issues?.[0]?.message ?? d?.message ?? d?.statusMessage ?? 'Could not save'
  }
}

// Code for the business's developer.
const origin = computed(() => (import.meta.client ? window.location.origin : 'https://scalex.example'))
const sampleEvents = computed(() => {
  const a = form.model.actors[0]
  const st = a?.stages.slice(0, 2) ?? []
  return st.map((x, i) => ({
    id: `${x.name || snake(x.label)}:1001`,
    actor: { type: a!.type, ref: 'user_8f2e' },
    name: x.name || snake(x.label),
    at: '2026-12-10T09:30:00Z',
    ...(x.kind === 'value' && { value: 3500000 }),
    ...(i === 0 && { source: 'g7Kp2Q' }),
  }))
})
const curlEvents = computed(
  () => `curl -X POST ${origin.value}/api/v1/events \\
  -H "Authorization: Bearer $SCALEX_KEY" \\
  -H "content-type: application/json" \\
  -d '${JSON.stringify({ events: sampleEvents.value }, null, 2)}'`,
)
const curlBusiness = computed(
  () => `curl -X POST ${origin.value}/api/v1/business \\
  -H "Authorization: Bearer $SCALEX_KEY" \\
  -H "content-type: application/json" \\
  -d '${JSON.stringify({ name: form.name || 'Your business', model: form.model })}'`,
)
const copied = ref('')
const copy = async (k: string, text: string) => {
  await navigator.clipboard.writeText(text)
  copied.value = k
  setTimeout(() => (copied.value = ''), 1500)
}

// Live check: which stages have events arriving.
const receivedOf = (actorType: string, name: string) => s.value?.received.find((r) => r.actorType === actorType && r.name === name)
const ago = (d: string | null | undefined) => {
  if (!d) return ''
  const m = Math.round((Date.now() - new Date(d).getTime()) / 60000)
  return m < 60 ? `${m} min ago` : m < 2880 ? `${Math.round(m / 60)} h ago` : new Date(d).toLocaleDateString('en-GB', { day: 'numeric', month: 'short' })
}
const stagesLive = computed(() => form.model.actors.flatMap((a) => a.stages.map((x) => ({ actor: a, stage: x, got: receivedOf(a.type, x.name) }))))
const liveCount = computed(() => stagesLive.value.filter((x) => x.got).length)
const step = computed(() => (isNew.value ? 1 : !s.value?.received.length ? 2 : 3))
</script>

<template>
  <SxShell :businesses="s?.businesses ?? []" :tenant="tenant || undefined" active="connect">
    <template #title>
      <h1>{{ isNew ? 'Connect a business' : `Connect ${s?.business?.name}` }}</h1>
      <p class="muted">Describe who the business serves, send its events, and ScaleX starts finding where growth is stuck.</p>
    </template>
    <template #actions>
      <NuxtLink v-if="tenant" :to="{ path: '/connect' }" class="btn">New business</NuxtLink>
      <NuxtLink v-if="!isNew" :to="{ path: '/growth', query: { b: tenant } }" class="btn primary">Open growth</NuxtLink>
    </template>

    <ol class="progress" aria-label="Progress">
      <li :class="{ done: step > 1, on: step === 1 }"><span>1</span>Describe</li>
      <li :class="{ done: step > 2, on: step === 2 }"><span>2</span>Send events</li>
      <li :class="{ done: step > 3, on: step === 3 }"><span>3</span>Check the data</li>
    </ol>

    <div class="grid">
      <!-- 1. Describe -->
      <section class="panel grid" style="gap: 20px">
        <div class="panel-head" style="margin: 0">
          <div class="grid" style="gap: 4px">
            <h2>1. Describe the business</h2>
            <p class="muted">Who it serves, and the steps people take from first contact to paying. Each step name is also the event name you send.</p>
          </div>
        </div>

        <div v-if="isNew" class="templates" role="radiogroup" aria-label="Start from a template">
          <button
            v-for="t in BUSINESS_TEMPLATES"
            :key="t.key"
            type="button"
            role="radio"
            :aria-checked="templateKey === t.key"
            class="tpl"
            :class="{ on: templateKey === t.key }"
            @click="useTemplate(t.key)"
          >
            <b>{{ t.name }}</b>
            <span class="muted">{{ t.blurb }}</span>
          </button>
        </div>

        <div class="ids">
          <label class="field">Business name<input v-model="form.name" placeholder="Acme Deliveries" maxlength="100"></label>
          <label class="field">Business id
            <input v-model="form.tenant" :disabled="!isNew" placeholder="acme" maxlength="40" @focus="!form.tenant && form.name && (form.tenant = snake(form.name).replace(/_/g, '-'))">
          </label>
          <label class="field">Counts as value
            <select v-model="form.model.valueEvent">
              <option v-for="x in allStages" :key="x.name" :value="x.name">{{ x.label }}</option>
            </select>
          </label>
        </div>

        <div v-for="(a, ai) in form.model.actors" :key="ai" class="actor">
          <div class="actor-head">
            <label class="field">Who<input v-model="a.label" placeholder="Buyers" maxlength="60" @blur="isNew && (a.type = snake(a.label).replace(/s$/, '') || a.type)"></label>
            <label class="field">Role<select v-model="a.role"><option v-for="r in ROLES" :key="r.v" :value="r.v">{{ r.t }}</option></select></label>
            <button v-if="form.model.actors.length > 1" type="button" class="btn ghost sm" @click="form.model.actors.splice(ai, 1)">Remove</button>
          </div>
          <div class="scroll">
            <table>
              <thead><tr><th>#</th><th>Step</th><th>Event name</th><th>Kind</th><th class="r">Healthy rate</th><th></th></tr></thead>
              <tbody>
                <tr v-for="(st, si) in a.stages" :key="si">
                  <td class="faint">{{ si + 1 }}</td>
                  <td><input v-model="st.label" placeholder="Signed up" maxlength="60" @blur="!st.name && (st.name = snake(st.label))"></td>
                  <td><input v-model="st.name" class="mono" placeholder="signed_up" maxlength="60"></td>
                  <td><select v-model="st.kind"><option v-for="k in KINDS" :key="k.v" :value="k.v">{{ k.t }}</option></select></td>
                  <td class="r">
                    <input
                      v-if="si"
                      type="number"
                      min="1"
                      max="100"
                      class="pct"
                      :value="st.expect ? Math.round(st.expect * 100) : ''"
                      placeholder="auto"
                      :aria-label="`Healthy rate into ${st.label}, percent`"
                      @input="st.expect = ($event.target as HTMLInputElement).value ? Number(($event.target as HTMLInputElement).value) / 100 : undefined"
                    >
                    <span v-else class="faint">start</span>
                  </td>
                  <td class="r"><button v-if="a.stages.length > 1" type="button" class="btn ghost sm" :aria-label="`Remove ${st.label}`" @click="a.stages.splice(si, 1)">Remove</button></td>
                </tr>
              </tbody>
            </table>
          </div>
          <button type="button" class="btn sm" style="justify-self: start" @click="addStage(ai)">Add a step</button>
        </div>

        <div class="row spread">
          <button v-if="form.model.actors.length < 6" type="button" class="btn" @click="addActor">Add another group</button>
          <div class="row">
            <span v-if="msg" class="err" role="alert">{{ msg }}</span>
            <span v-else-if="saved" class="badge good">Saved</span>
            <button type="button" class="btn primary" :disabled="!form.tenant || !form.name" @click="save">{{ isNew ? 'Save business' : 'Save changes' }}</button>
          </div>
        </div>
      </section>

      <!-- 2. Send events -->
      <section class="panel grid" style="gap: 16px" :class="{ dim: isNew }">
        <div class="grid" style="gap: 4px">
          <h2>2. Send events</h2>
          <p class="muted">The business's server sends events in batches of up to 1,000. Each event's <code>id</code> is the business's own; sending one twice is harmless, so resend whole windows freely. Past events count too.</p>
        </div>

        <div class="key" :class="{ ok: s?.hasKey }">
          <template v-if="s?.hasKey"><span class="badge good">API key set</span> <span class="muted">This business has a key. Its server sends it as <code>Authorization: Bearer …</code></span></template>
          <template v-else><span class="badge">No API key yet</span> <span class="muted">Add <code>{{ form.tenant || 'id' }}:&lt;key&gt;</code> to <code>SCALEX_API_KEYS</code> on the ScaleX server and redeploy. Keys are never shown here.</span></template>
        </div>

        <dl class="fields">
          <dt><code>id</code></dt><dd>Unique per event, from your system, e.g. <code>order_paid:1001</code></dd>
          <dt><code>actor</code></dt><dd>Who: <code>{ type, ref }</code>, the group above and your id for that person</dd>
          <dt><code>name</code></dt><dd>One of the event names above</dd>
          <dt><code>at</code></dt><dd>When it happened (ISO time)</dd>
          <dt><code>value</code></dt><dd>Optional, in minor units (kobo, cents)</dd>
          <dt><code>source</code></dt><dd>Optional: the link or campaign code that brought them</dd>
          <dt><code>causedBy</code></dt><dd>Optional: the actor who caused it, e.g. the buyer behind a seller's sale</dd>
        </dl>

        <div class="code">
          <div class="code-head"><span class="faint">Send events</span><button type="button" class="btn ghost sm" @click="copy('ev', curlEvents)">{{ copied === 'ev' ? 'Copied' : 'Copy' }}</button></div>
          <pre>{{ curlEvents }}</pre>
        </div>
        <details>
          <summary class="muted">Describe the business from code instead</summary>
          <div class="code" style="margin-top: 10px">
            <div class="code-head"><span class="faint">Describe the business</span><button type="button" class="btn ghost sm" @click="copy('biz', curlBusiness)">{{ copied === 'biz' ? 'Copied' : 'Copy' }}</button></div>
            <pre>{{ curlBusiness }}</pre>
          </div>
        </details>
      </section>

      <!-- 3. Check -->
      <section class="panel grid" style="gap: 16px" :class="{ dim: isNew }">
        <div class="row spread">
          <div class="grid" style="gap: 4px">
            <h2>3. Check the data</h2>
            <p class="muted">{{ liveCount }} of {{ stagesLive.length }} steps are receiving events.</p>
          </div>
          <button type="button" class="btn" :disabled="pending || isNew" @click="refresh()">{{ pending ? 'Checking…' : 'Check again' }}</button>
        </div>
        <div class="live">
          <div v-for="x in stagesLive" :key="x.actor.type + x.stage.name" class="live-row">
            <span class="dot" :class="{ on: x.got }" aria-hidden="true" />
            <span><b>{{ x.actor.label }}</b> · {{ x.stage.label }} <code>{{ x.stage.name }}</code></span>
            <span class="r faint">{{ x.got ? `${x.got.count.toLocaleString('en-GB')} · ${ago(x.got.last)}` : 'Nothing yet' }}</span>
          </div>
        </div>
        <div v-if="s?.recent.length" class="scroll">
          <table>
            <thead><tr><th>Latest events</th><th>Who</th><th>Code</th><th>Happened</th><th>Received</th></tr></thead>
            <tbody>
              <tr v-for="e in s.recent" :key="e.eventId">
                <td><code>{{ e.name }}</code></td>
                <td>{{ e.actorType }}</td>
                <td>{{ e.source ?? '-' }}</td>
                <td>{{ new Date(e.at).toLocaleString('en-GB', { dateStyle: 'medium', timeStyle: 'short' }) }}</td>
                <td>{{ ago(e.receivedAt) }}</td>
              </tr>
            </tbody>
          </table>
        </div>
        <p v-if="s?.received.some((r) => !form.model.actors.some((a) => a.type === r.actorType && a.stages.some((x) => x.name === r.name)))" class="note">
          Some events use names that are not steps above, so they are stored but not counted:
          {{ s.received.filter((r) => !form.model.actors.some((a) => a.type === r.actorType && a.stages.some((x) => x.name === r.name))).map((r) => `${r.actorType}/${r.name}`).join(', ') }}
        </p>
      </section>
    </div>
  </SxShell>
</template>

<style scoped>
.progress { list-style: none; margin: 0 0 20px; padding: 0; display: flex; gap: 8px; flex-wrap: wrap; }
.progress li { display: flex; align-items: center; gap: 8px; padding: 6px 14px 6px 6px; border-radius: 999px; border: 1px solid var(--border); background: var(--surface-1); color: var(--text-secondary); font-weight: 500; font-size: 13px; }
.progress li span { width: 22px; height: 22px; border-radius: 50%; display: grid; place-items: center; font-size: 12px; font-weight: 650; background: var(--surface-sunk); }
.progress li.on { border-color: var(--accent); color: var(--text-primary); }
.progress li.on span { background: var(--accent); color: var(--accent-ink); }
.progress li.done span { background: var(--good); color: #fff; }
.templates { display: grid; grid-template-columns: repeat(auto-fit, minmax(170px, 1fr)); gap: 10px; }
.tpl { display: grid; gap: 4px; text-align: left; font: inherit; padding: 14px; border-radius: 10px; border: 1px solid var(--border-strong); background: var(--surface-raised); color: var(--text-primary); cursor: pointer; }
.tpl:hover { border-color: var(--text-muted); }
.tpl.on { border-color: var(--accent); box-shadow: inset 0 0 0 1px var(--accent); background: var(--accent-soft); }
.ids { display: grid; grid-template-columns: repeat(auto-fit, minmax(200px, 1fr)); gap: 12px; }
.actor { display: grid; gap: 10px; border: 1px solid var(--border); border-radius: 10px; padding: 14px; background: var(--surface); }
.actor-head { display: grid; grid-template-columns: 1fr 1fr auto; gap: 12px; align-items: end; }
.actor td { padding: 6px; }
.actor td input, .actor td select { width: 100%; box-sizing: border-box; padding: 6px 8px; }
.pct { width: 80px !important; text-align: right; }
.mono { font-family: ui-monospace, Consolas, monospace; font-size: 12.5px; }
.dim { opacity: 0.55; pointer-events: none; }
.key { display: flex; gap: 10px; align-items: center; flex-wrap: wrap; padding: 12px 14px; border-radius: 10px; background: var(--surface-sunk); }
.fields { display: grid; grid-template-columns: max-content 1fr; gap: 6px 16px; margin: 0; font-size: 13px; }
.fields dd { margin: 0; color: var(--text-secondary); }
.code { border: 1px solid var(--border); border-radius: 10px; overflow: hidden; }
.code-head { display: flex; justify-content: space-between; align-items: center; padding: 6px 8px 6px 14px; background: var(--surface-sunk); border-bottom: 1px solid var(--border); }
pre { margin: 0; padding: 14px; overflow-x: auto; background: var(--surface-raised); line-height: 1.5; }
summary { cursor: pointer; }
.live { display: grid; border: 1px solid var(--border); border-radius: 10px; }
.live-row { display: grid; grid-template-columns: 14px 1fr auto; gap: 10px; align-items: center; padding: 9px 14px; border-top: 1px solid var(--border); font-size: 13px; }
.live-row:first-child { border-top: 0; }
.dot { width: 9px; height: 9px; border-radius: 50%; border: 1.5px solid var(--border-strong); }
.dot.on { background: var(--good); border-color: var(--good); }
.note { background: var(--warn-soft); border: 1px solid var(--border); border-radius: 8px; padding: 10px 12px; font-size: 13px; }
@media (max-width: 640px) { .actor-head { grid-template-columns: 1fr; } }
</style>
