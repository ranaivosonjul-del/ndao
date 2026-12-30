<script setup lang="ts">
import { BedDouble, CalendarDays, Clock3, Gauge, MapPinned, Moon, Mountain, Route, TriangleAlert } from '@lucide/vue';
import { useI18n } from 'vue-i18n';
import { api } from '../api';
import RouteMap from '../components/RouteMap.vue';
import { useAsync, useFormat } from '../utils';
import BookingPanel from './BookingPanel.vue';
import DetailShell from './DetailShell.vue';
import { isRough } from './icons';
import { vReveal } from './reveal';

const props = defineProps<{ slug: string }>();
const { t } = useI18n();
const { km, hours, loc, label } = useFormat();
const { data: circuit, error } = useAsync(() => api.get(`/public/circuits/${encodeURIComponent(props.slug)}`));
</script>

<template>
  <DetailShell back="/circuits" :title="circuit && loc(circuit, 'name')" :photos="circuit?.photos" :error="error">
    <template v-if="circuit">
      <div class="facts">
        <div class="fact"><CalendarDays :size="24" aria-hidden="true" /><div><span class="small">{{ t('detail.duration') }}</span><strong>{{ t('detail.days', circuit.durationDays) }}</strong></div></div>
        <div class="fact"><Route :size="24" aria-hidden="true" /><div><span class="small">{{ t('detail.totalDistance') }}</span><strong>{{ km(circuit.distanceKm) }}</strong></div></div>
        <div class="fact"><Clock3 :size="24" aria-hidden="true" /><div><span class="small">{{ t('detail.totalDuration') }}</span><strong>{{ hours(circuit.durationHours) }}</strong></div></div>
        <div class="fact"><Gauge :size="24" aria-hidden="true" /><div><span class="small">{{ t('detail.road') }}</span><strong>{{ label('roadType', circuit.roadType) }}</strong></div></div>
      </div>
      <p v-if="circuit.recommends4x4" class="notice warn note"><Mountain :size="18" aria-hidden="true" />{{ t('detail.recommends4x4') }}</p>
      <p>{{ loc(circuit, 'description') }}</p>
      <RouteMap :legs="circuit.route.legs" />
      <section class="card pad">
        <h2><MapPinned :size="24" aria-hidden="true" />{{ t('detail.stages') }}</h2>
        <ol class="timeline">
          <li v-for="stage in circuit.stages" :key="stage.position" v-reveal>
            <span class="num">{{ stage.position }}</span>
            <h3>{{ stage.from }} → {{ stage.to }}</h3>
            <ul class="chips">
              <li class="chip"><Route :size="13" aria-hidden="true" />{{ km(stage.distanceKm) }}</li>
              <li class="chip"><Clock3 :size="13" aria-hidden="true" />{{ hours(stage.durationHours) }}</li>
              <li class="chip" :class="{ warn: isRough(stage.roadCondition) }">
                <component :is="isRough(stage.roadCondition) ? TriangleAlert : Gauge" :size="13" aria-hidden="true" />
                {{ label('roadCondition', stage.roadCondition) }}
              </li>
              <li v-if="stage.nights" class="chip"><Moon :size="13" aria-hidden="true" />{{ t('detail.nights', stage.nights) }}</li>
            </ul>
            <div v-if="stage.nights" class="small">
              <BedDouble :size="15" aria-hidden="true" />
              <RouterLink v-if="stage.accommodation" :to="`/hebergements/${stage.accommodation.slug}`">
                {{ stage.accommodation.name }}
              </RouterLink>
              <span v-else class="muted">{{ t('detail.noLodging') }}</span>
            </div>
          </li>
        </ol>
      </section>
    </template>
    <template #aside>
      <BookingPanel v-if="circuit" mode="circuit" :preset="{ circuitId: circuit.id }" />
    </template>
  </DetailShell>
</template>
