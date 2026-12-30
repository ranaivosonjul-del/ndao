<script setup lang="ts">
import {
  ArrowRight, Banknote, Calculator, CalendarDays, Car, Compass, Flag, Landmark, MapPin, MessageCircle,
  Route, Search, ShieldCheck, Smartphone, Star, Users, Wallet,
} from '@lucide/vue';
import { reactive } from 'vue';
import { useI18n } from 'vue-i18n';
import { useRouter } from 'vue-router';
import { api } from '../api';
import { isoDay, useAsync } from '../utils';
import Stars from '../components/Stars.vue';
import Cards from './Cards.vue';
import { vReveal } from './reveal';

const { t } = useI18n();
const router = useRouter();
const { data: cities } = useAsync(() => api.get('/public/cities'));
const { data: circuits } = useAsync(() => api.get('/public/circuits'));
const { data: reviews } = useAsync(() => api.get<{ count: number; average: number; items: any[] }>('/public/reviews'));
const form = reactive({ from: '', to: '', start: isoDay(14), end: isoDay(19), pax: 2 });

const perks = [
  { key: 'driver', icon: Car },
  { key: 'whatsapp', icon: MessageCircle },
  { key: 'noPayment', icon: Wallet },
];
const pills = [
  { to: '/circuits', key: 'circuits' },
  { to: '/hebergements', key: 'stays' },
  { to: '/transports', key: 'vehicles' },
  { to: '/carte', key: 'map' },
];
const steps = [Compass, Calculator, MessageCircle];
const payments = [
  { key: 'mvola', icon: Smartphone },
  { key: 'transfer', icon: Landmark },
  { key: 'cash', icon: Banknote },
];

function search() {
  if (form.end < form.start) form.end = form.start;
  router.push({ path: '/devis', query: { ...form, pax: String(form.pax) } });
}
</script>

<template>
  <section class="hero">
    <div class="container hero-body">
      <p class="eyebrow"><MapPin :size="15" aria-hidden="true" />{{ t('home.eyebrow') }}</p>
      <h1>{{ t('home.titleLead') }} <strong>{{ t('home.titleStrong') }}</strong></h1>
      <p class="lead">{{ t('home.lead') }}</p>
      <RouterLink to="/devis" class="btn gold big">{{ t('home.cta') }}</RouterLink>
      <ul class="pills" :aria-label="t('home.explore')">
        <li v-for="p in pills" :key="p.to"><RouterLink :to="p.to">{{ t(`nav.${p.key}`) }}</RouterLink></li>
      </ul>
    </div>
    <div class="container hero-foot">
      <ul class="perks">
        <li v-for="perk in perks" :key="perk.key">
          <component :is="perk.icon" :size="17" aria-hidden="true" />{{ t(`home.perks.${perk.key}`) }}
        </li>
      </ul>
      <p class="signature" aria-hidden="true">{{ t('home.signature') }}</p>
    </div>
  </section>

  <div class="container">
    <form class="card pad searchbar" :aria-label="t('nav.quote')" @submit.prevent="search">
      <label class="field">
        <span class="lbl"><MapPin :size="14" aria-hidden="true" />{{ t('search.from') }}</span>
        <select v-model="form.from" required>
          <option value="" disabled>{{ t('search.choose') }}</option>
          <option v-for="c in cities" :key="c.id" :value="c.id">{{ c.name }}</option>
        </select>
      </label>
      <label class="field">
        <span class="lbl"><Flag :size="14" aria-hidden="true" />{{ t('search.to') }}</span>
        <select v-model="form.to" required>
          <option value="" disabled>{{ t('search.choose') }}</option>
          <option v-for="c in cities" :key="c.id" :value="c.id">{{ c.name }}</option>
        </select>
      </label>
      <label class="field">
        <span class="lbl"><CalendarDays :size="14" aria-hidden="true" />{{ t('search.start') }}</span>
        <input v-model="form.start" type="date" :min="isoDay()" required />
      </label>
      <label class="field">
        <span class="lbl"><CalendarDays :size="14" aria-hidden="true" />{{ t('search.end') }}</span>
        <input v-model="form.end" type="date" :min="form.start" required />
      </label>
      <label class="field">
        <span class="lbl"><Users :size="14" aria-hidden="true" />{{ t('search.travelers') }}</span>
        <input v-model.number="form.pax" type="number" min="1" max="60" required />
      </label>
      <button class="btn" type="submit"><Search :size="17" aria-hidden="true" />{{ t('search.submit') }}</button>
    </form>
  </div>

  <section class="section">
    <div class="container">
      <div class="row between">
        <h2 class="section-title"><Route :size="24" aria-hidden="true" />{{ t('home.featured') }}</h2>
        <RouterLink to="/circuits" class="arrow-link">{{ t('home.seeAll') }}<ArrowRight :size="17" aria-hidden="true" /></RouterLink>
      </div>
      <Cards kind="circuits" :items="circuits?.slice(0, 3) ?? []" />
    </div>
  </section>

  <section v-if="reviews?.count" class="section">
    <div class="container">
      <h2 class="section-title"><Star :size="24" aria-hidden="true" />{{ t('home.reviews.title') }}</h2>
      <p class="rating-line">
        <Stars :value="Math.round(reviews.average)" :size="20" />
        {{ t('home.reviews.average', { avg: reviews.average, n: reviews.count }, reviews.count) }}
      </p>
      <div class="grid">
        <figure v-for="(r, i) in reviews.items.slice(0, 6)" :key="r.id" v-reveal="i" class="card pad review">
          <Stars :value="r.rating" />
          <blockquote v-if="r.comment">{{ r.comment }}</blockquote>
          <figcaption><strong>{{ r.displayName }}</strong><span v-if="r.tripLabel" class="muted small"> · {{ r.tripLabel }}</span></figcaption>
        </figure>
      </div>
    </div>
  </section>

  <section class="section">
    <div class="container">
      <h2 class="section-title"><Compass :size="24" aria-hidden="true" />{{ t('home.how') }}</h2>
      <div class="grid">
        <div v-for="(icon, i) in steps" :key="i" v-reveal="i" class="card pad step">
          <span class="number" aria-hidden="true">{{ i + 1 }}</span>
          <span class="round-icon"><component :is="icon" :size="26" aria-hidden="true" /></span>
          <h3>{{ t(`home.step${i + 1}`) }}</h3>
          <p class="muted">{{ t(`home.step${i + 1}Text`) }}</p>
        </div>
      </div>
      <div v-reveal class="card pad reassure">
        <span class="round-icon"><ShieldCheck :size="28" aria-hidden="true" /></span>
        <p>{{ t('booking.reassurance') }}</p>
        <ul class="pay">
          <li v-for="p in payments" :key="p.key" class="chip">
            <component :is="p.icon" :size="14" aria-hidden="true" />{{ t(`home.pay.${p.key}`) }}
          </li>
        </ul>
      </div>
    </div>
  </section>
</template>
