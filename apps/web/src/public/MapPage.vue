<script setup lang="ts">
import { ArrowRight, ArrowUpDown, Clock3, Flag, MapPin, MapPinned, Route, TriangleAlert } from '@lucide/vue';
import { computed, ref, watch } from 'vue';
import { useI18n } from 'vue-i18n';
import { useRoute, useRouter } from 'vue-router';
import { api } from '../api';
import RouteMap from '../components/RouteMap.vue';
import { useAsync, useFormat } from '../utils';
import { isRough } from './icons';
import PageHead from './PageHead.vue';

const { t } = useI18n();
const { km, hours, label } = useFormat();
const route = useRoute();
const router = useRouter();

const from = ref(Number(route.query.from) || 0);
const to = ref(Number(route.query.to) || 0);
const { data: cities } = useAsync(() => api.get('/public/cities'));
const itinerary = ref<any>(null);
const missing = ref(false);

watch(
  [from, to],
  async ([a, b]) => {
    itinerary.value = null;
    missing.value = false;
    router.replace({ query: { from: a || undefined, to: b || undefined } });
    if (!a || !b || a === b) return;
    try {
      const result = await api.get(`/public/route?from=${a}&to=${b}`);
      if (a === from.value && b === to.value) itinerary.value = result;
    } catch {
      missing.value = true;
    }
  },
  { immediate: true },
);

function pick(id: number) {
  if (!from.value || to.value) {
    from.value = id;
    to.value = 0;
  } else to.value = id;
}

const conditions = computed(() => [...new Set<string>(itinerary.value?.legs.map((l: any) => l.roadCondition) ?? [])]);
</script>

<template>
  <div class="container">
    <PageHead :icon="MapPinned" :title="t('map.title')" :lead="t('map.lead')" />
    <div class="split">
      <RouteMap :cities="cities" :legs="itinerary?.legs" @pick="pick" />
      <aside class="card pad stack">
        <label class="field">
          <span class="lbl"><MapPin :size="14" aria-hidden="true" />{{ t('search.from') }}</span>
          <select v-model="from">
            <option :value="0">{{ t('search.choose') }}</option>
            <option v-for="c in cities" :key="c.id" :value="c.id">{{ c.name }}</option>
          </select>
        </label>
        <label class="field">
          <span class="lbl"><Flag :size="14" aria-hidden="true" />{{ t('search.to') }}</span>
          <select v-model="to">
            <option :value="0">{{ t('search.choose') }}</option>
            <option v-for="c in cities" :key="c.id" :value="c.id">{{ c.name }}</option>
          </select>
        </label>
        <button type="button" class="btn ghost sm" :disabled="!from || !to" @click="[from, to] = [to, from]"><ArrowUpDown :size="15" aria-hidden="true" />{{ t('map.swap') }}</button>
        <p v-if="missing" class="notice warn">{{ t('map.none') }}</p>
        <p v-else-if="!itinerary" class="notice">{{ t('map.compute') }}</p>
        <div v-else class="stack" aria-live="polite">
          <div class="facts">
            <div class="fact"><Route :size="22" aria-hidden="true" /><div><span class="small">{{ t('map.distance') }}</span><strong>{{ km(itinerary.distanceKm) }}</strong></div></div>
            <div class="fact"><Clock3 :size="22" aria-hidden="true" /><div><span class="small">{{ t('map.duration') }}</span><strong>{{ hours(itinerary.durationHours) }}</strong></div></div>
          </div>
          <div>
            <strong>{{ t('map.condition') }}</strong>
            <ul class="chips">
              <li v-for="c in conditions" :key="c" class="chip" :class="{ warn: isRough(c) }"><TriangleAlert v-if="isRough(c)" :size="13" aria-hidden="true" />{{ label('roadCondition', c) }}</li>
            </ul>
          </div>
          <table class="lines">
            <tbody>
              <tr v-for="(leg, i) in itinerary.legs" :key="i">
                <td>{{ leg.from.name }} → {{ leg.to.name }}<br /><span class="muted">{{ leg.roadName }} · {{ label('roadCondition', leg.roadCondition) }}</span></td>
                <td>{{ km(leg.distanceKm) }}<br /><span class="muted">{{ hours(leg.durationHours) }}</span></td>
              </tr>
            </tbody>
          </table>
          <p v-if="itinerary.recommends4x4" class="notice warn">{{ t('booking.warnings.RECOMMENDS_4X4') }}</p>
          <p class="small muted">{{ t('map.estimateNote') }}</p>
          <RouterLink class="btn block" :to="{ path: '/devis', query: { from, to } }">{{ t('map.quote') }}<ArrowRight :size="17" aria-hidden="true" /></RouterLink>
        </div>
      </aside>
    </div>
  </div>
</template>
