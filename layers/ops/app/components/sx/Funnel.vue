<script setup lang="ts">
// One actor's funnel as horizontal bars (people who ever reached each stage), with the step rate
// between stages against its healthy rate. The constraint stage is orange AND labelled "Stuck here",
// so it never rests on color alone. Hover or focus a row for the numbers.
import type { ActorFunnel } from '../../../../outcomes/server/utils/funnel'

const props = defineProps<{ actor: ActorFunnel; days: number; stuckStage?: string | null }>()

const max = computed(() => Math.max(1, ...props.actor.stages.map((s) => s.ever)))
const width = (n: number) => (n ? `max(${(n / max.value) * 100}%, 3px)` : '0')
const n = (v: number) => v.toLocaleString('en-GB')
const pct = (r: number | null | undefined) => (r === null || r === undefined ? '-' : `${(Math.round(r * 1000) / 10).toLocaleString('en-GB')}%`)
const hover = ref<number | null>(null)
</script>

<template>
  <figure class="funnel" :aria-label="`${actor.label} funnel`">
    <div v-for="(s, i) in actor.stages" :key="s.name">
      <div v-if="i" class="step">
        <svg viewBox="0 0 12 12" aria-hidden="true"><path d="M6 1v9M2 6l4 4 4-4" /></svg>
        <span>
          <b>{{ pct(actor.steps[i - 1]!.ever.rate) }}</b> moved on
          <span class="faint">· healthy {{ pct(actor.steps[i - 1]!.expect) }}</span>
          <span v-if="actor.steps[i - 1]!.ever.rate !== null && actor.steps[i - 1]!.ever.rate! < actor.steps[i - 1]!.expect" class="faint"> · below</span>
        </span>
      </div>
      <div
        class="stage"
        :class="{ stuck: stuckStage === s.name }"
        tabindex="0"
        @mouseenter="hover = i"
        @mouseleave="hover = null"
        @focus="hover = i"
        @blur="hover = null"
      >
        <div class="label">
          <span>{{ s.label }}</span>
          <span v-if="stuckStage === s.name" class="badge hot">Stuck here</span>
        </div>
        <div class="track">
          <div class="bar" :style="{ width: width(s.ever) }" />
          <span class="value">{{ n(s.ever) }}</span>
        </div>
        <div v-if="hover === i" class="tip" role="tooltip">
          <b>{{ s.label }}</b>
          <div>{{ n(s.ever) }} ever · {{ n(s.inWindow) }} new in {{ days }} days</div>
          <div v-if="i">Step, all time: {{ pct(actor.steps[i - 1]!.ever.rate) }} ({{ n(actor.steps[i - 1]!.ever.to) }} of {{ n(actor.steps[i - 1]!.ever.from) }})</div>
          <div v-if="i">Step, last {{ days }} days: {{ pct(actor.steps[i - 1]!.window.rate) }} ({{ n(actor.steps[i - 1]!.window.to) }} of {{ n(actor.steps[i - 1]!.window.from) }})</div>
        </div>
      </div>
    </div>
  </figure>
</template>

<style scoped>
.funnel { margin: 0; display: grid; gap: 2px; }
.stage { position: relative; display: grid; grid-template-columns: minmax(110px, 34%) 1fr; gap: 12px; align-items: center; padding: 6px 8px; border-radius: 8px; outline: none; }
.stage:hover, .stage:focus-visible { background: var(--surface-sunk); }
.label { display: flex; flex-direction: column; align-items: flex-start; gap: 3px; font-weight: 500; font-size: 13px; }
.track { display: flex; align-items: center; gap: 8px; min-width: 0; padding-right: 52px; }
.bar { height: 18px; background: var(--series-1); border-radius: 0 4px 4px 0; flex: none; }
.stuck .bar { background: var(--emphasis); }
.value { font-variant-numeric: tabular-nums; font-weight: 600; font-size: 13px; }
.step { display: flex; align-items: center; gap: 6px; padding: 0 8px 0 calc(34% + 20px); font-size: 12px; color: var(--text-secondary); }
.step svg { width: 11px; height: 11px; fill: none; stroke: var(--text-muted); stroke-width: 1.5; flex: none; }
.tip { position: absolute; z-index: 5; left: 34%; top: calc(100% + 2px); background: var(--surface-raised); border: 1px solid var(--border); border-radius: 8px; padding: 8px 10px; font-size: 12px; box-shadow: var(--shadow); white-space: nowrap; pointer-events: none; display: grid; gap: 2px; }
</style>
