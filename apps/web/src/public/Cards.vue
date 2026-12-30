<script setup lang="ts">
import { ArrowRight, BedDouble, Briefcase, CalendarDays, MapPin, Mountain, Route, Users, Wrench } from '@lucide/vue';
import { useI18n } from 'vue-i18n';
import PhotoFrame from '../components/PhotoFrame.vue';
import { useFormat } from '../utils';
import { stayIcons, vehicleIcons } from './icons';
import { vReveal } from './reveal';

const props = defineProps<{ kind: 'circuits' | 'accommodations' | 'vehicles'; items: any[] }>();
const { t } = useI18n();
const { eur, mga, km, loc, label } = useFormat();
const paths = { circuits: '/circuits', accommodations: '/hebergements', vehicles: '/transports' };
const badge = (item: any) =>
  props.kind === 'circuits' ? Route : (props.kind === 'accommodations' ? stayIcons : vehicleIcons)[item.type];
</script>

<template>
  <div class="grid">
    <RouterLink v-for="(item, i) in items" :key="item.id" v-reveal="i" :to="`${paths[kind]}/${item.slug}`" class="card tile">
      <PhotoFrame :src="item.photos[0]" :alt="item.name ?? loc(item, 'name')" />
      <div class="body">
        <span class="tile-badge"><component :is="badge(item)" :size="21" aria-hidden="true" /></span>
        <template v-if="kind === 'circuits'">
          <h3>{{ loc(item, 'name') }}</h3>
          <ul class="chips">
            <li class="chip"><CalendarDays :size="13" aria-hidden="true" />{{ t('detail.days', item.durationDays) }}</li>
            <li class="chip"><Route :size="13" aria-hidden="true" />{{ km(item.distanceKm) }}</li>
            <li v-if="item.recommends4x4" class="chip warn"><Mountain :size="13" aria-hidden="true" />{{ t('detail.recommends4x4') }}</li>
          </ul>
          <p class="muted small">{{ loc(item, 'description') }}</p>
          <div class="price">
            {{ t('catalog.from') }} <strong>{{ eur(item.fromEur) }}</strong>
            <span class="muted small"> {{ t('catalog.forTwo') }} · {{ mga(item.fromMga) }}</span>
          </div>
        </template>

        <template v-else-if="kind === 'accommodations'">
          <h3>{{ item.name }}</h3>
          <ul class="chips">
            <li class="chip">{{ label('accommodationType', item.type) }}</li>
            <li class="chip"><MapPin :size="13" aria-hidden="true" />{{ item.city.name }}</li>
            <li class="chip"><BedDouble :size="13" aria-hidden="true" />{{ t('detail.rooms', { n: item.rooms }) }}</li>
          </ul>
          <div class="price">
            <strong>{{ eur(item.pricePerNightEur) }}</strong> {{ t('catalog.perNight') }}
            <span class="muted small"> · {{ mga(item.pricePerNightMga) }}</span>
          </div>
        </template>

        <template v-else>
          <h3>{{ item.name }}</h3>
          <ul class="chips">
            <li class="chip">{{ label('vehicleType', item.type) }}</li>
            <li class="chip"><Users :size="13" aria-hidden="true" />{{ t('detail.passengers', { n: item.passengerCapacity }) }}</li>
            <li class="chip"><Briefcase :size="13" aria-hidden="true" />{{ t('detail.bags', { n: item.luggageCapacity }) }}</li>
            <li v-if="item.maintenance" class="chip danger"><Wrench :size="13" aria-hidden="true" />{{ label('availability', 'MAINTENANCE') }}</li>
            <li v-else-if="!item.availableToday" class="chip warn"><CalendarDays :size="13" aria-hidden="true" />{{ label('availability', 'RESERVE') }}</li>
          </ul>
          <div class="price">
            <strong>{{ eur(item.dailyRateEur) }}</strong> {{ t('catalog.perDay') }}
            <span class="muted small"> · {{ mga(item.dailyRateMga) }}</span>
          </div>
        </template>
        <span class="more">{{ t('catalog.details') }}<ArrowRight :size="16" aria-hidden="true" /></span>
      </div>
    </RouterLink>
  </div>
</template>
