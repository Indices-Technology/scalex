<script setup lang="ts">
// Sign in with an Indices Account. Store owners land on their own store; the team sees everything.
useHead({ title: 'Sign in · ScaleX', meta: [{ name: 'robots', content: 'noindex' }] })
const route = useRoute()
const next = computed(() => (typeof route.query.next === 'string' ? route.query.next : '/growth'))
const error = computed(() => (typeof route.query.error === 'string' ? route.query.error : ''))
</script>

<template>
  <main class="signin">
    <div class="card">
      <span class="mark" aria-hidden="true">S</span>
      <h1>ScaleX</h1>
      <p>Grow your store. Sign in with the account you use on your market.</p>
      <p v-if="error" class="err" role="alert">{{ error }}</p>
      <a class="btn" :href="`/api/auth/signin?next=${encodeURIComponent(next)}`">Sign in with Indices Account</a>
    </div>
  </main>
</template>

<style scoped>
.signin { min-height: 100vh; display: grid; place-items: center; padding: 24px; background: #f5f5f3; color: #111110; font-family: system-ui, sans-serif; }
.card { width: 100%; max-width: 360px; display: grid; gap: 12px; justify-items: start; background: #fff; border: 1px solid #e6e5e0; border-radius: 12px; padding: 28px; }
.mark { width: 32px; height: 32px; border-radius: 8px; display: grid; place-items: center; background: #2a78d6; color: #fff; font-weight: 700; }
h1 { margin: 0; font-size: 22px; font-weight: 650; }
p { margin: 0; color: #55544f; line-height: 1.5; }
.err { color: #b42318; }
.btn { margin-top: 8px; padding: 10px 14px; border-radius: 8px; background: #2a78d6; color: #fff; text-decoration: none; font-weight: 600; }
.btn:focus-visible { outline: 2px solid #2a78d6; outline-offset: 2px; }
@media (prefers-color-scheme: dark) {
  .signin { background: #0f0f0e; color: #f0efec; }
  .card { background: #181817; border-color: #2a2a28; }
  p { color: #c3c2b7; }
  .err { color: #f97066; }
}
</style>
