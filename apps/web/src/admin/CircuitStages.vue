<script setup lang="ts">
/** Étapes ordonnées d'un circuit et estimation automatique. */
import {
  ArrowDown,
  ArrowUp,
  BedDouble,
  Calculator,
  Moon,
  Pencil,
  Plus,
  Route,
  Save,
  Trash2,
  Waypoints,
  X,
} from '@lucide/vue';
import { computed, reactive, ref, watch } from 'vue';
import { useI18n } from 'vue-i18n';
import { api } from '../api';
import { isoDay, useAsync, useFormat } from '../utils';
import { ROAD_CONDITIONS } from './resources';
import { ui } from './ui';

const props = defineProps<{ circuit: any }>();
const emit = defineEmits<{ change: [circuit: any] }>();
const { t, locale } = useI18n();
const { km, hours, eur, mga, loc, label } = useFormat();
const base = computed(() => `/admin/circuits/${props.circuit.id}`);
const stages = computed<any[]>(() => props.circuit.stages ?? []);

const { data: refs } = useAsync(async () => {
  const [cities, hotels, vehicles, options] = await Promise.all(
    ['cities', 'accommodations', 'vehicles', 'options'].map((r) => api.get(`/admin/${r}?limit=200`)),
  );
  return { cities: cities.items, hotels: hotels.items, vehicles: vehicles.items, options: options.items };
});

const empty = () => ({
  fromCityId: (stages.value.at(-1)?.toCityId ?? null) as number | null,
  toCityId: null as number | null,
  distanceKm: 0,
  durationHours: 0,
  roadCondition: 'BON',
  nights: 1,
  accommodationId: null as number | null,
});
const form = reactive(empty());
const editing = ref<any>(null);

function reset() {
  editing.value = null;
  Object.assign(form, empty());
}

function edit(stage: any) {
  editing.value = stage;
  for (const key of Object.keys(form) as (keyof typeof form)[]) (form as any)[key] = stage[key];
}

async function apply(action: () => Promise<any>, message: string) {
  try {
    emit('change', await action());
    ui.notify(message);
    return true;
  } catch (e) {
    ui.fail(e);
    return false;
  }
}

async function save() {
  const action = editing.value
    ? () => api.patch(`${base.value}/stages/${editing.value.id}`, form)
    : () => api.post(`${base.value}/stages`, form);
  if (await apply(action, t('admin.saved'))) queueMicrotask(reset);
}

function move(index: number, delta: number) {
  const ids = stages.value.map((s) => s.id);
  [ids[index], ids[index + delta]] = [ids[index + delta], ids[index]];
  void apply(() => api.put(`${base.value}/stages/order`, { ids }), t('admin.saved'));
}

async function remove(stage: any) {
  const message = t('admin.stages.confirmDelete', { from: stage.fromCity.name, to: stage.toCity.name });
  if (!(await ui.ask(t('admin.deleteTitle'), message))) return;
  if (await apply(() => api.delete(`${base.value}/stages/${stage.id}`), t('admin.deleted'))) reset();
}

async function fill() {
  try {
    const route = await api.get(`/public/route?from=${form.fromCityId}&to=${form.toCityId}`);
    form.distanceKm = route.distanceKm;
    form.durationHours = route.durationHours;
    const worst = [...ROAD_CONDITIONS.values].reverse().find((c) => route.legs.some((l: any) => l.roadCondition === c));
    form.roadCondition = worst ?? 'BON';
  } catch {
    ui.notify(t('admin.stages.noPath'), true);
  }
}

const sim = reactive({ vehicleId: null as number | null, travelers: 2, options: [] as number[] });
const estimate = ref<any>(null);
let run = 0;
watch(
  [() => props.circuit, sim],
  async () => {
    const current = ++run;
    try {
      const result = await api.post('/admin/reservations/quote', {
        circuitId: props.circuit.id,
        vehicleId: sim.vehicleId,
        startDate: isoDay(30),
        travelers: sim.travelers || 1,
        options: sim.options.map((id) => ({ id })),
      });
      if (current === run) estimate.value = result;
    } catch {
      if (current === run) estimate.value = null;
    }
  },
  { deep: true, immediate: true },
);
</script>

<template>
  <section class="sub">
    <h3><Route :size="18" aria-hidden="true" />{{ t('admin.stages.title') }}</h3>
    <p class="notice">{{ t('admin.stages.totals', { km: km(circuit.distanceKm), hours: hours(circuit.durationHours) }) }}</p>
    <p v-if="!stages.length" class="muted">{{ t('admin.stages.empty') }}</p>
    <ol class="stage-list">
      <li v-for="(s, i) in stages" :key="s.id" :style="{ '--i': i }">
        <span class="stage-num">{{ s.position }}</span>
        <div class="item" :class="{ editing: editing?.id === s.id }">
          <div class="grow">
            <strong>{{ s.fromCity.name }} → {{ s.toCity.name }}</strong>
            <div class="stage-meta">
              <span><Waypoints :size="13" />{{ km(s.distanceKm) }} · {{ hours(s.durationHours) }}</span>
              <span>{{ label('roadCondition', s.roadCondition) }}</span>
              <span><Moon :size="13" />{{ t('detail.nights', s.nights) }}</span>
              <span v-if="s.accommodation"><BedDouble :size="13" />{{ s.accommodation.name }}</span>
            </div>
          </div>
          <div class="row nowrap">
            <button type="button" class="icon-btn" :disabled="i === 0" :aria-label="t('admin.stages.up')" :title="t('admin.stages.up')" @click="move(i, -1)"><ArrowUp :size="16" /></button>
            <button type="button" class="icon-btn" :disabled="i === stages.length - 1" :aria-label="t('admin.stages.down')" :title="t('admin.stages.down')" @click="move(i, 1)"><ArrowDown :size="16" /></button>
            <button type="button" class="icon-btn" :aria-label="t('common.edit')" :title="t('common.edit')" @click="edit(s)"><Pencil :size="16" /></button>
            <button type="button" class="icon-btn danger" :aria-label="t('common.delete')" :title="t('common.delete')" @click="remove(s)"><Trash2 :size="16" /></button>
          </div>
        </div>
      </li>
    </ol>

    <form class="form-grid" style="margin-top: 1rem" @submit.prevent="save">
      <strong class="wide">{{ editing ? t('admin.stages.edit', { n: editing.position }) : t('admin.stages.add') }}</strong>
      <label class="field">
        {{ t('admin.field.fromCityId') }}
        <select v-model="form.fromCityId" required>
          <option v-for="c in refs?.cities" :key="c.id" :value="c.id">{{ c.name }}</option>
        </select>
      </label>
      <label class="field">
        {{ t('admin.field.toCityId') }}
        <select v-model="form.toCityId" required>
          <option v-for="c in refs?.cities" :key="c.id" :value="c.id">{{ c.name }}</option>
        </select>
      </label>
      <div class="wide">
        <button type="button" class="btn sm ghost" :disabled="!form.fromCityId || !form.toCityId" @click="fill">{{ t('admin.stages.fill') }}</button>
      </div>
      <label class="field">{{ t('admin.field.distanceKm') }}<input v-model.number="form.distanceKm" type="number" min="0" step="0.1" required /></label>
      <label class="field">{{ t('admin.field.durationHours') }}<input v-model.number="form.durationHours" type="number" min="0" step="0.1" required /></label>
      <label class="field">
        {{ t('admin.field.roadCondition') }}
        <select v-model="form.roadCondition">
          <option v-for="c in ROAD_CONDITIONS.values" :key="c" :value="c">{{ label('roadCondition', c) }}</option>
        </select>
      </label>
      <label class="field">{{ t('admin.stages.nights') }}<input v-model.number="form.nights" type="number" min="0" max="30" required /></label>
      <label class="field wide">
        {{ t('admin.stages.hotel') }}
        <select v-model="form.accommodationId">
          <option :value="null">—</option>
          <option v-for="h in refs?.hotels" :key="h.id" :value="h.id">{{ h.name }} · {{ h.city.name }}</option>
        </select>
      </label>
      <div class="row wide">
        <button class="btn sm"><component :is="editing ? Save : Plus" :size="15" />{{ editing ? t('common.save') : t('common.add') }}</button>
        <button v-if="editing" type="button" class="btn sm ghost" @click="reset"><X :size="15" />{{ t('common.cancel') }}</button>
      </div>
    </form>
  </section>

  <section class="sub">
    <h3><Calculator :size="18" aria-hidden="true" />{{ t('admin.stages.estimate') }}</h3>
    <div class="form-grid">
      <label class="field">
        {{ t('booking.vehicle') }}
        <select v-model="sim.vehicleId">
          <option :value="null">{{ t('booking.noVehicle') }}</option>
          <option v-for="v in refs?.vehicles" :key="v.id" :value="v.id">{{ v.name }}</option>
        </select>
      </label>
      <label class="field">{{ t('booking.travelers') }}<input v-model.number="sim.travelers" type="number" min="1" max="60" /></label>
      <fieldset class="wide">
        <legend>{{ t('booking.options') }}</legend>
        <div class="row">
          <label v-for="o in refs?.options" :key="o.id" class="check">
            <input v-model="sim.options" type="checkbox" :value="o.id" /> {{ loc(o, 'name') }}
          </label>
        </div>
      </fieldset>
    </div>
    <template v-if="estimate">
      <table class="lines" style="margin: 0.75rem 0">
        <tbody>
          <tr v-for="(line, i) in estimate.lines" :key="i">
            <td>{{ locale === 'en' ? line.labelEn : line.labelFr }} × {{ line.quantity }}</td>
            <td>{{ eur(line.totalEur) }}</td>
          </tr>
        </tbody>
      </table>
      <div class="total">
        <span>{{ t('booking.estimate') }}</span>
        <span class="right"><strong>{{ eur(estimate.totalEur) }}</strong><br /><span class="muted">{{ mga(estimate.totalMga) }}</span></span>
      </div>
    </template>
  </section>
</template>
