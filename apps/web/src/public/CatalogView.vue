<script setup lang="ts">
import { BedDouble, Car, Route, Search, SearchX } from '@lucide/vue';
import { computed, ref } from 'vue';
import { useI18n } from 'vue-i18n';
import { api } from '../api';
import { useAsync, useFormat } from '../utils';
import Cards from './Cards.vue';
import PageHead from './PageHead.vue';

const props = defineProps<{ kind: 'circuits' | 'accommodations' | 'vehicles' }>();
const { t } = useI18n();
const { loc, label } = useFormat();
const titles = { circuits: 'circuits', accommodations: 'stays', vehicles: 'vehicles' };
const icons = { circuits: Route, accommodations: BedDouble, vehicles: Car };

const search = ref('');
const type = ref('');
const city = ref('');
const { data, loading, error, reload } = useAsync<any[]>(() => api.get(`/public/${props.kind}`));

const types = computed(() => {
  const key = props.kind === 'circuits' ? 'roadType' : 'type';
  return [...new Set((data.value ?? []).map((i) => i[key]))];
});
const typeGroup = computed(
  () => ({ circuits: 'roadType', accommodations: 'accommodationType', vehicles: 'vehicleType' })[props.kind],
);
const cities = computed(() => [...new Set((data.value ?? []).map((i) => i.city?.name).filter(Boolean))].sort());

const items = computed(() =>
  (data.value ?? []).filter((item) => {
    const haystack = `${item.name ?? loc(item, 'name')} ${item.city?.name ?? ''} ${loc(item, 'description')}`.toLowerCase();
    return (
      haystack.includes(search.value.trim().toLowerCase()) &&
      (!type.value || (props.kind === 'circuits' ? item.roadType : item.type) === type.value) &&
      (!city.value || item.city?.name === city.value)
    );
  }),
);
</script>

<template>
  <div class="container">
    <PageHead :icon="icons[kind]" :title="t(`catalog.${titles[kind]}`)" :lead="t(`catalog.${titles[kind]}Lead`)" />
    <div class="card toolbar">
      <div class="search">
        <Search :size="17" aria-hidden="true" />
        <input v-model="search" type="search" :placeholder="t('catalog.search')" :aria-label="t('catalog.search')" />
      </div>
      <select v-model="type" :aria-label="t('admin.field.type')">
        <option value="">{{ t('admin.field.type') }} : {{ t('catalog.all') }}</option>
        <option v-for="v in types" :key="v" :value="v">{{ label(typeGroup, v) }}</option>
      </select>
      <select v-if="kind === 'accommodations'" v-model="city" :aria-label="t('catalog.city')">
        <option value="">{{ t('catalog.city') }} : {{ t('catalog.all') }}</option>
        <option v-for="c in cities" :key="c" :value="c">{{ c }}</option>
      </select>
      <output v-if="data">{{ t('catalog.results', items.length) }}</output>
    </div>
    <div v-if="loading" class="grid" role="status" :aria-label="t('common.loading')">
      <div v-for="n in 3" :key="n" class="skeleton" />
    </div>
    <p v-else-if="error" class="notice danger">
      {{ t('common.error') }} <button class="btn sm" @click="reload">{{ t('common.retry') }}</button>
    </p>
    <div v-else-if="!items.length" class="card empty">
      <SearchX :size="46" aria-hidden="true" />
      <p>{{ t('catalog.empty') }}</p>
    </div>
    <Cards v-else :kind="kind" :items="items" />
  </div>
</template>
