<script setup lang="ts">
// The app frame for /growth and /connect: sidebar with the business switcher and sections,
// a page header, and the shared design tokens (light and dark).
const props = defineProps<{
  businesses: { tenant: string; name: string; parent?: string | null }[]
  tenant?: string
  active: string
  badges?: Record<string, number>
  /** False for a store owner signed in with their Indices Account: no team-only links. */
  team?: boolean
}>()

const route = useRoute()
const router = useRouter()
const NAV = [
  { key: 'overview', label: 'Overview', icon: 'M3 13h4v8H3zM10 8h4v13h-4zM17 3h4v18h-4z' },
  { key: 'plays', label: 'Plays', icon: 'M5 4l14 8-14 8z' },
  { key: 'approvals', label: 'Approvals', icon: 'M4 12l5 5L20 6' },
  { key: 'experiments', label: 'Experiments', icon: 'M9 3h6M10 3v6l-5 10a1 1 0 0 0 1 2h12a1 1 0 0 0 1-2l-5-10V3' },
  { key: 'playbook', label: 'Playbook', icon: 'M4 5a2 2 0 0 1 2-2h13v16H6a2 2 0 0 0-2 2zM4 19V5' },
  { key: 'settings', label: 'Settings', icon: 'M12 15a3 3 0 1 0 0-6 3 3 0 0 0 0 6zM4 12h2M18 12h2M12 4v2M12 18v2' },
]
const to = (tab: string) => ({ path: '/growth', query: { ...(props.tenant && { b: props.tenant }), tab } })
// Markets with their stores grouped under them; businesses on their own stay single options.
const tree = computed(() =>
  props.businesses
    // A store owner sees only their store, so its market may not be in the list: then it stands alone.
    .filter((b) => !b.parent || !props.businesses.some((m) => m.tenant === b.parent))
    .map((b) => ({ ...b, stores: props.businesses.filter((s) => s.parent === b.tenant) })),
)
const pick = (e: Event) => {
  const b = (e.target as HTMLSelectElement).value
  router.push({ path: route.path, query: { ...route.query, b } })
}
const signOut = async () => {
  await $fetch('/api/auth/signout', { method: 'POST', body: {} })
  await navigateTo('/signin')
}
</script>

<template>
  <div class="sx">
    <aside class="side">
      <NuxtLink :to="to('overview')" class="brand" aria-label="ScaleX home">
        <span class="mark" aria-hidden="true">S</span>
        <span>ScaleX</span>
      </NuxtLink>

      <label v-if="businesses.length" class="biz">
        <span class="cap">Business</span>
        <select :value="tenant" aria-label="Business" @change="pick">
          <template v-for="b in tree" :key="b.tenant">
            <optgroup v-if="b.stores.length" :label="b.name">
              <option :value="b.tenant">{{ b.name }} (whole market)</option>
              <option v-for="s in b.stores" :key="s.tenant" :value="s.tenant">{{ s.name }}</option>
            </optgroup>
            <option v-else :value="b.tenant">{{ b.name }}</option>
          </template>
        </select>
      </label>

      <nav aria-label="Sections">
        <NuxtLink v-for="n in NAV" :key="n.key" :to="to(n.key)" class="nav" :class="{ on: active === n.key }" :aria-current="active === n.key ? 'page' : undefined">
          <svg viewBox="0 0 24 24" aria-hidden="true"><path :d="n.icon" /></svg>
          <span>{{ n.label }}</span>
          <span v-if="badges?.[n.key]" class="count">{{ badges[n.key] }}</span>
        </NuxtLink>
      </nav>

      <div class="foot">
        <button v-if="team === false" type="button" class="nav" @click="signOut">
          <svg viewBox="0 0 24 24" aria-hidden="true"><path d="M15 4h4v16h-4M10 8l-4 4 4 4M6 12h10" /></svg>
          <span>Sign out</span>
        </button>
        <NuxtLink v-if="team !== false" :to="{ path: '/connect', query: tenant ? { b: tenant } : {} }" class="nav" :class="{ on: active === 'connect' }">
          <svg viewBox="0 0 24 24" aria-hidden="true"><path d="M10 14a4 4 0 0 0 6 0l3-3a4 4 0 0 0-6-6l-1 1M14 10a4 4 0 0 0-6 0l-3 3a4 4 0 0 0 6 6l1-1" /></svg>
          <span>Connect a business</span>
        </NuxtLink>
        <NuxtLink v-if="team !== false" to="/dashboard" class="nav">
          <svg viewBox="0 0 24 24" aria-hidden="true"><path d="M11 4a7 7 0 1 0 0 14 7 7 0 0 0 0-14zM20 20l-4-4" /></svg>
          <span>Search and AI</span>
        </NuxtLink>
      </div>
    </aside>

    <div class="main">
      <header class="top">
        <div class="titles"><slot name="title" /></div>
        <div class="actions"><slot name="actions" /></div>
      </header>
      <slot />
    </div>
  </div>
</template>

<style>
:root {
  color-scheme: light;
  --surface: #f5f5f3; --surface-1: #ffffff; --surface-raised: #ffffff; --surface-sunk: #efefec;
  --text-primary: #111110; --text-secondary: #55544f; --text-muted: #7a7972;
  --border: #e6e5e0; --border-strong: #cfcec7;
  --series-1: #2a78d6; --emphasis: #f47230; --chart-muted: #c9c8c1;
  --accent: #2a78d6; --accent-ink: #ffffff; --accent-soft: #e8f1fc;
  --good: #0a7a2f; --critical: #b42318; --warn-soft: #fff4e5;
  --side: #fbfbfa;
  --shadow: 0 1px 2px rgb(16 16 15 / 0.04), 0 4px 16px rgb(16 16 15 / 0.05);
}
@media (prefers-color-scheme: dark) {
  :root:where(:not([data-theme='light'])) {
    color-scheme: dark;
    --surface: #0f0f0e; --surface-1: #181817; --surface-raised: #202020; --surface-sunk: #141413;
    --text-primary: #f0efec; --text-secondary: #c3c2b7; --text-muted: #9a998f;
    --border: #2b2b29; --border-strong: #45443f;
    --series-1: #3987e5; --emphasis: #e76624; --chart-muted: #4a4945;
    --accent: #3987e5; --accent-ink: #ffffff; --accent-soft: #16263a;
    --good: #3fbf6a; --critical: #f97066; --warn-soft: #2e2416;
    --side: #131312;
    --shadow: 0 1px 2px rgb(0 0 0 / 0.3), 0 4px 16px rgb(0 0 0 / 0.25);
  }
}
:root[data-theme='dark'] {
  color-scheme: dark;
  --surface: #0f0f0e; --surface-1: #181817; --surface-raised: #202020; --surface-sunk: #141413;
  --text-primary: #f0efec; --text-secondary: #c3c2b7; --text-muted: #9a998f;
  --border: #2b2b29; --border-strong: #45443f;
  --series-1: #3987e5; --emphasis: #e76624; --chart-muted: #4a4945;
  --accent: #3987e5; --accent-ink: #ffffff; --accent-soft: #16263a;
  --good: #3fbf6a; --critical: #f97066; --warn-soft: #2e2416;
  --side: #131312;
  --shadow: 0 1px 2px rgb(0 0 0 / 0.3), 0 4px 16px rgb(0 0 0 / 0.25);
}
body { margin: 0; background: var(--surface); color: var(--text-primary); font: 14px/1.5 ui-sans-serif, system-ui, -apple-system, 'Segoe UI', Roboto, sans-serif; -webkit-font-smoothing: antialiased; }

/* Shared building blocks for every ScaleX page. */
.sx h1 { margin: 0; font-size: 22px; font-weight: 650; letter-spacing: -0.01em; }
.sx h2 { margin: 0; font-size: 15px; font-weight: 600; }
.sx h3 { margin: 0; font-size: 14px; font-weight: 600; }
.sx p { margin: 0; }
.sx a { color: inherit; }
.sx .muted { color: var(--text-secondary); font-size: 13px; }
.sx .faint { color: var(--text-muted); font-size: 12px; }
.sx .err { color: var(--critical); }
.sx .panel { background: var(--surface-1); border: 1px solid var(--border); border-radius: 12px; padding: 20px; box-shadow: var(--shadow); min-width: 0; }
.sx .panel-head { display: flex; justify-content: space-between; align-items: baseline; gap: 12px; flex-wrap: wrap; margin-bottom: 14px; }
.sx .grid { display: grid; gap: 16px; }
.sx .cols-2 { display: grid; gap: 16px; grid-template-columns: repeat(auto-fit, minmax(360px, 1fr)); }
.sx .btn { display: inline-flex; align-items: center; gap: 6px; font: inherit; font-weight: 550; padding: 8px 14px; border-radius: 8px; border: 1px solid var(--border-strong); background: var(--surface-raised); color: var(--text-primary); cursor: pointer; text-decoration: none; white-space: nowrap; }
.sx .btn:hover { border-color: var(--text-muted); }
.sx .btn.primary { background: var(--accent); border-color: var(--accent); color: var(--accent-ink); }
.sx .btn.primary:hover { filter: brightness(1.06); }
.sx .btn.ghost { background: transparent; border-color: transparent; color: var(--text-secondary); }
.sx .btn.ghost:hover { background: var(--surface-sunk); }
.sx .btn.sm { padding: 5px 10px; font-size: 13px; }
.sx .btn:disabled { opacity: 0.55; cursor: default; }
.sx .btn:focus-visible, .sx select:focus-visible, .sx input:focus-visible, .sx textarea:focus-visible, .sx .nav:focus-visible { outline: 2px solid var(--accent); outline-offset: 2px; }
.sx select, .sx input, .sx textarea { font: inherit; padding: 8px 10px; border-radius: 8px; border: 1px solid var(--border-strong); background: var(--surface-raised); color: var(--text-primary); min-width: 0; }
.sx textarea { width: 100%; box-sizing: border-box; resize: vertical; }
.sx .field { display: grid; gap: 5px; font-size: 13px; color: var(--text-secondary); font-weight: 500; }
.sx .badge { display: inline-flex; align-items: center; gap: 4px; font-size: 12px; font-weight: 550; padding: 2px 8px; border-radius: 999px; border: 1px solid var(--border-strong); color: var(--text-secondary); white-space: nowrap; }
.sx .badge.ready { border-color: var(--accent); color: var(--accent); background: var(--accent-soft); }
.sx .badge.good { border-color: var(--good); color: var(--good); }
.sx .badge.bad { border-color: var(--critical); color: var(--critical); }
.sx .badge.hot { border-color: var(--emphasis); color: var(--text-primary); background: var(--warn-soft); }
.sx table { width: 100%; border-collapse: collapse; font-size: 13px; font-variant-numeric: tabular-nums; }
.sx th { text-align: left; font-weight: 550; color: var(--text-muted); font-size: 12px; padding: 8px 10px; border-bottom: 1px solid var(--border); white-space: nowrap; }
.sx td { padding: 10px; border-bottom: 1px solid var(--border); vertical-align: top; }
.sx tr:last-child td { border-bottom: 0; }
.sx .r { text-align: right; }
.sx .scroll { overflow-x: auto; }
.sx .row { display: flex; gap: 8px; align-items: center; flex-wrap: wrap; }
.sx .spread { justify-content: space-between; }
.sx .empty { text-align: center; padding: 28px 16px; color: var(--text-secondary); }
.sx .empty b { display: block; color: var(--text-primary); font-size: 15px; margin-bottom: 4px; }
.sx code, .sx pre { font-family: ui-monospace, 'SF Mono', Consolas, monospace; font-size: 12.5px; }
.sx code { background: var(--surface-sunk); padding: 1px 5px; border-radius: 4px; }
</style>

<style scoped>
.sx { display: grid; grid-template-columns: 236px 1fr; min-height: 100vh; }
.side { position: sticky; top: 0; height: 100vh; box-sizing: border-box; display: flex; flex-direction: column; gap: 18px; padding: 18px 12px; background: var(--side); border-right: 1px solid var(--border); }
.brand { display: flex; align-items: center; gap: 10px; padding: 2px 8px; font-weight: 700; font-size: 16px; text-decoration: none; letter-spacing: -0.01em; }
.mark { display: grid; place-items: center; width: 28px; height: 28px; border-radius: 8px; background: var(--text-primary); color: var(--surface-1); font-size: 15px; }
.biz { display: grid; gap: 4px; padding: 0 8px; }
.cap { font-size: 12px; color: var(--text-muted); font-weight: 500; }
.biz select { width: 100%; }
nav { display: grid; gap: 2px; }
.nav { display: flex; align-items: center; gap: 10px; padding: 8px 10px; border-radius: 8px; color: var(--text-secondary); text-decoration: none; font-weight: 500; }
.nav:hover { background: var(--surface-sunk); color: var(--text-primary); }
.nav.on { background: var(--surface-1); color: var(--text-primary); box-shadow: inset 0 0 0 1px var(--border); }
.nav svg { width: 17px; height: 17px; fill: none; stroke: currentColor; stroke-width: 1.8; stroke-linecap: round; stroke-linejoin: round; flex: none; }
.count { margin-left: auto; min-width: 20px; text-align: center; font-size: 12px; font-weight: 600; padding: 0 6px; border-radius: 999px; background: var(--emphasis); color: #fff; }
button.nav { background: none; border: 0; font: inherit; cursor: pointer; text-align: left; }
.foot { margin-top: auto; display: grid; gap: 2px; border-top: 1px solid var(--border); padding-top: 12px; }
.main { min-width: 0; padding: 28px 32px 64px; max-width: 1240px; box-sizing: border-box; width: 100%; }
.top { display: flex; justify-content: space-between; align-items: flex-start; gap: 16px; flex-wrap: wrap; margin-bottom: 24px; }
.titles { display: grid; gap: 4px; }
.actions { display: flex; gap: 8px; flex-wrap: wrap; align-items: center; }
@media (max-width: 860px) {
  .sx { grid-template-columns: 1fr; }
  .side { position: static; height: auto; flex-direction: row; flex-wrap: wrap; align-items: center; gap: 10px; padding: 10px 12px; border-right: 0; border-bottom: 1px solid var(--border); }
  nav, .foot { display: flex; overflow-x: auto; gap: 4px; width: 100%; border: 0; padding: 0; margin: 0; }
  .nav { white-space: nowrap; }
  .biz { padding: 0; margin-left: auto; }
  .cap { display: none; }
  .main { padding: 20px 16px 48px; }
}
</style>
