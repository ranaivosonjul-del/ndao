<script setup lang="ts">
/** Création manuelle et modification d'une réservation, avec aperçu du prix. */
import { LoaderCircle, Save, X } from '@lucide/vue';
import { computed, reactive, ref, watch } from 'vue';
import { useI18n } from 'vue-i18n';
import { api } from '../api';
import { isoDay, useAsync, useFormat } from '../utils';
import { ui } from './ui';

const props = defineProps<{ record: any }>();
const emit = defineEmits<{ saved: []; close: [] }>();
const { t } = useI18n();
const { eur, mga, loc, label } = useFormat();
const r = props.record;
const STATUSES = ['EN_ATTENTE_WHATSAPP', 'DEVIS_ENVOYE', 'ACOMPTE_RECU', 'CONFIRMEE', 'ANNULEE'];

const form = reactive({
  customerName: r?.customerName ?? '',
  customerPhone: r?.customerPhone ?? '',
  customerEmail: r?.customerEmail ?? '',
  locale: r?.locale ?? 'fr',
  message: r?.message ?? '',
  adminNotes: r?.adminNotes ?? '',
  status: r?.status ?? 'EN_ATTENTE_WHATSAPP',
  circuitId: r?.circuitId ?? null,
  vehicleId: r?.vehicleId ?? null,
  accommodationId: r?.accommodationId ?? null,
  departureCityId: r?.departureCityId ?? null,
  destinationCityId: r?.destinationCityId ?? null,
  startDate: r?.startDate ?? isoDay(14),
  endDate: r?.endDate ?? isoDay(17),
  travelers: r?.travelers ?? 2,
  includeLodging: r?.includeLodging ?? true,
  totalEur: (r?.priceOverridden ? r.totalEur : '') as number | '',
  totalMga: (r?.priceOverridden ? r.totalMga : '') as number | '',
  recalculate: false,
});
const chosen = reactive<Record<number, number>>(
  Object.fromEntries((r?.selectedOptions ?? []).map((o: any) => [o.id, o.quantity])),
);

const { data: refs } = useAsync(async () => {
  const [circuits, vehicles, hotels, options, cities] = await Promise.all(
    ['circuits', 'vehicles', 'accommodations', 'options', 'cities'].map((x) => api.get(`/admin/${x}?limit=200`)),
  );
  return {
    circuits: circuits.items,
    vehicles: vehicles.items,
    hotels: hotels.items,
    options: options.items,
    cities: cities.items,
  };
});

const trip = computed(() => ({
  circuitId: form.circuitId,
  vehicleId: form.vehicleId,
  accommodationId: form.circuitId ? null : form.accommodationId,
  departureCityId: form.circuitId ? null : form.departureCityId,
  destinationCityId: form.circuitId ? null : form.destinationCityId,
  startDate: form.startDate,
  ...(form.circuitId ? {} : { endDate: form.endDate }),
  travelers: form.travelers,
  includeLodging: form.includeLodging,
  options: Object.entries(chosen).map(([id, quantity]) => ({ id: Number(id), quantity: quantity || 1 })),
}));

const preview = ref<any>(null);
const previewError = ref('');
let run = 0;
let initial = true;
watch(
  () => JSON.stringify(trip.value),
  async () => {
    // Un changement de voyage invalide le prix négocié saisi.
    if (!initial) form.totalEur = form.totalMga = '';
    initial = false;
    const current = ++run;
    try {
      const result = await api.post(`/admin/reservations/quote${r ? `?exclude=${r.id}` : ''}`, trip.value);
      if (current !== run) return;
      preview.value = result;
      previewError.value = '';
    } catch (e) {
      if (current !== run) return;
      preview.value = null;
      previewError.value = (e as Error).message;
    }
  },
  { immediate: true },
);

const saving = ref(false);
async function save() {
  saving.value = true;
  const { totalEur, totalMga, recalculate, customerEmail, ...rest } = form;
  const body: Record<string, unknown> = {
    ...rest,
    ...trip.value,
    customerEmail: customerEmail || null,
    ...(totalEur === '' ? {} : { totalEur }),
    ...(totalMga === '' ? {} : { totalMga }),
  };
  try {
    if (r) await api.patch(`/admin/reservations/${r.id}`, { ...body, recalculate });
    else await api.post('/admin/reservations', body);
    ui.notify(t('admin.saved'));
    emit('saved');
  } catch (e) {
    ui.fail(e);
  } finally {
    saving.value = false;
  }
}
</script>

<template>
  <form class="form-grid" @submit.prevent="save">
    <label class="field">{{ t('admin.res.client') }}<input v-model="form.customerName" required maxlength="150" /></label>
    <label class="field">{{ t('admin.field.phone') }}<input v-model="form.customerPhone" type="tel" required placeholder="+261 34 …" /></label>
    <label class="field">{{ t('admin.field.email') }}<input v-model="form.customerEmail" type="email" /></label>
    <label class="field">
      {{ t('admin.res.locale') }}
      <select v-model="form.locale">
        <option value="fr">{{ label('language', 'FR') }}</option>
        <option value="en">{{ label('language', 'EN') }}</option>
      </select>
    </label>

    <label class="field wide">
      {{ t('admin.res.circuit') }}
      <select v-model="form.circuitId">
        <option :value="null">{{ t('admin.res.noCircuit') }}</option>
        <option v-for="c in refs?.circuits" :key="c.id" :value="c.id">{{ loc(c, 'name') }}</option>
      </select>
    </label>
    <template v-if="!form.circuitId">
      <label class="field">
        {{ t('search.from') }}
        <select v-model="form.departureCityId">
          <option :value="null">—</option>
          <option v-for="c in refs?.cities" :key="c.id" :value="c.id">{{ c.name }}</option>
        </select>
      </label>
      <label class="field">
        {{ t('search.to') }}
        <select v-model="form.destinationCityId">
          <option :value="null">—</option>
          <option v-for="c in refs?.cities" :key="c.id" :value="c.id">{{ c.name }}</option>
        </select>
      </label>
    </template>
    <label class="field">{{ t('booking.start') }}<input v-model="form.startDate" type="date" required /></label>
    <label v-if="!form.circuitId" class="field">{{ t('booking.end') }}<input v-model="form.endDate" type="date" :min="form.startDate" required /></label>
    <label class="field">{{ t('booking.travelers') }}<input v-model.number="form.travelers" type="number" min="1" max="60" required /></label>
    <label class="field">
      {{ t('booking.vehicle') }}
      <select v-model="form.vehicleId">
        <option :value="null">{{ t('booking.noVehicle') }}</option>
        <option v-for="v in refs?.vehicles" :key="v.id" :value="v.id">{{ v.name }}</option>
      </select>
    </label>
    <label v-if="form.circuitId" class="check wide"><input v-model="form.includeLodging" type="checkbox" /> {{ t('booking.includeLodging') }}</label>
    <label v-else class="field wide">
      {{ t('booking.lodging') }}
      <select v-model="form.accommodationId">
        <option :value="null">{{ t('booking.noLodging') }}</option>
        <option v-for="h in refs?.hotels" :key="h.id" :value="h.id">{{ h.name }} · {{ h.city.name }}</option>
      </select>
    </label>

    <fieldset v-if="refs?.options.length" class="wide">
      <legend>{{ t('booking.options') }}</legend>
      <div v-for="o in refs.options" :key="o.id" class="option-row">
        <label class="check">
          <input
            type="checkbox"
            :checked="o.id in chosen"
            @change="($event.target as HTMLInputElement).checked ? (chosen[o.id] = 1) : delete chosen[o.id]"
          />
          {{ loc(o, 'name') }} <span class="muted small">{{ eur(o.priceEur) }} {{ label('pricingUnit', o.pricingUnit) }}</span>
        </label>
        <input v-if="o.id in chosen" v-model.number="chosen[o.id]" type="number" min="1" max="50"  :aria-label="t('booking.quantity')" />
      </div>
    </fieldset>

    <div class="wide stack">
      <p v-if="previewError" class="notice danger">{{ previewError }}</p>
      <template v-if="preview">
        <p class="notice">{{ t('admin.res.computed', { eur: eur(preview.totalEur), mga: mga(preview.totalMga) }) }}</p>
        <p v-for="w in preview.warnings" :key="w" class="notice warn">{{ t(`booking.warnings.${w}`) }}</p>
      </template>
    </div>

    <label class="field">{{ t('admin.res.priceEur') }}<input v-model.number="form.totalEur" type="number" min="0" step="0.01" /></label>
    <label class="field">{{ t('admin.res.priceMga') }}<input v-model.number="form.totalMga" type="number" min="0" /></label>
    <label v-if="record" class="check wide"><input v-model="form.recalculate" type="checkbox" /> {{ t('admin.res.recalculate') }}</label>

    <label class="field wide">
      {{ t('admin.field.status') }}
      <select v-model="form.status">
        <option v-for="s in STATUSES" :key="s" :value="s">{{ label('status', s) }}</option>
      </select>
    </label>
    <label class="field wide">{{ t('admin.res.message') }}<textarea v-model="form.message" maxlength="1000" rows="2" /></label>
    <label class="field wide">{{ t('admin.res.notes') }}<textarea v-model="form.adminNotes" maxlength="5000" rows="2" /></label>

    <div class="row wide form-actions">
      <button type="button" class="btn ghost" @click="emit('close')"><X :size="16" />{{ t('common.close') }}</button>
      <button class="btn" :disabled="saving">
        <LoaderCircle v-if="saving" class="spin" :size="16" /><Save v-else :size="16" />{{ t('common.save') }}
      </button>
    </div>
  </form>
</template>
