<script setup lang="ts">
// How a post will look on a Facebook Page: page name, caption with the link, hashtags, photo.
// {link} shows as the tracked link the business mints when it publishes.
const props = defineProps<{
  page: string
  caption: string
  imageUrl?: string
  hashtags?: string[]
  imageLabel?: string
}>()

const parts = computed(() => props.caption.split('{link}'))
const tags = computed(() => (props.hashtags ?? []).map((t) => '#' + t.replace(/^#+/, '')).join(' '))
</script>

<template>
  <article class="fb" aria-label="Post preview">
    <header>
      <span class="avatar" aria-hidden="true">{{ page.slice(0, 1).toUpperCase() }}</span>
      <div>
        <b>{{ page }}</b>
        <div class="faint">Just now · Public</div>
      </div>
    </header>
    <p class="text">
      <template v-for="(p, i) in parts" :key="i"><span>{{ p }}</span><span v-if="i < parts.length - 1" class="link">tracked link</span></template>
    </p>
    <p v-if="tags" class="tags">{{ tags }}</p>
    <img v-if="imageUrl" :src="imageUrl" alt="" loading="lazy">
    <div v-else class="ph" aria-hidden="true">{{ imageLabel ?? 'Product photo' }}</div>
    <footer>
      <span>Like</span><span>Comment</span><span>Share</span>
    </footer>
  </article>
</template>

<style scoped>
.fb { background: var(--surface-raised); border: 1px solid var(--border); border-radius: 10px; overflow: hidden; font-size: 13.5px; max-width: 460px; }
header { display: flex; gap: 10px; align-items: center; padding: 12px 14px 6px; }
.avatar { width: 34px; height: 34px; border-radius: 50%; display: grid; place-items: center; background: var(--text-primary); color: var(--surface-1); font-weight: 700; }
.text { padding: 4px 14px 6px; white-space: pre-wrap; overflow-wrap: anywhere; }
.link { color: var(--accent); font-weight: 500; text-decoration: underline; text-underline-offset: 2px; }
.tags { padding: 0 14px 10px; color: var(--accent); }
img, .ph { display: block; width: 100%; aspect-ratio: 1; object-fit: cover; background: var(--surface-sunk); }
.ph { display: grid; place-items: center; color: var(--text-muted); font-size: 13px; aspect-ratio: 16 / 10; }
footer { display: flex; justify-content: space-around; padding: 8px; border-top: 1px solid var(--border); color: var(--text-muted); font-size: 12.5px; font-weight: 500; }
</style>
