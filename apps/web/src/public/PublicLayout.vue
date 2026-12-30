<script setup lang="ts">
import {
  BedDouble, Car, FileText, Lock, MapPin, MapPinned, Menu, MessageCircle, Route, TicketCheck, UserRound, X,
} from '@lucide/vue';
import { onBeforeUnmount, ref, watch } from 'vue';
import { useI18n } from 'vue-i18n';
import { useRoute } from 'vue-router';
import LangSwitch from '../components/LangSwitch.vue';
import { api } from '../api';
import { useAsync } from '../utils';
import './public.css';

const { t } = useI18n();
const route = useRoute();
const { data: config } = useAsync(() => api.get<{ whatsappNumber: string }>('/public/config'));

const links = [
  { to: '/circuits', key: 'circuits', icon: Route },
  { to: '/hebergements', key: 'stays', icon: BedDouble },
  { to: '/transports', key: 'vehicles', icon: Car },
  { to: '/carte', key: 'map', icon: MapPinned },
  { to: '/suivi', key: 'track', icon: TicketCheck },
];
const mainLinks = links.slice(0, 3);

const scrolled = ref(window.scrollY > 4);
const menuOpen = ref(false);
const onScroll = () => (scrolled.value = window.scrollY > 4);
const onKey = (e: KeyboardEvent) => {
  if (e.key === 'Escape') menuOpen.value = false;
};
window.addEventListener('scroll', onScroll, { passive: true });
window.addEventListener('keydown', onKey);
onBeforeUnmount(() => {
  window.removeEventListener('scroll', onScroll);
  window.removeEventListener('keydown', onKey);
  document.body.classList.remove('no-scroll');
});

watch(() => route.fullPath, () => (menuOpen.value = false));
watch(menuOpen, (open) => document.body.classList.toggle('no-scroll', open));
</script>

<template>
  <div class="public">
    <header class="topbar" :class="{ scrolled }">
      <div class="container bar">
        <div class="bar-left">
          <button type="button" class="icon-btn" :aria-label="t('nav.menu')" :aria-expanded="menuOpen" @click="menuOpen = true">
            <Menu :size="24" aria-hidden="true" />
          </button>
          <nav class="main-links" :aria-label="t('nav.menu')">
            <RouterLink v-for="link in mainLinks" :key="link.to" :to="link.to">{{ t(`nav.${link.key}`) }}</RouterLink>
          </nav>
        </div>

        <RouterLink to="/" class="brand">
          <img src="/favicon.svg" alt="" width="34" height="34" />
          <span>Ndao Voyage</span>
        </RouterLink>

        <div class="bar-right">
          <LangSwitch />
          <a
            v-if="config"
            class="icon-btn hide-sm"
            :href="`https://wa.me/${config.whatsappNumber}`"
            target="_blank"
            rel="noopener"
            :aria-label="t('footer.contact')"
            :title="t('footer.contact')"
          >
            <MessageCircle :size="22" aria-hidden="true" />
          </a>
          <RouterLink to="/suivi" class="icon-btn hide-sm" :aria-label="t('nav.track')" :title="t('nav.track')">
            <UserRound :size="22" aria-hidden="true" />
          </RouterLink>
          <RouterLink to="/devis" class="btn gold cta">{{ t('nav.quoteCta') }}</RouterLink>
        </div>
      </div>
    </header>

    <Transition name="drawer">
      <div v-if="menuOpen" class="drawer-wrap">
        <div class="drawer-backdrop" @click="menuOpen = false" />
        <aside class="drawer" role="dialog" aria-modal="true" :aria-label="t('nav.menu')">
          <div class="drawer-head">
            <RouterLink to="/" class="brand">
              <img src="/favicon.svg" alt="" width="30" height="30" /><span>Ndao Voyage</span>
            </RouterLink>
            <button type="button" class="icon-btn" :aria-label="t('nav.close')" @click="menuOpen = false">
              <X :size="24" aria-hidden="true" />
            </button>
          </div>
          <nav>
            <RouterLink v-for="link in links" :key="link.to" :to="link.to">
              <component :is="link.icon" :size="20" aria-hidden="true" />{{ t(`nav.${link.key}`) }}
            </RouterLink>
            <RouterLink to="/conditions"><FileText :size="20" aria-hidden="true" />{{ t('footer.terms') }}</RouterLink>
          </nav>
          <RouterLink to="/devis" class="btn gold block">{{ t('nav.quoteCta') }}</RouterLink>
          <a
            v-if="config"
            class="btn ghost block"
            :href="`https://wa.me/${config.whatsappNumber}`"
            target="_blank"
            rel="noopener"
          >
            <MessageCircle :size="18" aria-hidden="true" />{{ t('footer.contact') }}
          </a>
        </aside>
      </div>
    </Transition>

    <main>
      <RouterView v-slot="{ Component }">
        <div :key="$route.path" class="page">
          <component :is="Component" />
        </div>
      </RouterView>
    </main>
    <footer class="site">
      <div class="container row between">
        <div>
          <span class="brand">Ndao Voyage</span>
          <div class="small"><MapPin :size="14" aria-hidden="true" /> {{ t('footer.tagline') }}</div>
        </div>
        <div class="row">
          <a v-if="config" :href="`https://wa.me/${config.whatsappNumber}`" target="_blank" rel="noopener">
            <MessageCircle :size="16" aria-hidden="true" />{{ t('footer.contact') }}
          </a>
          <RouterLink to="/conditions"><FileText :size="15" aria-hidden="true" />{{ t('footer.terms') }}</RouterLink>
          <RouterLink to="/admin"><Lock :size="15" aria-hidden="true" />{{ t('footer.admin') }}</RouterLink>
        </div>
      </div>
      <div class="container credit small">
        {{ t('footer.photo') }}
        <a href="https://commons.wikimedia.org/wiki/File:Sunset_on_the_Avenue_of_the_Baobabs.jpg" target="_blank" rel="noopener">
          Gavinevans, CC BY-SA 3.0
        </a>
      </div>
    </footer>
  </div>
</template>
