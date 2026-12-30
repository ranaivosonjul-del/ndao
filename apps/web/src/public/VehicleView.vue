<script setup lang="ts">
import {
  Award, Briefcase, Fuel, Gauge, Languages, LifeBuoy, MapPin, Package, Snowflake, UserRound, Users, Wifi, Wrench,
} from '@lucide/vue';
import { computed, type Component } from 'vue';
import { useI18n } from 'vue-i18n';
import { api } from '../api';
import PhotoFrame from '../components/PhotoFrame.vue';
import { useAsync, useFormat } from '../utils';
import BookingPanel from './BookingPanel.vue';
import DetailShell from './DetailShell.vue';
import { vehicleIcons } from './icons';

const props = defineProps<{ slug: string }>();
const { t } = useI18n();
const { eur, mga, loc, label } = useFormat();
const { data: vehicle, error } = useAsync(() => api.get(`/public/vehicles/${encodeURIComponent(props.slug)}`));

const features = computed(() => {
  const v = vehicle.value;
  if (!v) return [];
  const list: [unknown, Component, string][] = [
    [v.airConditioning, Snowflake, t('detail.ac')],
    [v.roofRack, Package, t('detail.roofRack')],
    [v.wifi, Wifi, t('detail.wifi')],
    [v.spareWheels, LifeBuoy, t('detail.spare', v.spareWheels)],
    [true, Fuel, t(v.fuelIncluded ? 'detail.fuelIn' : 'detail.fuelOut')],
  ];
  return list.filter(([shown]) => shown).map(([, icon, text]) => ({ icon, text }));
});
</script>

<template>
  <DetailShell back="/transports" :title="vehicle?.name" :photos="vehicle?.photos" :error="error">
    <template v-if="vehicle">
      <ul class="chips">
        <li class="chip solid"><component :is="vehicleIcons[vehicle.type]" :size="13" aria-hidden="true" />{{ label('vehicleType', vehicle.type) }}</li>
        <li class="chip"><Users :size="13" aria-hidden="true" />{{ t('detail.passengers', { n: vehicle.passengerCapacity }) }}</li>
        <li class="chip"><Briefcase :size="13" aria-hidden="true" />{{ t('detail.bags', { n: vehicle.luggageCapacity }) }}</li>
      </ul>
      <p v-if="vehicle.maintenance" class="notice warn note"><Wrench :size="18" aria-hidden="true" />{{ t('detail.maintenance') }}</p>
      <p class="price price-big">
        <strong>{{ eur(vehicle.dailyRateEur) }}</strong> {{ t('catalog.perDay') }}
        <span class="muted"> · {{ mga(vehicle.dailyRateMga) }}</span>
      </p>
      <p class="small muted note">
        <Gauge :size="16" aria-hidden="true" />
        {{
          vehicle.includedKmPerDay
            ? t('detail.allowance', { km: vehicle.includedKmPerDay, price: `${eur(vehicle.extraKmRateEur)} (${mga(vehicle.extraKmRateMga)})` })
            : t('detail.unlimited')
        }}
      </p>
      <p>{{ loc(vehicle, 'description') }}</p>
      <section>
        <h2>{{ t('detail.equipment') }}</h2>
        <ul class="features">
          <li v-for="f in features" :key="f.text"><component :is="f.icon" :size="19" aria-hidden="true" />{{ f.text }}</li>
        </ul>
      </section>
      <section v-if="vehicle.allowedZones.length">
        <h2>{{ t('detail.zones') }}</h2>
        <ul class="chips"><li v-for="z in vehicle.allowedZones" :key="z" class="chip"><MapPin :size="13" aria-hidden="true" />{{ z }}</li></ul>
      </section>
      <section v-if="vehicle.driver" class="card pad">
        <h2><UserRound :size="23" aria-hidden="true" />{{ t('detail.driver') }}</h2>
        <div class="row">
          <PhotoFrame v-if="vehicle.driver.photoUrl" :src="vehicle.driver.photoUrl" :alt="vehicle.driver.firstName" style="width: 110px; border-radius: 9px" />
          <div>
            <strong>{{ vehicle.driver.firstName }}</strong>
            <div class="muted"><Award :size="15" aria-hidden="true" /> {{ t('detail.experience', { n: vehicle.driver.yearsExperience }) }}</div>
            <div><Languages :size="15" aria-hidden="true" /> {{ t('detail.speaks') }} : {{ vehicle.driver.languages.map((l: string) => label('language', l)).join(', ') }}</div>
          </div>
        </div>
      </section>
    </template>
    <template #aside>
      <BookingPanel v-if="vehicle" mode="vehicle" :preset="{ vehicleId: vehicle.id }" />
    </template>
  </DetailShell>
</template>
