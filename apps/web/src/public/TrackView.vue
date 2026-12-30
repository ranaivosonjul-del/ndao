<script setup lang="ts">
/** Suivi d'une demande sans compte : référence + numéro WhatsApp. */
import { Download, LoaderCircle, MessageCircle, RefreshCw, Search, Star, TicketCheck } from '@lucide/vue';
import { computed, reactive, ref } from 'vue';
import { useI18n } from 'vue-i18n';
import { useRoute } from 'vue-router';
import { STATUSES, statusMeta } from '../admin/icons';
import { api, ApiError, download } from '../api';
import Stars from '../components/Stars.vue';
import { useAsync, useFormat } from '../utils';
import PageHead from './PageHead.vue';

const { t } = useI18n();
const { eur, mga, date } = useFormat();
const route = useRoute();
const { data: config } = useAsync(() => api.get<{ whatsappNumber: string }>('/public/config'));

const form = reactive({ reference: String(route.query.ref ?? ''), phone: '' });
const booking = ref<any>(null);
const errorKey = ref('');
const errorText = ref('');
const loading = ref(false);

const steps = STATUSES.filter((s) => s !== 'ANNULEE');
const reached = computed(() => steps.indexOf(booking.value?.status));
const contactUrl = computed(
  () =>
    config.value &&
    `https://wa.me/${config.value.whatsappNumber}?text=${encodeURIComponent(t('track.contactText', { ref: booking.value?.reference }))}`,
);

const reviewForm = reactive({ rating: 0, comment: '' });
const reviewSent = ref(false);
const reviewError = ref('');

async function submitReview() {
  reviewError.value = '';
  try {
    await api.post('/reservations/review', {
      reference: booking.value.reference,
      phone: form.phone,
      rating: reviewForm.rating,
      comment: reviewForm.comment,
    });
    reviewSent.value = true;
    booking.value.canReview = false;
  } catch (e) {
    reviewError.value = (e as Error).message;
  }
}

async function downloadReceipt() {
  try {
    await download('POST', '/reservations/receipt', `${booking.value.reference}.pdf`, {
      reference: booking.value.reference,
      phone: form.phone,
    });
  } catch (e) {
    errorText.value = (e as Error).message;
  }
}

async function search() {
  loading.value = true;
  reviewSent.value = false;
  errorKey.value = errorText.value = '';
  try {
    booking.value = await api.post('/reservations/track', { ...form });
  } catch (e) {
    booking.value = null;
    const status = e instanceof ApiError ? e.status : 0;
    if (status === 404) errorKey.value = 'track.notFound';
    else if (status === 429) errorKey.value = 'track.tooMany';
    else errorText.value = (e as Error).message;
  } finally {
    loading.value = false;
  }
}
</script>

<template>
  <div class="container">
    <PageHead :icon="TicketCheck" :title="t('track.title')" :lead="t('track.lead')" />
    <div class="track">
      <form class="card pad stack" @submit.prevent="search">
        <div class="form-grid">
          <label class="field">
            {{ t('track.reference') }}
            <input v-model.trim="form.reference" required maxlength="20" placeholder="NV-261230-ABCD" autocapitalize="characters" autocomplete="off" />
          </label>
          <label class="field">
            {{ t('booking.phone') }}
            <input v-model="form.phone" type="tel" required autocomplete="tel" :placeholder="t('booking.phonePlaceholder')" />
          </label>
        </div>
        <button class="btn" type="submit" :disabled="loading">
          <component :is="loading ? LoaderCircle : Search" :size="17" :class="{ spin: loading }" aria-hidden="true" />
          {{ t('track.submit') }}
        </button>
        <p v-if="errorKey || errorText" class="notice danger" role="alert">{{ errorKey ? t(errorKey) : errorText }}</p>
      </form>

      <section v-if="booking" class="card pad stack" aria-live="polite">
        <div class="state" :class="{ ok: booking.status === 'CONFIRMEE', off: booking.status === 'ANNULEE' }">
          <component :is="statusMeta[booking.status as keyof typeof statusMeta].icon" :size="40" aria-hidden="true" />
          <div>
            <strong>{{ t(`track.status.v${booking.status}`) }}</strong>
            <p>{{ t(`track.hint.v${booking.status}`) }}</p>
          </div>
        </div>
        <!-- Masquée une fois confirmée : on cocherait des étapes (acompte) peut-être jamais franchies. -->
        <ol v-if="!['CONFIRMEE', 'ANNULEE'].includes(booking.status)" class="progress">
          <li v-for="(s, i) in steps" :key="s" :class="{ done: i <= reached }" :aria-current="i === reached ? 'step' : undefined">
            <span><component :is="statusMeta[s].icon" :size="17" aria-hidden="true" /></span>
            {{ t(`track.status.v${s}`) }}
          </li>
        </ol>
        <div>
          <h2>{{ booking.tripLabel }}</h2>
          <p class="muted small">{{ booking.reference }}</p>
          <p>{{ date(booking.startDate) }} → {{ date(booking.endDate) }} · {{ t('booking.travelers') }} : {{ booking.travelers }}</p>
          <p v-if="booking.vehicleName">{{ booking.vehicleName }}</p>
          <ul v-if="booking.stays.length">
            <li v-for="s in booking.stays" :key="s.name + s.checkIn">{{ s.name }} — {{ date(s.checkIn) }} → {{ date(s.checkOut) }}</li>
          </ul>
        </div>
        <div class="total">
          <span>{{ t(booking.status === 'CONFIRMEE' ? 'track.amount' : 'track.estimate') }}</span>
          <span class="right"><strong>{{ eur(booking.totalEur) }}</strong><br /><span class="muted">{{ mga(booking.totalMga) }}</span></span>
        </div>
        <div v-if="booking.payment.instructions" class="notice pay-how">
          <strong>{{ t('track.pay.howTitle') }}</strong><br />
          {{
            t('track.pay.howText', {
              amount: mga(booking.payment.depositMga),
              number: booking.payment.instructions.number,
              name: booking.payment.instructions.name ? t('track.pay.inName', { name: booking.payment.instructions.name }) : '',
              ref: booking.reference,
            })
          }}
        </div>
        <div v-if="booking.payment.paidMga > 0" class="stack pay-summary">
          <div class="row between"><span>{{ t('track.pay.paid') }}</span><strong>{{ mga(booking.payment.paidMga) }}</strong></div>
          <div v-if="booking.payment.balanceMga > 0" class="row between"><span>{{ t('track.pay.balance') }}</span><strong>{{ mga(booking.payment.balanceMga) }}</strong></div>
          <p v-else class="notice success">{{ t('track.pay.settled') }}</p>
        </div>
        <div class="row">
          <button v-if="booking.status !== 'ANNULEE'" type="button" class="btn ghost" @click="downloadReceipt">
            <Download :size="16" aria-hidden="true" />{{ t('track.download') }}
          </button>
          <a v-if="contactUrl" class="btn whatsapp" :href="contactUrl" target="_blank" rel="noopener">
            <MessageCircle :size="17" aria-hidden="true" />{{ t('track.contact') }}
          </a>
          <button type="button" class="btn ghost" :disabled="loading" @click="search">
            <RefreshCw :size="16" aria-hidden="true" />{{ t('track.refresh') }}
          </button>
        </div>
      </section>

      <section v-if="booking && (booking.canReview || reviewSent || booking.reviewed)" class="card pad stack">
        <h2><Star :size="22" aria-hidden="true" />{{ t('track.review.title') }}</h2>
        <p v-if="reviewSent" class="notice success" role="status">{{ t('track.review.thanks') }}</p>
        <p v-else-if="booking.reviewed" class="muted">{{ t('track.review.already') }}</p>
        <form v-else class="stack" @submit.prevent="submitReview">
          <p class="muted">{{ t('track.review.lead') }}</p>
          <fieldset class="rating">
            <legend>{{ t('track.review.rating') }}</legend>
            <button v-for="n in 5" :key="n" type="button" :aria-label="t('track.review.stars', { n })" :aria-pressed="reviewForm.rating === n" @click="reviewForm.rating = n">
              <Star :size="32" :fill="n <= reviewForm.rating ? 'currentColor' : 'none'" aria-hidden="true" />
            </button>
          </fieldset>
          <label class="field">
            {{ t('track.review.comment') }}
            <textarea v-model="reviewForm.comment" rows="3" maxlength="1000" />
          </label>
          <p v-if="reviewError" class="notice danger" role="alert">{{ reviewError }}</p>
          <button class="btn" type="submit" :disabled="!reviewForm.rating">{{ t('track.review.send') }}</button>
        </form>
        <Stars v-if="reviewForm.rating && reviewSent" :value="reviewForm.rating" />
      </section>
    </div>
  </div>
</template>

<style scoped>
.pay-how { line-height: 1.55; }
.pay-summary { gap: .35rem; }
.rating { display: flex; gap: .2rem; border: 0; margin: 0; padding: 0; }
.rating legend { padding: 0; margin-bottom: .3rem; font-size: .85rem; color: var(--muted); }
.rating button { background: none; border: 0; padding: .15rem; color: #c98a00; cursor: pointer; border-radius: 8px; }
.rating button:hover { transform: scale(1.12); }
.rating button:focus-visible { outline: 2px solid var(--azur); }
</style>
