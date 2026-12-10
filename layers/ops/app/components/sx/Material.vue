<script setup lang="ts">
// A sample of what a play produces, drawn the way it will appear (post, chat, email, card, ad,
// search result, listing, in-app notice, checklist). Placeholders are filled with sample values.
import type { Material } from '../../../../think/server/utils/plays'

const props = defineProps<{ material: Material; business: string }>()

const SAMPLE: Record<string, string> = {
  product: 'Black crepe abaya',
  city: 'Lagos',
  price: '₦35,000',
  name: 'Amaka',
  link: 'link.to/r/a1B2c3',
}
const fill = (s?: string, keepLink = false) =>
  (s ?? '').replace(/\{(\w+)\}/g, (all: string, k: string) => (k === 'business' ? props.business : keepLink && k === 'link' ? all : (SAMPLE[k] ?? all)))
const m = computed(() => ({
  ...props.material,
  title: fill(props.material.title),
  body: fill(props.material.body),
  before: fill(props.material.before),
  cta: fill(props.material.cta),
  items: (props.material.items ?? []).map((x) => fill(x)),
}))
</script>

<template>
  <figure class="mat">
    <figcaption><span class="badge">Sample</span> <span class="faint">{{ m.where }}</span></figcaption>

    <SxPostPreview v-if="m.kind === 'post'" :page="business" :caption="fill(props.material.body, true)" :hashtags="m.items" :image-label="SAMPLE.product" />

    <div v-else-if="m.kind === 'message'" class="chat">
      <div class="bubble">{{ m.body }}<span class="time">12:04</span></div>
    </div>

    <div v-else-if="m.kind === 'email'" class="email">
      <div class="meta"><b>{{ business }}</b><span class="faint">to {{ SAMPLE.name }}</span></div>
      <h3>{{ m.title }}</h3>
      <p>{{ m.body }}</p>
      <span v-if="m.cta" class="cta">{{ m.cta }}</span>
    </div>

    <div v-else-if="m.kind === 'card'" class="share">
      <div class="photo">{{ SAMPLE.product }}</div>
      <div class="share-body">
        <b>{{ m.title }}</b>
        <span class="muted">{{ m.body }}</span>
        <div class="qr-row"><span class="qr" aria-hidden="true" /><span class="faint">{{ m.cta }}</span></div>
      </div>
    </div>

    <div v-else-if="m.kind === 'ad'" class="ad">
      <div class="meta"><b>{{ business }}</b><span class="faint">Sponsored</span></div>
      <p>{{ m.body }}</p>
      <div class="photo">{{ SAMPLE.product }}</div>
      <div class="ad-foot"><b>{{ m.title }}</b><span class="cta">{{ m.cta }}</span></div>
    </div>

    <div v-else-if="m.kind === 'search'" class="serp">
      <span class="faint">{{ business.toLowerCase().replace(/\s+/g, '') }}.com › product</span>
      <span class="serp-title">{{ m.title }}</span>
      <span class="muted">{{ m.body }}</span>
    </div>

    <div v-else-if="m.kind === 'listing'" class="listing">
      <div class="before"><span class="faint">Before</span><s>{{ m.before }}</s></div>
      <div class="after"><span class="faint">After</span><b>{{ m.body }}</b></div>
      <ul><li v-for="it in m.items" :key="it">{{ it }}</li></ul>
    </div>

    <div v-else-if="m.kind === 'notice'" class="notice">
      <svg viewBox="0 0 24 24" aria-hidden="true"><path d="M12 3l8 3v6c0 5-3.5 8-8 9-4.5-1-8-4-8-9V6z" /></svg>
      <div><b>{{ m.title }}</b><p class="muted">{{ m.body }}</p></div>
    </div>

    <div v-else class="check">
      <b>{{ m.title }}</b>
      <span class="muted">{{ m.body }}</span>
      <ul><li v-for="it in m.items" :key="it"><span class="box" aria-hidden="true" />{{ it }}</li></ul>
    </div>
  </figure>
</template>

<style scoped>
.mat { margin: 0; display: grid; gap: 8px; }
figcaption { display: flex; gap: 8px; align-items: center; }
.chat { background: var(--surface-sunk); border-radius: 10px; padding: 16px; }
.bubble { position: relative; max-width: 88%; margin-left: auto; background: var(--accent-soft); border: 1px solid var(--border); border-radius: 12px 12px 2px 12px; padding: 10px 12px 18px; white-space: pre-wrap; font-size: 13.5px; }
.time { position: absolute; right: 10px; bottom: 4px; font-size: 11px; color: var(--text-muted); }
.email, .ad, .serp, .listing, .notice, .check, .share { background: var(--surface-raised); border: 1px solid var(--border); border-radius: 10px; padding: 14px 16px; display: grid; gap: 8px; font-size: 13.5px; }
.meta { display: flex; justify-content: space-between; gap: 8px; }
.cta { justify-self: start; background: var(--accent); color: var(--accent-ink); border-radius: 6px; padding: 6px 12px; font-weight: 550; font-size: 13px; }
.photo { display: grid; place-items: center; aspect-ratio: 16 / 9; background: var(--surface-sunk); border-radius: 8px; color: var(--text-muted); font-size: 13px; }
.ad-foot { display: flex; justify-content: space-between; align-items: center; gap: 8px; }
.share { grid-template-columns: 120px 1fr; align-items: stretch; }
.share .photo { aspect-ratio: 1; }
.share-body { display: grid; gap: 6px; align-content: start; }
.qr-row { display: flex; gap: 8px; align-items: center; }
.qr { width: 36px; height: 36px; border-radius: 4px; background: repeating-conic-gradient(var(--text-primary) 0 25%, var(--surface-raised) 0 50%) 0 0 / 9px 9px; }
.serp-title { color: var(--accent); font-size: 16px; }
.before, .after { display: grid; gap: 2px; }
.listing ul, .check ul { margin: 0; padding: 0; list-style: none; display: grid; gap: 6px; }
.listing li { color: var(--text-secondary); }
.notice { grid-template-columns: 28px 1fr; align-items: start; }
.notice svg { width: 24px; height: 24px; fill: none; stroke: var(--good); stroke-width: 1.8; }
.check li { display: flex; gap: 8px; align-items: center; }
.box { width: 14px; height: 14px; border: 1.5px solid var(--border-strong); border-radius: 4px; flex: none; }
</style>
