<script setup lang="ts">
import { BedDouble, Car, Lock, MapPin, MapPinned, MessageCircle, Route, TicketCheck } from '@lucide/vue';
import { onBeforeUnmount, ref } from 'vue';
import { useI18n } from 'vue-i18n';
import LangSwitch from '../components/LangSwitch.vue';
import { api } from '../api';
import { useAsync } from '../utils';
import './public.css';

const { t } = useI18n();
const { data: config } = useAsync(() => api.get<{ whatsappNumber: string }>('/public/config'));

const links = [
  { to: '/circuits', key: 'circuits', icon: Route },
  { to: '/hebergements', key: 'stays', icon: BedDouble },
  { to: '/transports', key: 'vehicles', icon: Car },
  { to: '/carte', key: 'map', icon: MapPinned },
  { to: '/suivi', key: 'track', icon: TicketCheck },
];

const scrolled = ref(window.scrollY > 4);
const onScroll = () => (scrolled.value = window.scrollY > 4);
window.addEventListener('scroll', onScroll, { passive: true });
onBeforeUnmount(() => window.removeEventListener('scroll', onScroll));
</script>

<template>
  <div class="public">
    <header class="topbar" :class="{ scrolled }">
      <div class="container">
        <RouterLink to="/" class="brand">
          <img src="/favicon.svg" alt="" width="32" height="32" />
          Ndao Voyage
        </RouterLink>
        <nav class="tabs" :aria-label="t('nav.menu')">
          <RouterLink v-for="link in links" :key="link.to" :to="link.to">
            <component :is="link.icon" :size="18" aria-hidden="true" />
            {{ t(`nav.${link.key}`) }}
          </RouterLink>
        </nav>
        <LangSwitch />
      </div>
    </header>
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
          <RouterLink to="/admin"><Lock :size="15" aria-hidden="true" />{{ t('footer.admin') }}</RouterLink>
        </div>
      </div>
    </footer>
  </div>
</template>
