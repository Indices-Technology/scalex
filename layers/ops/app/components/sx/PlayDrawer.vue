<script setup lang="ts">
// Everything about one play before you start it: what it does, each step and who does it, a sample
// of the material it produces, how it is measured, and the start form (starting = your approval).
import type { PlayOption } from '../../../../think/server/utils/plays'

const props = defineProps<{ play: PlayOption; business: string; stageLabel: string; isConstraint: boolean }>()
const emit = defineEmits<{ close: []; start: [form: { days: number; sources: string[]; hypothesis?: string }] }>()

const WHO = { scalex: 'ScaleX', you: 'You', business: props.business }
const COST: Record<string, string> = { free: 'Free', ai: 'AI writing, a few cents per draft', per_sale: 'Paid only per completed sale', per_click: 'Paid per click, with a budget' }
const MODE: Record<string, string> = { ready: 'ScaleX runs it', assisted: 'ScaleX prepares, a person acts', planned: 'Not built yet' }

const form = reactive({ days: 14, sources: '', hypothesis: '' })
const submit = () =>
  emit('start', {
    days: form.days,
    sources: form.sources.split(/[\s,]+/).filter(Boolean),
    ...(form.hypothesis && { hypothesis: form.hypothesis }),
  })
const onKey = (e: KeyboardEvent) => e.key === 'Escape' && emit('close')
onMounted(() => window.addEventListener('keydown', onKey))
onBeforeUnmount(() => window.removeEventListener('keydown', onKey))
</script>

<template>
  <div class="scrim" @click.self="emit('close')">
    <aside class="drawer" role="dialog" aria-modal="true" :aria-label="play.name">
      <header>
        <div class="grid" style="gap: 6px">
          <div class="row"><span class="badge" :class="play.mode">{{ MODE[play.mode] }}</span></div>
          <h1>{{ play.name }}</h1>
          <p class="muted">{{ play.what }}</p>
        </div>
        <button type="button" class="btn ghost sm" aria-label="Close" @click="emit('close')">Close</button>
      </header>

      <section>
        <h2>How it runs</h2>
        <ol class="steps">
          <li v-for="(s, i) in play.steps" :key="i">
            <span class="num">{{ i + 1 }}</span>
            <div>
              <span class="who" :class="s.who">{{ WHO[s.who] }}</span>
              <p>{{ s.text }}</p>
            </div>
          </li>
        </ol>
      </section>

      <section>
        <h2>What it makes</h2>
        <SxMaterial :material="play.material" :business="business" />
      </section>

      <section>
        <h2>How it is measured</h2>
        <dl class="facts">
          <dt>Moves</dt><dd>"{{ stageLabel }}"<span v-if="!isConstraint" class="faint"> · not where it is stuck</span></dd>
          <dt>Compared with</dt><dd>The same number of days just before it starts</dd>
          <dt>Credit</dt><dd>People who arrive through its own link codes</dd>
          <dt>Cost</dt><dd>{{ COST[play.cost] }}</dd>
          <dt>Channels</dt><dd>{{ play.channels.join(', ') }}</dd>
        </dl>
      </section>

      <section class="start">
        <p v-if="play.blocked" class="notice">{{ play.blocked }}</p>
        <p v-else-if="play.mode === 'planned'" class="notice">This play is not built yet. You can still start it to track a test you run by hand.</p>
        <template v-if="!play.blocked">
          <h2>Start an experiment</h2>
          <div class="form">
            <label class="field">Run for (days)<input v-model.number="form.days" type="number" min="7" max="90"></label>
            <label class="field">Link or campaign codes<input v-model="form.sources" placeholder="Optional, e.g. g7Kp2Q"></label>
            <label class="field span">What you expect<input v-model="form.hypothesis" maxlength="500" :placeholder="`${play.name} gets more people to &quot;${stageLabel}&quot; than before`"></label>
          </div>
          <div class="row">
            <button type="button" class="btn primary" @click="submit">Start, {{ form.days }} days</button>
            <span class="faint">Starting is your approval. Nothing goes out without a second approval on Approvals.</span>
          </div>
        </template>
      </section>
    </aside>
  </div>
</template>

<style scoped>
.scrim { position: fixed; inset: 0; z-index: 50; background: rgb(10 10 9 / 0.35); display: flex; justify-content: flex-end; }
.drawer { width: min(560px, 100%); height: 100%; overflow-y: auto; box-sizing: border-box; background: var(--surface-1); border-left: 1px solid var(--border); padding: 24px; display: grid; gap: 26px; align-content: start; box-shadow: var(--shadow); }
header { display: flex; justify-content: space-between; align-items: flex-start; gap: 12px; }
section { display: grid; gap: 12px; }
.steps { list-style: none; margin: 0; padding: 0; display: grid; gap: 0; }
.steps li { display: grid; grid-template-columns: 28px 1fr; gap: 12px; position: relative; padding-bottom: 14px; }
.steps li:not(:last-child)::before { content: ''; position: absolute; left: 13px; top: 28px; bottom: 0; width: 2px; background: var(--border); }
.num { width: 28px; height: 28px; border-radius: 50%; display: grid; place-items: center; font-size: 12px; font-weight: 650; background: var(--surface-sunk); border: 1px solid var(--border-strong); }
.who { font-size: 12px; font-weight: 650; color: var(--text-muted); }
.who.you { color: var(--accent); }
.facts { display: grid; grid-template-columns: max-content 1fr; gap: 6px 16px; margin: 0; font-size: 13px; }
dt { color: var(--text-muted); }
dd { margin: 0; }
.start { border-top: 1px solid var(--border); padding-top: 20px; }
.form { display: grid; grid-template-columns: 1fr 1fr; gap: 10px; }
.span { grid-column: 1 / -1; }
.notice { background: var(--warn-soft); border: 1px solid var(--border); border-radius: 8px; padding: 10px 12px; font-size: 13px; }
@media (max-width: 520px) { .form { grid-template-columns: 1fr; } .drawer { padding: 16px 16px calc(24px + env(safe-area-inset-bottom)); border-left: 0; gap: 20px; } }
</style>
