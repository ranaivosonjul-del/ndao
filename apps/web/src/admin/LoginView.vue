<script setup lang="ts">
import { CalendarCheck, LoaderCircle, Lock, Mail, MessageCircle, Route } from '@lucide/vue';
import { reactive, ref } from 'vue';
import { useI18n } from 'vue-i18n';
import { useRoute, useRouter } from 'vue-router';
import { api, ApiError, auth } from '../api';
import LangSwitch from '../components/LangSwitch.vue';
import PasswordInput from '../components/PasswordInput.vue';
import './admin.css';

const { t } = useI18n();
const route = useRoute();
const router = useRouter();
const form = reactive({ email: '', password: '' });
const error = ref<Error | null>(null);
const busy = ref(false);
const attempt = ref(0);

async function submit() {
  busy.value = true;
  error.value = null;
  try {
    const { token, admin } = await api.post('/auth/login', form);
    auth.login(token, admin);
    const target = String(route.query.redirect ?? '/admin');
    await router.push(target.startsWith('/admin') ? target : '/admin');
  } catch (e) {
    error.value = e as Error;
    attempt.value++;
  } finally {
    busy.value = false;
  }
}
</script>

<template>
  <div class="login">
    <section class="login-art">
      <RouterLink to="/" class="logo"><img src="/favicon.svg" alt="" width="44" height="44" />Ndao Voyage</RouterLink>
      <div>
        <h2>{{ t('admin.welcome') }}</h2>
        <ul>
          <li><CalendarCheck :size="20" aria-hidden="true" />{{ t('admin.nav.reservations') }}</li>
          <li><Route :size="20" aria-hidden="true" />{{ t('admin.nav.circuits') }}</li>
          <li><MessageCircle :size="20" aria-hidden="true" />WhatsApp</li>
        </ul>
      </div>
      <svg viewBox="0 0 400 180" preserveAspectRatio="xMidYMax slice" aria-hidden="true">
        <circle class="sun" cx="300" cy="50" r="24" />
        <path class="far" d="M0 180V120l80-48 60 40 70-62 90 80 40-24 60 34v40z" />
        <path class="near" d="M0 180v-30l70-28 90 42 70-30 90 34 80-22v34z" />
      </svg>
    </section>

    <section class="login-panel">
      <form :key="attempt" class="card stack" :class="{ shake: attempt }" @submit.prevent="submit">
        <div class="row between">
          <h1>{{ t('admin.login') }}</h1>
          <LangSwitch />
        </div>
        <p class="muted">{{ t('admin.title') }} — Ndao Voyage</p>
        <label class="field">
          {{ t('admin.email') }}
          <span class="with-icon">
            <Mail :size="18" aria-hidden="true" />
            <input v-model="form.email" type="email" required autocomplete="username" />
          </span>
        </label>
        <label class="field">
          {{ t('admin.password') }}
          <span class="with-icon">
            <Lock :size="18" aria-hidden="true" />
            <PasswordInput v-model="form.password" required autocomplete="current-password" />
          </span>
        </label>
        <p v-if="error" class="notice danger" role="alert">
          {{ error instanceof ApiError && error.status === 401 ? t('admin.badCredentials') : error.message }}
        </p>
        <button class="btn block" :disabled="busy">
          <LoaderCircle v-if="busy" class="spin" :size="18" aria-hidden="true" />
          {{ t('admin.signIn') }}
        </button>
      </form>
    </section>
  </div>
</template>
