<script setup lang="ts">
import {
  ArrowRight,
  ArrowUpRight,
  Banknote,
  CalendarCheck,
  CalendarPlus,
  CarFront,
  Hotel,
  Inbox,
  MessageCircle,
  Route,
} from '@lucide/vue';
import { computed } from 'vue';
import { useI18n } from 'vue-i18n';
import { auth } from '../api';
import { useFormat } from '../utils';
import AnimatedNumber from './AnimatedNumber.vue';
import Badge from './Badge.vue';
import { initials, STATUSES, statusMeta } from './icons';
import { stats } from './stats';

const { t, locale } = useI18n();
const { eur, date, label } = useFormat();
const data = computed(() => stats.data);

const today = computed(() =>
  new Intl.DateTimeFormat(locale.value === 'en' ? 'en-GB' : 'fr-FR', { dateStyle: 'full' }).format(new Date()),
);

const kpis = [
  { key: 'pendingRequests', label: 'pending', icon: MessageCircle, tone: 'warn', to: '/admin/reservations?status=EN_ATTENTE_WHATSAPP' },
  { key: 'availableVehicles', label: 'vehicles', icon: CarFront, tone: 'info', to: '/admin/vehicles' },
  { key: 'partnerHotels', label: 'hotels', icon: Hotel, tone: 'info', to: '/admin/accommodations' },
  { key: 'confirmedReservations', label: 'confirmed', icon: CalendarCheck, tone: 'ok', to: '/admin/reservations?status=CONFIRMEE' },
];

/** Une seule série (nombre de dossiers par étape) : une couleur, valeurs écrites. */
const pipeline = computed(() => {
  const counts: Record<string, number> = data.value?.byStatus ?? {};
  const total = STATUSES.reduce((sum, s) => sum + (counts[s] ?? 0), 0);
  const max = Math.max(1, ...STATUSES.map((s) => counts[s] ?? 0));
  return {
    total,
    rows: STATUSES.map((status) => {
      const count = counts[status] ?? 0;
      return { status, count, width: (count / max) * 100, share: total ? Math.round((count / total) * 100) : 0 };
    }),
  };
});
</script>

<template>
  <section class="welcome">
    <div>
      <p class="eyebrow">{{ today }}</p>
      <h1>{{ t('admin.dash.hello', { name: auth.me?.fullName ?? '' }) }}</h1>
      <p>{{ t('admin.dash.subtitle') }}</p>
    </div>
    <div class="row">
      <RouterLink class="btn light" to="/admin/reservations?new=1"><CalendarPlus :size="17" />{{ t('admin.res.new') }}</RouterLink>
      <RouterLink class="btn outline-light" to="/admin/circuits"><Route :size="17" />{{ t('admin.nav.circuits') }}</RouterLink>
    </div>
    <svg class="landscape" viewBox="0 0 400 120" preserveAspectRatio="xMaxYMax slice" aria-hidden="true">
      <circle class="sun" cx="320" cy="34" r="17" />
      <path d="M0 120V92l60-34 46 30 62-52 74 66 50-30 108 48z" />
    </svg>
  </section>

  <p v-if="stats.error" class="notice danger">{{ stats.error }}</p>

  <div class="kpis">
    <RouterLink v-for="(k, i) in kpis" :key="k.key" :to="k.to" class="card kpi" :style="{ '--i': i }">
      <span class="kpi-icon" :class="k.tone"><component :is="k.icon" :size="24" aria-hidden="true" /></span>
      <ArrowUpRight class="kpi-go" :size="18" aria-hidden="true" />
      <strong><AnimatedNumber :value="data?.[k.key]" /></strong>
      <span class="muted">{{ t(`admin.kpi.${k.label}`) }}</span>
    </RouterLink>
  </div>

  <div class="kpis money">
    <div v-for="(k, i) in [{ key: 'collectedMga', label: 'collected', tone: 'ok' }, { key: 'dueMga', label: 'due', tone: 'warn' }]" :key="k.key" class="card kpi" :style="{ '--i': i + 4 }">
      <span class="kpi-icon" :class="k.tone"><Banknote :size="24" aria-hidden="true" /></span>
      <strong class="amount"><AnimatedNumber :value="data?.[k.key]" money /></strong>
      <span class="muted">{{ t(`admin.kpi.${k.label}`) }}</span>
    </div>
  </div>

  <div class="dash-grid">
    <section class="card pad panel" :style="{ '--i': 4 }">
      <div class="row between">
        <h2>{{ t('admin.dash.pipeline') }}</h2>
        <span class="muted small">{{ t('admin.total', pipeline.total) }}</span>
      </div>
      <ul class="bars">
        <li v-for="row in pipeline.rows" :key="row.status">
          <RouterLink :to="`/admin/reservations?status=${row.status}`" :title="`${label('status', row.status)} : ${row.count} (${row.share} %)`">
            <component :is="statusMeta[row.status].icon" :size="16" aria-hidden="true" />
            <span class="bar-label">{{ label('status', row.status) }}</span>
            <span class="track"><span class="bar" :style="{ width: `${row.width}%` }" /></span>
            <span class="bar-value">{{ row.count }}</span>
          </RouterLink>
        </li>
      </ul>
    </section>

    <section class="card pad panel" :style="{ '--i': 5 }">
      <div class="row between">
        <h2>{{ t('admin.kpi.recent') }}</h2>
        <RouterLink to="/admin/reservations" class="more">{{ t('home.seeAll') }} <ArrowRight :size="15" /></RouterLink>
      </div>
      <ul v-if="data?.recent.length" class="feed">
        <li v-for="(r, i) in data.recent" :key="r.id" :style="{ '--i': i }">
          <RouterLink :to="`/admin/reservations?q=${r.reference}`">
            <span class="avatar">{{ initials(r.customerName) }}</span>
            <span class="feed-main">
              <strong>{{ r.customerName }}</strong>
              <small class="muted">{{ r.tripLabel }} · {{ date(r.startDate) }}</small>
            </span>
            <span class="feed-side">
              <strong>{{ eur(r.totalEur) }}</strong>
              <Badge :tone="statusMeta[r.status].tone" :icon="statusMeta[r.status].icon">{{ label('status', r.status) }}</Badge>
            </span>
          </RouterLink>
        </li>
      </ul>
      <div v-else-if="data" class="empty">
        <Inbox :size="44" aria-hidden="true" />
        <p>{{ t('admin.dash.noRequest') }}</p>
        <RouterLink class="btn sm" to="/admin/reservations?new=1"><CalendarPlus :size="15" />{{ t('admin.res.new') }}</RouterLink>
      </div>
      <div v-else class="skeleton-list"><span v-for="n in 3" :key="n" class="skeleton" /></div>
    </section>
  </div>
</template>
