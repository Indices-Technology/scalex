<script setup lang="ts">
// Before vs during, per day, as two labelled bars on one scale. "Before" is muted gray, "During"
// is the data blue; each row is named, so the meaning never rests on color.
const props = defineProps<{ before: number; during: number; unit: string }>()
const max = computed(() => Math.max(props.before, props.during, 0.0001))
const w = (v: number) => (v ? `max(${(v / max.value) * 100}%, 3px)` : '0')
const f = (v: number) => (Math.round(v * 10) / 10).toLocaleString('en-GB')
const change = computed(() => (props.before ? Math.round(((props.during - props.before) / props.before) * 100) : null))
</script>

<template>
  <figure class="cmp" :aria-label="`${unit}: before ${f(before)}, during ${f(during)} per day`">
    <div class="r"><span class="k">Before</span><div class="t"><div class="b before" :style="{ width: w(before) }" /><span>{{ f(before) }}</span></div></div>
    <div class="r"><span class="k">During</span><div class="t"><div class="b" :style="{ width: w(during) }" /><span>{{ f(during) }}</span></div></div>
    <figcaption class="faint">
      {{ unit }} per day<template v-if="change !== null"> · {{ change >= 0 ? '+' : '' }}{{ change }}%</template>
    </figcaption>
  </figure>
</template>

<style scoped>
.cmp { margin: 0; display: grid; gap: 4px; min-width: 200px; }
.r { display: grid; grid-template-columns: 52px 1fr; gap: 8px; align-items: center; font-size: 12px; }
.k { color: var(--text-muted); }
.t { display: flex; align-items: center; gap: 6px; padding-right: 40px; min-width: 0; font-variant-numeric: tabular-nums; font-weight: 600; }
.b { height: 12px; border-radius: 0 4px 4px 0; background: var(--series-1); flex: none; }
.b.before { background: var(--chart-muted); }
</style>
