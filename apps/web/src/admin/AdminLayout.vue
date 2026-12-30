<script setup lang="ts">
import {
  CircleAlert,
  CircleCheck,
  CircleHelp,
  ExternalLink,
  LogOut,
  Menu,
  PanelLeftClose,
  PanelLeftOpen,
  TriangleAlert,
} from '@lucide/vue';
import { computed, ref, watch } from 'vue';
import { useI18n } from 'vue-i18n';
import { useRoute, useRouter } from 'vue-router';
import { api, auth } from '../api';
import LangSwitch from '../components/LangSwitch.vue';
import Modal from '../components/Modal.vue';
import './admin.css';
import { initials, sectionIcons } from './icons';
import { clearStats, refreshStats, stats } from './stats';
import { ui } from './ui';

const { t } = useI18n();
const route = useRoute();
const router = useRouter();

if (!auth.me) api.get('/auth/me').then((me) => (auth.me = me)).catch(() => undefined);

const groups = computed(() =>
  [
    { key: 'pilot', items: ['dashboard', 'reservations', 'calendar', 'reviews'] },
    { key: 'fleet', items: ['vehicles', 'drivers'] },
    { key: 'catalog', items: ['accommodations', 'circuits', 'options'] },
    { key: 'territory', items: ['cities', 'road-segments'] },
    { key: 'system', items: auth.me?.role === 'SUPER_ADMIN' ? ['settings', 'admins'] : ['settings'] },
  ].filter((group) => group.items.length),
);
const current = computed(() => route.path.split('/')[2] || 'dashboard');

const mini = ref(localStorage.getItem('nv.admin.mini') === '1');
watch(mini, (value) => localStorage.setItem('nv.admin.mini', value ? '1' : '0'));
const drawer = ref(false);
watch(
  () => route.path,
  () => {
    drawer.value = false;
    void refreshStats();
  },
  { immediate: true },
);

const vTopLayer = { mounted: (el: HTMLElement) => el.showPopover?.() };

async function logout() {
  // Quitter la page avant d'effacer le jeton : les listes en dépendent et se rechargeraient.
  await router.push('/admin/login');
  auth.logout();
  clearStats();
}
</script>

<template>
  <div class="admin" :class="{ mini, drawer }" @keydown.esc="drawer = false">
    <aside class="sidebar">
      <RouterLink to="/admin" class="logo">
        <img src="/favicon.svg" alt="" width="36" height="36" />
        <span class="label">Ndao Voyage</span>
      </RouterLink>
      <nav :aria-label="t('admin.title')">
        <div v-for="group in groups" :key="group.key" class="group">
          <p class="group-title label">{{ t(`admin.group.${group.key}`) }}</p>
          <RouterLink
            v-for="s in group.items"
            :key="s"
            :to="s === 'dashboard' ? '/admin' : `/admin/${s}`"
            :class="{ active: current === s }"
            :title="mini ? t(`admin.nav.${s}`) : undefined"
          >
            <component :is="sectionIcons[s]" :size="19" aria-hidden="true" />
            <span class="label">{{ t(`admin.nav.${s}`) }}</span>
            <span v-if="s === 'reservations' && stats.data?.pendingRequests" class="count">
              {{ stats.data.pendingRequests }}
            </span>
          </RouterLink>
        </div>
      </nav>
    </aside>
    <div class="scrim" @click="drawer = false" />

    <div class="workspace">
      <div class="appbar">
        <button type="button" class="icon-btn only-mobile" :aria-label="t('admin.menu.open')" @click="drawer = true">
          <Menu :size="20" />
        </button>
        <button
          type="button"
          class="icon-btn only-desktop"
          :aria-label="t('admin.menu.collapse')"
          :title="t('admin.menu.collapse')"
          :aria-pressed="mini"
          @click="mini = !mini"
        >
          <component :is="mini ? PanelLeftOpen : PanelLeftClose" :size="20" />
        </button>
        <span class="crumb">
          <component :is="sectionIcons[current]" :size="17" aria-hidden="true" />
          {{ t(`admin.nav.${current}`) }}
        </span>
        <span class="grow" />
        <LangSwitch />
        <RouterLink to="/" class="icon-btn" :aria-label="t('admin.site')" :title="t('admin.site')">
          <ExternalLink :size="19" />
        </RouterLink>
        <div v-if="auth.me" class="user">
          <span class="avatar">{{ initials(auth.me.fullName) }}</span>
          <span class="who">
            <strong>{{ auth.me.fullName }}</strong>
            <small>{{ t(`enum.role.v${auth.me.role}`) }}</small>
          </span>
        </div>
        <button type="button" class="icon-btn danger" :aria-label="t('admin.logout')" :title="t('admin.logout')" @click="logout">
          <LogOut :size="19" />
        </button>
      </div>

      <main>
        <RouterView v-slot="{ Component }">
          <div :key="$route.path" class="page">
            <component :is="Component" />
          </div>
        </RouterView>
      </main>
    </div>

    <Modal v-if="ui.question" :title="ui.question.title" narrow @close="ui.answer(false)">
      <div class="confirm">
        <span class="confirm-icon" :class="{ danger: ui.question.danger }">
          <component :is="ui.question.danger ? TriangleAlert : CircleHelp" :size="30" aria-hidden="true" />
        </span>
        <p>{{ ui.question.message }}</p>
      </div>
      <div class="row" style="justify-content: center">
        <button class="btn ghost" @click="ui.answer(false)">{{ ui.question.labels?.cancel ?? t('common.cancel') }}</button>
        <button class="btn" :class="{ danger: ui.question.danger }" @click="ui.answer(true)">{{ ui.question.labels?.ok ?? t('common.confirm') }}</button>
      </div>
    </Modal>
    <div v-if="ui.toast" :key="ui.toast.message" v-top-layer popover="manual" class="toast" :class="{ error: ui.toast.error }" role="status">
      <component :is="ui.toast.error ? CircleAlert : CircleCheck" :size="20" aria-hidden="true" />
      {{ ui.toast.message }}
    </div>
  </div>
</template>
