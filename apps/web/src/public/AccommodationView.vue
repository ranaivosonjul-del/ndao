<script setup lang="ts">
import { BedDouble, Check, MapPin, Route, Users } from '@lucide/vue';
import { useI18n } from 'vue-i18n';
import { api } from '../api';
import RouteMap from '../components/RouteMap.vue';
import { useAsync, useFormat } from '../utils';
import BookingPanel from './BookingPanel.vue';
import DetailShell from './DetailShell.vue';
import { amenityIcons, stayIcons } from './icons';

const props = defineProps<{ slug: string }>();
const { t } = useI18n();
const { eur, mga, loc, label } = useFormat();
const { data: stay, error } = useAsync(() => api.get(`/public/accommodations/${encodeURIComponent(props.slug)}`));
</script>

<template>
  <DetailShell back="/hebergements" :title="stay?.name" :photos="stay?.photos" :error="error">
    <template v-if="stay">
      <ul class="chips">
        <li class="chip solid"><component :is="stayIcons[stay.type]" :size="13" aria-hidden="true" />{{ label('accommodationType', stay.type) }}</li>
        <li class="chip"><MapPin :size="13" aria-hidden="true" />{{ stay.city.name }}, {{ stay.city.region }}</li>
        <li class="chip"><Users :size="13" aria-hidden="true" />{{ t('detail.capacity', { n: stay.capacity }) }}</li>
        <li class="chip"><BedDouble :size="13" aria-hidden="true" />{{ t('detail.rooms', { n: stay.rooms }) }}</li>
      </ul>
      <p class="price price-big">
        <strong>{{ eur(stay.pricePerNightEur) }}</strong> {{ t('catalog.perNight') }}
        <span class="muted"> · {{ mga(stay.pricePerNightMga) }}</span>
      </p>
      <p>{{ loc(stay, 'description') }}</p>
      <section v-if="stay.amenities.length">
        <h2>{{ t('detail.equipment') }}</h2>
        <ul class="features">
          <li v-for="a in stay.amenities" :key="a">
            <component :is="amenityIcons[a] ?? Check" :size="19" aria-hidden="true" />{{ label('amenity', a) }}
          </li>
        </ul>
      </section>
      <p v-if="stay.circuit">
        <Route :size="16" aria-hidden="true" /> {{ t('detail.partOf') }} :
        <RouterLink :to="`/circuits/${stay.circuit.slug}`">{{ loc(stay.circuit, 'name') }}</RouterLink>
      </p>
      <RouteMap :cities="[stay.city]" />
    </template>
    <template #aside>
      <BookingPanel
        v-if="stay"
        mode="accommodation"
        :preset="{ accommodationId: stay.id, destinationCityId: stay.city.id }"
      />
    </template>
  </DetailShell>
</template>
