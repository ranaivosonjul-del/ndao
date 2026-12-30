<script setup lang="ts">
import {
  Ban,
  Banknote,
  CalendarDays,
  CalendarPlus,
  Check,
  CircleCheck,
  ChevronLeft,
  ChevronRight,
  Copy,
  Eye,
  FileDown,
  IdCard,
  Inbox,
  Layers,
  MessageCircle,
  Pencil,
  Plus,
  Search,
  Send,
  Star,
  Trash2,
  Users,
  Wallet,
} from '@lucide/vue';
import { computed, onMounted, ref, watch } from 'vue';
import { useI18n } from 'vue-i18n';
import { useRoute } from 'vue-router';
import { api, download, query } from '../api';
import Modal from '../components/Modal.vue';
import { isoDay, useAsync, useFormat } from '../utils';
import Badge from './Badge.vue';
import { initials, PAYMENT_METHODS, sectionIcons, STATUSES, statusMeta } from './icons';
import PageHeader from './PageHeader.vue';
import ReservationForm from './ReservationForm.vue';
import { refreshStats, stats } from './stats';
import { ui } from './ui';

const { t, locale } = useI18n();
const { eur, mga, date, label } = useFormat();
const route = useRoute();

const q = ref(String(route.query.q ?? ''));
const status = ref(String(route.query.status ?? ''));
const source = ref('');
const from = ref('');
const to = ref('');
const page = ref(1);
watch([q, status, source, from, to], () => (page.value = 1));

const { data, error, reload } = useAsync<any>(() =>
  api.get(
    `/admin/reservations${query({ q: q.value, status: status.value, source: source.value, from: from.value, to: to.value, page: page.value, limit: 20 })}`,
  ),
);
const pages = computed(() => Math.max(1, Math.ceil((data.value?.total ?? 0) / 20)));

const counts = computed<Record<string, number>>(() => stats.data?.byStatus ?? {});
const totalCount = computed(() => Object.values(counts.value).reduce((a, b) => a + b, 0));

/** Doublons / chevauchements, par id de réservation. */
const alerts = ref<Record<number, { duplicates: string[]; overlaps: string[]; taken: string[] }>>({});
async function loadAlerts() {
  try {
    alerts.value = await api.get('/admin/reservations/alerts');
  } catch {
    alerts.value = {}; // les signaux sont un confort : on ne bloque pas la liste
  }
}
onMounted(loadAlerts);
const alertOf = (r: any) => alerts.value[r.id];

const detail = ref<any>(null);
const editing = ref<{ record: any } | null>(route.query.new ? { record: null } : null);

async function load(id: number) {
  return api.get(`/admin/reservations/${id}`);
}

async function refresh() {
  await Promise.all([reload(), refreshStats(), loadAlerts()]);
}

async function show(row: any) {
  try {
    detail.value = await load(row.id);
  } catch (e) {
    ui.fail(e);
  }
}

async function edit(row: any) {
  try {
    editing.value = { record: await load(row.id) };
    detail.value = null;
  } catch (e) {
    ui.fail(e);
  }
}

async function confirmBooking(row: any) {
  const ok = await ui.ask(t('admin.res.markConfirmed'), t('admin.res.confirmText', { ref: row.reference }), false);
  if (!ok) return;
  try {
    const updated = await api.post(`/admin/reservations/${row.id}/confirm`);
    if (detail.value?.id === row.id) detail.value = updated;
    ui.notify(t('admin.res.confirmed'));
    await refresh();
    // Le clic sur « Envoyer » ouvre WhatsApp avec le message de confirmation.
    const send = await ui.ask(
      t('admin.res.sendConfirmation'),
      t('admin.res.sendConfirmationAsk', { ref: row.reference }),
      false,
      { ok: t('admin.res.send'), cancel: t('admin.res.later') },
    );
    if (send) await whatsapp(row);
  } catch (e) {
    ui.fail(e);
  }
}

async function refuse(row: any) {
  if (!(await ui.ask(t('admin.res.refuse'), t('admin.res.refuseText', { ref: row.reference })))) return;
  try {
    const { reservation, url } = await api.post(`/admin/reservations/${row.id}/refuse`, { reason: 'UNAVAILABLE' });
    if (detail.value?.id === row.id) detail.value = reservation;
    ui.notify(t('admin.res.refused'));
    await refresh();
    const send = await ui.ask(t('admin.res.sendRefusal'), t('admin.res.sendRefusalAsk', { ref: row.reference }), false, {
      ok: t('admin.res.send'),
      cancel: t('admin.res.later'),
    });
    if (send) window.open(url, '_blank', 'noopener');
  } catch (e) {
    ui.fail(e);
  }
}

async function remove(row: any) {
  if (!(await ui.ask(t('admin.deleteTitle'), t('admin.deleteText', { name: row.reference })))) return;
  try {
    await api.delete(`/admin/reservations/${row.id}`);
    ui.notify(t('admin.deleted'));
    await refresh();
  } catch (e) {
    ui.fail(e);
  }
}

async function whatsapp(row: any, kind = '') {
  const popup = window.open('', '_blank');
  try {
    const { url } = await api.get(`/admin/reservations/${row.id}/whatsapp${query({ kind })}`);
    if (popup) {
      popup.opener = null;
      popup.location.href = url;
    } else location.assign(url);
  } catch (e) {
    popup?.close();
    ui.fail(e);
  }
}

const WHATSAPP_LABEL: Record<string, string> = {
  CONFIRMEE: 'admin.res.sendConfirmation',
  ANNULEE: 'admin.res.sendRefusal',
  DEVIS_ENVOYE: 'admin.res.resendQuote',
  ACOMPTE_RECU: 'admin.res.paymentSent',
};
const whatsappLabel = (r: any) => t(WHATSAPP_LABEL[r.status] ?? 'admin.res.whatsapp');

// --- Devis, paiements, chauffeur, reçu, avis ---------------------------------------------------
const settings = ref<{ depositPercent: number }>({ depositPercent: 30 });
const { data: drivers } = useAsync<any>(() => api.get('/admin/drivers?limit=200&isActive=true'));
onMounted(async () => {
  try {
    settings.value = await api.get('/admin/settings');
  } catch {
    // le pourcentage par défaut suffit à l'affichage
  }
});

const paid = (r: any): number => (r.payments ?? []).reduce((sum: number, p: any) => sum + p.amountMga, 0);
const balance = (r: any): number => Math.max(0, r.totalMga - paid(r));
const depositOf = (r: any): number => r.depositMga > 0 ? r.depositMga : Math.round((r.totalMga * settings.value.depositPercent) / 100);

/** Ouvre WhatsApp après une question : le clic sur « Envoyer » est le geste qui autorise la nouvelle fenêtre. */
async function offerWhatsapp(title: string, message: string, url: string) {
  const send = await ui.ask(title, message, false, { ok: t('admin.res.send'), cancel: t('admin.res.later') });
  if (send) window.open(url, '_blank', 'noopener');
}

function apply(updated: any) {
  if (detail.value?.id === updated.id) detail.value = updated;
}

async function sendQuote(row: any) {
  const percent = settings.value.depositPercent;
  const amount = mga(Math.round((row.totalMga * percent) / 100));
  if (!(await ui.ask(t('admin.res.sendQuote'), t('admin.res.sendQuoteText', { ref: row.reference, percent, amount }), false))) return;
  try {
    const { reservation, url } = await api.post(`/admin/reservations/${row.id}/send-quote`, {});
    apply(reservation);
    ui.notify(t('admin.res.quoteSent'));
    await refresh();
    await offerWhatsapp(t('admin.res.sendQuote'), t('admin.res.quoteSent'), url);
  } catch (e) {
    ui.fail(e);
  }
}

const paying = ref<null | { row: any; amount: number; method: string; note: string; date: string; saving: boolean }>(null);

function openPayment(row: any) {
  const waiting = ['EN_ATTENTE_WHATSAPP', 'DEVIS_ENVOYE'].includes(row.status);
  const amount = waiting ? Math.max(depositOf(row) - paid(row), 1) : Math.max(balance(row), 1);
  paying.value = { row, amount, method: 'MVOLA', note: '', date: isoDay(), saving: false };
}

async function savePayment() {
  const form = paying.value;
  if (!form) return;
  form.saving = true;
  try {
    const { reservation, url } = await api.post(`/admin/reservations/${form.row.id}/payments`, {
      amountMga: form.amount,
      method: form.method,
      note: form.note || undefined,
      receivedAt: form.date,
    });
    paying.value = null;
    apply(reservation);
    ui.notify(t('admin.res.paymentSaved'));
    await refresh();
    await offerWhatsapp(t('admin.res.paymentSent'), t('admin.res.paymentSentAsk'), url);
  } catch (e) {
    form.saving = false;
    ui.fail(e);
  }
}

async function removePayment(row: any, payment: any) {
  if (!(await ui.ask(t('admin.res.removePayment'), t('admin.res.removePaymentText', { amount: mga(payment.amountMga) })))) return;
  try {
    apply(await api.delete(`/admin/reservations/${row.id}/payments/${payment.id}`));
    await refresh();
  } catch (e) {
    ui.fail(e);
  }
}

const driverChoice = ref<number | ''>('');
watch(detail, (d) => (driverChoice.value = d?.driverId ?? ''));

async function assignDriver(row: any) {
  try {
    apply(await api.put(`/admin/reservations/${row.id}/driver`, { driverId: driverChoice.value || null }));
    ui.notify(t('admin.res.driverSaved'));
  } catch (e) {
    ui.fail(e);
  }
}

async function sendMission(row: any) {
  const popup = window.open('', '_blank');
  try {
    const { url } = await api.get(`/admin/reservations/${row.id}/driver-whatsapp`);
    if (popup) {
      popup.opener = null;
      popup.location.href = url;
    } else location.assign(url);
  } catch (e) {
    popup?.close();
    ui.fail(e);
  }
}

async function receipt(row: any) {
  try {
    await download('GET', `/admin/reservations/${row.id}/receipt`, `${row.reference}.pdf`);
  } catch (e) {
    ui.fail(e);
  }
}

/** Un avis se demande quand le voyage est terminé. */
const canAskReview = (r: any) => r.status === 'CONFIRMEE' && r.endDate < isoDay();

/** Action suivante du dossier, affichée en un clic dans la liste. */
function nextStep(r: any): null | { label: string; icon: any; run: (row: any) => void } {
  if (r.status === 'EN_ATTENTE_WHATSAPP') return { label: t('admin.res.sendQuote'), icon: Send, run: sendQuote };
  if (r.status === 'DEVIS_ENVOYE') return { label: t('admin.res.depositReceived'), icon: Wallet, run: openPayment };
  if (r.status === 'ACOMPTE_RECU') return { label: t('admin.res.markConfirmed'), icon: Check, run: confirmBooking };
  return null;
}

function saved() {
  editing.value = null;
  void refresh();
}

const confirmable = (r: any) => !['CONFIRMEE', 'ANNULEE'].includes(r.status);
const refusable = (r: any) => r.status !== 'ANNULEE';
/** Avancement du dossier, hors annulation. */
const STEPS = STATUSES.filter((s) => s !== 'ANNULEE');
</script>

<template>
  <PageHeader :icon="sectionIcons.reservations" :title="t('admin.nav.reservations')" :subtitle="data && t('admin.total', data.total)">
    <button class="btn" @click="editing = { record: null }"><Plus :size="17" />{{ t('admin.res.new') }}</button>
  </PageHeader>

  <div class="tabs-bar" role="group" :aria-label="t('admin.field.status')">
    <button type="button" :aria-pressed="!status" @click="status = ''">
      {{ t('common.all') }} <span class="count">{{ totalCount }}</span>
    </button>
    <button v-for="s in STATUSES" :key="s" type="button" :aria-pressed="status === s" @click="status = s">
      <component :is="statusMeta[s].icon" :size="15" aria-hidden="true" />
      {{ label('status', s) }} <span class="count">{{ counts[s] ?? 0 }}</span>
    </button>
  </div>

  <div class="card filters">
    <label class="search">
      <Search :size="17" aria-hidden="true" />
      <input v-model.lazy="q" type="search" :placeholder="t('common.search')" :aria-label="t('common.search')" />
    </label>
    <select v-model="source" :aria-label="t('admin.res.source')">
      <option value="">{{ t('admin.res.source') }} : {{ t('common.all') }}</option>
      <option value="SITE">{{ label('source', 'SITE') }}</option>
      <option value="ADMIN">{{ label('source', 'ADMIN') }}</option>
    </select>
    <label class="inline">{{ t('admin.blocks.start') }}<input v-model="from" type="date" /></label>
    <label class="inline">{{ t('admin.blocks.end') }}<input v-model="to" type="date" /></label>
  </div>

  <p v-if="error" class="notice danger">{{ error.message }}</p>
  <div class="card table-wrap">
    <table class="data">
      <thead>
        <tr>
          <th>{{ t('admin.res.reference') }}</th>
          <th>{{ t('admin.res.client') }}</th>
          <th>{{ t('admin.res.trip') }}</th>
          <th>{{ t('admin.res.dates') }}</th>
          <th>{{ t('admin.res.receivedOn') }}</th>
          <th>{{ t('admin.res.amount') }}</th>
          <th>{{ t('admin.field.status') }}</th>
          <th class="right">{{ t('common.actions') }}</th>
        </tr>
      </thead>
      <tbody>
        <tr v-for="(row, i) in data?.items" :key="row.id" :style="{ '--i': i }">
          <td><a href="#" @click.prevent="show(row)">{{ row.reference }}</a></td>
          <td class="tight">
            <div class="person">
              <span class="avatar">{{ initials(row.customerName) }}</span>
              <div>{{ row.customerName }}<div class="muted small">{{ row.customerPhone }}</div></div>
            </div>
          </td>
          <td>{{ row.tripLabel }}<div class="muted small">{{ row.vehicleName }}</div></td>
          <td class="tight">{{ date(row.startDate) }}<div class="muted small">→ {{ date(row.endDate) }}</div></td>
          <td class="tight">{{ date(row.createdAt) }}<div class="muted small">{{ label('source', row.source) }}</div></td>
          <td class="tight">
            {{ eur(row.totalEur) }}<div class="muted small">{{ mga(row.totalMga) }}</div>
            <div v-if="paid(row) > 0" class="small" :class="balance(row) === 0 ? 'ok-text' : 'muted'">
              {{ balance(row) === 0 ? t('admin.res.settled') : `${t('admin.res.paid')} ${mga(paid(row))}` }}
            </div>
          </td>
          <td>
            <Badge :tone="statusMeta[row.status].tone" :icon="statusMeta[row.status].icon">{{ label('status', row.status) }}</Badge>
            <div v-if="alertOf(row) && row.status !== 'ANNULEE'" class="alerts">
              <Badge v-if="alertOf(row).duplicates.length" tone="warn" :icon="Copy" :title="t('admin.res.duplicateHint', { refs: alertOf(row).duplicates.join(', ') })">{{ t('admin.res.duplicate') }}</Badge>
              <Badge v-if="alertOf(row).taken.length" tone="danger" :icon="Ban" :title="t('admin.res.takenHint', { refs: alertOf(row).taken.join(', ') })">{{ t('admin.res.taken') }}</Badge>
              <Badge v-else-if="alertOf(row).overlaps.length" tone="warn" :icon="Layers" :title="t('admin.res.overlapHint', { refs: alertOf(row).overlaps.join(', ') })">{{ t('admin.res.overlap') }}</Badge>
            </div>
          </td>
          <td class="actions">
            <button class="icon-btn whatsapp" :aria-label="whatsappLabel(row)" :title="whatsappLabel(row)" @click="whatsapp(row)">
              <MessageCircle :size="17" />
            </button>
            <button
              v-if="nextStep(row)"
              class="icon-btn primary"
              :aria-label="nextStep(row)!.label"
              :title="nextStep(row)!.label"
              @click="nextStep(row)!.run(row)"
            >
              <component :is="nextStep(row)!.icon" :size="17" />
            </button>
            <button
              v-if="refusable(row)"
              class="icon-btn danger"
              :aria-label="t('admin.res.refuse')"
              :title="t('admin.res.refuse')"
              @click="refuse(row)"
            >
              <Ban :size="17" />
            </button>
            <button class="icon-btn" :aria-label="t('admin.res.details')" :title="t('admin.res.details')" @click="show(row)">
              <Eye :size="17" />
            </button>
            <button class="icon-btn" :aria-label="t('common.edit')" :title="t('common.edit')" @click="edit(row)">
              <Pencil :size="17" />
            </button>
            <button class="icon-btn danger" :aria-label="t('common.delete')" :title="t('common.delete')" @click="remove(row)">
              <Trash2 :size="17" />
            </button>
          </td>
        </tr>
        <tr v-if="data && !data.items.length">
          <td colspan="8">
            <div class="empty"><Inbox :size="44" aria-hidden="true" /><p>{{ t('admin.empty') }}</p></div>
          </td>
        </tr>
        <template v-if="!data && !error">
          <tr v-for="n in 4" :key="`s${n}`"><td colspan="8"><span class="skeleton" /></td></tr>
        </template>
      </tbody>
    </table>
  </div>
  <div v-if="pages > 1" class="pager">
    <button class="btn sm ghost" :disabled="page <= 1" @click="page--"><ChevronLeft :size="15" />{{ t('admin.previous') }}</button>
    <span>{{ t('admin.page', { page, pages }) }}</span>
    <button class="btn sm ghost" :disabled="page >= pages" @click="page++">{{ t('admin.next') }}<ChevronRight :size="15" /></button>
  </div>

  <Modal v-if="detail" :title="`${t('admin.res.details')} · ${detail.reference}`" :icon="sectionIcons.reservations" @close="detail = null">
    <div class="stack">
      <div class="row between">
        <Badge :tone="statusMeta[detail.status].tone" :icon="statusMeta[detail.status].icon">{{ label('status', detail.status) }}</Badge>
        <span class="muted small">{{ label('source', detail.source) }} · {{ date(detail.createdAt) }}</span>
      </div>
      <ol v-if="detail.status !== 'ANNULEE'" class="steps">
        <li v-for="(s, i) in STEPS" :key="s" :class="{ done: i <= STEPS.indexOf(detail.status) }">
          <span><component :is="statusMeta[s].icon" :size="16" aria-hidden="true" /></span>
          {{ label('status', s) }}
        </li>
      </ol>
      <div class="facts">
        <div class="fact"><span class="small"><Users :size="14" /> {{ t('admin.res.client') }}</span><strong>{{ detail.customerName }}</strong>{{ detail.customerPhone }}</div>
        <div class="fact"><span class="small"><CalendarDays :size="14" /> {{ t('admin.res.dates') }}</span><strong>{{ date(detail.startDate) }}</strong>→ {{ date(detail.endDate) }}</div>
        <div class="fact"><span class="small"><Users :size="14" /> {{ t('booking.travelers') }}</span><strong>{{ detail.travelers }}</strong></div>
      </div>
      <p><strong>{{ detail.tripLabel }}</strong><br />{{ detail.vehicleName ?? t('booking.noVehicle') }}</p>
      <ul v-if="detail.stays.length">
        <li v-for="s in detail.stays" :key="s.accommodationId + s.checkIn">{{ s.name }} — {{ date(s.checkIn) }} → {{ date(s.checkOut) }} ({{ t('detail.rooms', { n: s.rooms }) }})</li>
      </ul>
      <table class="lines">
        <tbody>
          <tr v-for="(line, i) in detail.priceLines" :key="i">
            <td>{{ locale === 'en' ? line.labelEn : line.labelFr }} × {{ line.quantity }}</td>
            <td>{{ eur(line.totalEur) }}</td>
          </tr>
        </tbody>
      </table>
      <div class="total">
        <span><Wallet :size="16" /> {{ t('admin.res.amount') }} <span v-if="detail.priceOverridden" class="chip warn">{{ t('admin.res.negotiated') }}</span></span>
        <span class="right"><strong>{{ eur(detail.totalEur) }}</strong><br />{{ mga(detail.totalMga) }}</span>
      </div>
      <section v-if="detail.status !== 'ANNULEE' || detail.payments.length" class="stack">
        <h3 class="section-title"><Banknote :size="15" aria-hidden="true" />{{ t('admin.res.payments') }}</h3>
        <div class="money-line">
          <span v-if="depositOf(detail) > 0">{{ t('admin.res.deposit') }} : <strong>{{ mga(depositOf(detail)) }}</strong></span>
          <span>{{ t('admin.res.paid') }} : <strong>{{ mga(paid(detail)) }}</strong></span>
          <Badge v-if="paid(detail) > 0 && balance(detail) === 0" tone="ok" :icon="CircleCheck">{{ t('admin.res.settled') }}</Badge>
          <span v-else-if="paid(detail) > 0">{{ t('admin.res.balance') }} : <strong>{{ mga(balance(detail)) }}</strong></span>
        </div>
        <ul v-if="detail.payments.length" class="pay-list">
          <li v-for="p in detail.payments" :key="p.id">
            <span>{{ date(p.receivedAt) }} · {{ label('paymentMethod', p.method) }}<span v-if="p.note" class="muted small"> · {{ p.note }}</span></span>
            <strong>{{ mga(p.amountMga) }}</strong>
            <button class="icon-btn danger" :aria-label="t('admin.res.removePayment')" :title="t('admin.res.removePayment')" @click="removePayment(detail, p)"><Trash2 :size="15" /></button>
          </li>
        </ul>
        <p v-else class="muted small">{{ t('admin.res.noPayments') }}</p>
      </section>
      <section v-if="detail.status !== 'ANNULEE'" class="stack">
        <h3 class="section-title"><IdCard :size="15" aria-hidden="true" />{{ t('admin.res.driver') }}</h3>
        <div class="driver-box">
          <select v-model="driverChoice" :aria-label="t('admin.res.driver')">
            <option value="">{{ t('admin.res.noDriver') }}</option>
            <option v-for="d in drivers?.items" :key="d.id" :value="d.id">{{ d.fullName }}</option>
          </select>
          <button class="btn sm" :disabled="driverChoice === (detail.driverId ?? '')" @click="assignDriver(detail)">{{ t('admin.res.assign') }}</button>
          <button v-if="detail.driverId" class="btn sm whatsapp" @click="sendMission(detail)"><MessageCircle :size="15" />{{ t('admin.res.sendMission') }}</button>
        </div>
      </section>
      <div v-if="alertOf(detail) && detail.status !== 'ANNULEE'" class="stack">
        <p v-if="alertOf(detail).taken.length" class="notice danger"><strong>{{ t('admin.res.taken') }}</strong><br />{{ t('admin.res.takenHint', { refs: alertOf(detail).taken.join(', ') }) }}</p>
        <p v-else-if="alertOf(detail).overlaps.length" class="notice warn"><strong>{{ t('admin.res.overlap') }}</strong><br />{{ t('admin.res.overlapHint', { refs: alertOf(detail).overlaps.join(', ') }) }}</p>
        <p v-if="alertOf(detail).duplicates.length" class="notice warn"><strong>{{ t('admin.res.duplicate') }}</strong><br />{{ t('admin.res.duplicateHint', { refs: alertOf(detail).duplicates.join(', ') }) }}</p>
      </div>
      <p v-if="detail.message" class="notice"><strong>{{ t('admin.res.message') }}</strong><br />{{ detail.message }}</p>
      <p v-if="detail.adminNotes" class="notice warn"><strong>{{ t('admin.res.notes') }}</strong><br />{{ detail.adminNotes }}</p>
      <div class="row" style="justify-content: flex-end">
        <button class="btn whatsapp" @click="whatsapp(detail)"><MessageCircle :size="17" />{{ whatsappLabel(detail) }}</button>
        <button v-if="['EN_ATTENTE_WHATSAPP', 'DEVIS_ENVOYE'].includes(detail.status)" class="btn" @click="sendQuote(detail)"><Send :size="17" />{{ t(detail.status === 'DEVIS_ENVOYE' ? 'admin.res.resendQuote' : 'admin.res.sendQuote') }}</button>
        <button v-if="detail.status !== 'ANNULEE'" class="btn" @click="openPayment(detail)"><Banknote :size="17" />{{ t('admin.res.addPayment') }}</button>
        <button class="btn ghost" @click="receipt(detail)"><FileDown :size="16" />{{ t('admin.res.receipt') }}</button>
        <button v-if="canAskReview(detail)" class="btn ghost" @click="whatsapp(detail, 'review')"><Star :size="16" />{{ t('admin.res.askReview') }}</button>
        <button v-if="confirmable(detail)" class="btn" @click="confirmBooking(detail)"><Check :size="17" />{{ t('admin.res.markConfirmed') }}</button>
        <button v-if="refusable(detail)" class="btn danger" @click="refuse(detail)"><Ban :size="17" />{{ t('admin.res.refuse') }}</button>
        <button class="btn ghost" @click="edit(detail)"><Pencil :size="16" />{{ t('common.edit') }}</button>
      </div>
    </div>
  </Modal>

  <Modal v-if="paying" :title="t('admin.res.paymentTitle', { ref: paying.row.reference })" :icon="Banknote" narrow @close="paying = null">
    <form class="stack" @submit.prevent="savePayment">
      <p class="notice">
        {{ t('admin.res.paymentHint', { deposit: mga(depositOf(paying.row)) }) }}
        <template v-if="paid(paying.row) > 0"><br />{{ t('admin.res.paymentBalanceHint', { balance: mga(balance(paying.row)) }) }}</template>
      </p>
      <label class="field">{{ t('admin.res.paymentAmount') }}<input v-model.number="paying.amount" type="number" min="1" step="1" required /></label>
      <label class="field">
        {{ t('admin.res.paymentMethod') }}
        <select v-model="paying.method"><option v-for="m in PAYMENT_METHODS" :key="m" :value="m">{{ label('paymentMethod', m) }}</option></select>
      </label>
      <label class="field">{{ t('admin.res.paymentNote') }}<input v-model="paying.note" maxlength="200" autocomplete="off" /></label>
      <label class="field">{{ t('admin.res.paymentDate') }}<input v-model="paying.date" type="date" required /></label>
      <div class="row form-actions">
        <button type="button" class="btn ghost" @click="paying = null">{{ t('common.cancel') }}</button>
        <button type="submit" class="btn" :disabled="paying.saving"><Banknote :size="17" />{{ t('common.save') }}</button>
      </div>
    </form>
  </Modal>

  <Modal v-if="editing" :title="editing.record?.reference ?? t('admin.res.new')" :icon="editing.record ? Pencil : CalendarPlus" @close="editing = null">
    <ReservationForm :record="editing.record" @saved="saved" @close="editing = null" />
  </Modal>
</template>
