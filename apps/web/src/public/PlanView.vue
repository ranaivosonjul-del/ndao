<script setup lang="ts">
import { CalendarDays, Clock3, PencilLine, Route } from '@lucide/vue';
import { ref } from 'vue';
import { useI18n } from 'vue-i18n';
import { useRoute } from 'vue-router';
import RouteMap from '../components/RouteMap.vue';
import { isoDay, useFormat } from '../utils';
import BookingPanel from './BookingPanel.vue';
import PageHead from './PageHead.vue';

const { t } = useI18n();
const { km, hours } = useFormat();
const { query } = useRoute();
const day = (value: unknown, fallback: string) => (/^\d{4}-\d{2}-\d{2}$/.test(String(value)) ? String(value) : fallback);
const preset = {
  departureCityId: Number(query.from) || null,
  destinationCityId: Number(query.to) || null,
  startDate: day(query.start, isoDay(14)),
  endDate: day(query.end, isoDay(19)),
  travelers: Number(query.pax) || 2,
};
const quote = ref<any>(null);
</script>

<template>
  <div class="container">
    <PageHead :icon="PencilLine" :title="t('plan.title')" :lead="t('plan.lead')" />
    <div class="split">
      <div class="stack">
        <div v-if="quote?.route" class="facts">
          <div class="fact"><Route :size="22" aria-hidden="true" /><div><span class="small">{{ t('map.distance') }}</span><strong>{{ km(quote.route.distanceKm) }}</strong></div></div>
          <div class="fact"><Clock3 :size="22" aria-hidden="true" /><div><span class="small">{{ t('map.duration') }}</span><strong>{{ hours(quote.route.durationHours) }}</strong></div></div>
          <div class="fact"><CalendarDays :size="22" aria-hidden="true" /><div><span class="small">{{ t('detail.duration') }}</span><strong>{{ t('detail.days', quote.days) }}</strong></div></div>
        </div>
        <RouteMap :legs="quote?.route?.legs" />
      </div>
      <BookingPanel mode="custom" :preset="preset" @quote="quote = $event" />
    </div>
  </div>
</template>
