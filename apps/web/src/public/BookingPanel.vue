<script setup lang="ts">
/** Devis en direct et réservation WhatsApp, partagé par toutes les fiches. */
import {
  BedDouble, Calculator, CalendarDays, Car, CircleCheck, Flag, LoaderCircle, MapPin, MessageCircle,
  Package, Phone, ShieldCheck, TicketCheck, TriangleAlert, UserRound, Users, Wallet,
} from '@lucide/vue';
import { computed, reactive, ref, watch } from 'vue';
import { useI18n } from 'vue-i18n';
import { api } from '../api';
import { isoDay, useAsync, useFormat } from '../utils';

const props = defineProps<{
  mode: 'circuit' | 'accommodation' | 'vehicle' | 'custom';
  preset?: Record<string, any>;
}>();
const emit = defineEmits<{ quote: [quote: any] }>();
const { t, locale } = useI18n();
const { eur, mga, loc, label } = useFormat();

const form = reactive({
  circuitId: null as number | null,
  vehicleId: null as number | null,
  accommodationId: null as number | null,
  departureCityId: null as number | null,
  destinationCityId: null as number | null,
  startDate: isoDay(14),
  endDate: isoDay(props.mode === 'accommodation' ? 16 : 17),
  travelers: 2,
  includeLodging: true,
  ...props.preset,
});
const chosen = reactive<Record<number, number>>({});
const customer = reactive({ customerName: '', customerPhone: '', message: '', website: '', acceptTerms: false });

watch(
  () => form.startDate,
  (start) => {
    if (form.endDate < start) form.endDate = start;
  },
);

const { data: catalog } = useAsync(async () => {
  const [vehicles, accommodations, options, cities] = await Promise.all([
    api.get('/public/vehicles'),
    api.get('/public/accommodations'),
    api.get('/public/options'),
    api.get('/public/cities'),
  ]);
  return { vehicles, accommodations, options, cities };
});

const stays = computed(() => {
  const all = catalog.value?.accommodations ?? [];
  if (!form.destinationCityId || props.mode === 'accommodation') return all;
  return all.filter((h: any) => h.city.id === form.destinationCityId || h.id === form.accommodationId);
});

const trip = computed(() => {
  const isCircuit = props.mode === 'circuit';
  return {
    circuitId: form.circuitId,
    vehicleId: form.vehicleId,
    accommodationId: isCircuit ? null : form.accommodationId,
    departureCityId: form.departureCityId,
    destinationCityId: form.destinationCityId,
    startDate: form.startDate,
    ...(isCircuit ? { includeLodging: form.includeLodging } : { endDate: form.endDate }),
    travelers: form.travelers,
    options: Object.entries(chosen).map(([id, quantity]) => ({ id: Number(id), quantity: quantity || 1 })),
  };
});

const worthQuoting = computed(
  () =>
    !!(form.circuitId || form.vehicleId || form.accommodationId || Object.keys(chosen).length) ||
    !!(form.departureCityId && form.destinationCityId),
);

const sending = ref(false);
const sendError = ref('');
const sent = ref<{ reference: string; whatsappUrl: string } | null>(null);
const quote = ref<any>(null);
const quoteError = ref('');
const computing = ref(false);
let timer: ReturnType<typeof setTimeout>;
let run = 0;

watch(
  trip,
  (value) => {
    clearTimeout(timer);
    const current = ++run;
    sent.value = null;
    if (!worthQuoting.value || !value.startDate || !value.travelers) {
      quote.value = null;
      computing.value = false;
      emit('quote', null);
      return;
    }
    computing.value = true;
    timer = setTimeout(async () => {
      try {
        const result = await api.post('/public/quote', value);
        if (current !== run) return;
        quote.value = result;
        quoteError.value = '';
        emit('quote', result);
      } catch (e) {
        if (current !== run) return;
        quote.value = null;
        quoteError.value = (e as Error).message;
      } finally {
        if (current === run) computing.value = false;
      }
    }, 300);
  },
  { deep: true, immediate: true },
);

function toggle(option: any, checked: boolean) {
  if (checked) chosen[option.id] = 1;
  else delete chosen[option.id];
}

async function book() {
  sendError.value = '';
  sending.value = true;
  // La fenêtre est ouverte pendant le clic pour ne pas être bloquée par le navigateur.
  const popup = window.open('', '_blank');
  try {
    const result = await api.post('/reservations', {
      ...trip.value,
      ...customer,
      locale: locale.value,
    });
    sent.value = result;
    if (popup) {
      popup.opener = null;
      popup.location.href = result.whatsappUrl;
    }
  } catch (e) {
    popup?.close();
    sendError.value = (e as Error).message;
  } finally {
    sending.value = false;
  }
}
</script>

<template>
  <form class="card pad stack" @submit.prevent="book">
    <h2><Calculator :size="23" aria-hidden="true" />{{ t('booking.title') }}</h2>

    <div class="form-grid">
      <template v-if="mode === 'custom' || mode === 'vehicle'">
        <label class="field">
          <span class="lbl"><MapPin :size="14" aria-hidden="true" />{{ t('search.from') }}</span>
          <select v-model="form.departureCityId">
            <option :value="null">{{ t('search.choose') }}</option>
            <option v-for="c in catalog?.cities" :key="c.id" :value="c.id">{{ c.name }}</option>
          </select>
        </label>
        <label class="field">
          <span class="lbl"><Flag :size="14" aria-hidden="true" />{{ t('search.to') }}</span>
          <select v-model="form.destinationCityId">
            <option :value="null">{{ t('search.choose') }}</option>
            <option v-for="c in catalog?.cities" :key="c.id" :value="c.id">{{ c.name }}</option>
          </select>
        </label>
      </template>

      <label class="field">
        <span class="lbl"><CalendarDays :size="14" aria-hidden="true" />{{ t(mode === 'accommodation' ? 'booking.checkIn' : 'booking.start') }}</span>
        <input v-model="form.startDate" type="date" :min="isoDay()" required />
      </label>
      <label v-if="mode !== 'circuit'" class="field">
        <span class="lbl"><CalendarDays :size="14" aria-hidden="true" />{{ t(mode === 'accommodation' ? 'booking.checkOut' : 'booking.end') }}</span>
        <input v-model="form.endDate" type="date" :min="form.startDate" required />
      </label>
      <label class="field">
        <span class="lbl"><Users :size="14" aria-hidden="true" />{{ t('booking.travelers') }}</span>
        <input v-model.number="form.travelers" type="number" min="1" max="60" required />
      </label>

      <label class="field wide">
        <span class="lbl"><Car :size="14" aria-hidden="true" />{{ t('booking.vehicle') }}</span>
        <select v-model="form.vehicleId">
          <option :value="null">{{ t('booking.noVehicle') }}</option>
          <option v-for="v in catalog?.vehicles" :key="v.id" :value="v.id">
            {{ v.name }} ({{ v.passengerCapacity }} pax) — {{ eur(v.dailyRateEur) }} {{ t('catalog.perDay') }}
          </option>
        </select>
      </label>

      <label v-if="mode === 'circuit'" class="check wide">
        <input v-model="form.includeLodging" type="checkbox" /> {{ t('booking.includeLodging') }}
      </label>
      <label v-else class="field wide">
        <span class="lbl"><BedDouble :size="14" aria-hidden="true" />{{ t('booking.lodging') }}</span>
        <select v-model="form.accommodationId">
          <option :value="null">{{ t('booking.noLodging') }}</option>
          <option v-for="h in stays" :key="h.id" :value="h.id">
            {{ h.name }} · {{ h.city.name }} — {{ eur(h.pricePerNightEur) }} {{ t('catalog.perNight') }}
          </option>
        </select>
      </label>
    </div>

    <fieldset v-if="catalog?.options.length">
      <legend><Package :size="14" aria-hidden="true" /> {{ t('booking.options') }}</legend>
      <div v-for="o in catalog.options" :key="o.id" class="option-row">
        <label class="check">
          <input type="checkbox" :checked="o.id in chosen" @change="toggle(o, ($event.target as HTMLInputElement).checked)" />
          <span>
            {{ loc(o, 'name') }}
            <span class="muted small">{{ eur(o.priceEur) }} {{ label('pricingUnit', o.pricingUnit) }}</span>
          </span>
        </label>
        <input
          v-if="o.id in chosen"
          v-model.number="chosen[o.id]"
          type="number"
          min="1"
          max="50"
          
          :aria-label="t('booking.quantity')"
        />
      </div>
    </fieldset>

    <div aria-live="polite" class="stack">
      <p v-if="quoteError" class="notice danger">{{ quoteError }}</p>
      <p v-else-if="!worthQuoting" class="notice">{{ t('booking.pickSomething') }}</p>
      <template v-if="quote">
        <table v-if="quote.lines.length" class="lines">
          <tbody>
            <tr v-for="(line, i) in quote.lines" :key="i">
              <td>{{ locale === 'en' ? line.labelEn : line.labelFr }} <span class="muted">× {{ line.quantity }}</span></td>
              <td>{{ eur(line.totalEur) }}</td>
            </tr>
          </tbody>
        </table>
        <div class="total">
          <span>
            <component :is="computing ? LoaderCircle : Wallet" :size="17" :class="{ spin: computing }" aria-hidden="true" />
            {{ computing ? t('booking.computing') : t('booking.estimate') }}
          </span>
          <span class="right">
            <strong :key="quote.totalEur">{{ eur(quote.totalEur) }}</strong><br />
            <span class="muted">{{ mga(quote.totalMga) }}</span>
          </span>
        </div>
        <p v-for="w in quote.warnings" :key="w" class="notice warn note"><TriangleAlert :size="17" aria-hidden="true" />{{ t(`booking.warnings.${w}`) }}</p>
      </template>
    </div>

    <template v-if="!sent">
      <label class="field">
        <span class="lbl"><UserRound :size="14" aria-hidden="true" />{{ t('booking.name') }}</span>
        <input v-model="customer.customerName" required maxlength="150" autocomplete="name" />
      </label>
      <label class="field">
        <span class="lbl"><Phone :size="14" aria-hidden="true" />{{ t('booking.phone') }}</span>
        <input
          v-model="customer.customerPhone"
          type="tel"
          required
          autocomplete="tel"
          pattern="\+[0-9 \(\)\.\-]{7,25}"
          :title="t('booking.phoneHint')"
          :placeholder="t('booking.phonePlaceholder')"
        />
      </label>
      <label class="field">
        <span class="lbl"><MessageCircle :size="14" aria-hidden="true" />{{ t('booking.message') }}</span>
        <textarea v-model="customer.message" maxlength="500" rows="2" />
      </label>
      <label class="check terms">
        <input v-model="customer.acceptTerms" type="checkbox" required />
        <span>{{ t('booking.termsPrefix') }} <RouterLink to="/conditions" target="_blank">{{ t('booking.termsLink') }}</RouterLink></span>
      </label>
      <input v-model="customer.website" class="sr-only" tabindex="-1" autocomplete="off" aria-hidden="true" />
      <p v-if="sendError" class="notice danger">{{ t('booking.error') }} {{ sendError }}</p>
      <button class="btn whatsapp block" type="submit" :disabled="sending || !worthQuoting">
        <component :is="sending ? LoaderCircle : MessageCircle" :size="19" :class="{ spin: sending }" aria-hidden="true" />
        {{ sending ? t('booking.sending') : t('booking.cta') }}
      </button>
    </template>
    <div v-else class="stack" role="status">
      <div class="notice success">
        <CircleCheck :size="54" aria-hidden="true" />
        <strong>{{ t('booking.sentTitle') }}</strong><br />
        {{ t('booking.sentText', { ref: sent.reference }) }}
      </div>
      <a class="btn whatsapp block" :href="sent.whatsappUrl" target="_blank" rel="noopener"><MessageCircle :size="19" aria-hidden="true" />{{ t('booking.openWhatsapp') }}</a>
      <RouterLink class="btn ghost block" :to="{ path: '/suivi', query: { ref: sent.reference } }">
        <TicketCheck :size="17" aria-hidden="true" />{{ t('track.title') }}
      </RouterLink>
      <button type="button" class="btn ghost block" @click="sent = null">{{ t('booking.another') }}</button>
    </div>
    <p class="small muted note"><ShieldCheck :size="19" class="accent" aria-hidden="true" />{{ t('booking.reassurance') }}</p>
  </form>
</template>
