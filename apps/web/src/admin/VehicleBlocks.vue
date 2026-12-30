<script setup lang="ts">
import { CalendarClock, Pencil, Plus, Save, Trash2, Wrench, X } from '@lucide/vue';
import { reactive, ref } from 'vue';
import { useI18n } from 'vue-i18n';
import { api } from '../api';
import { isoDay, useAsync, useFormat } from '../utils';
import { ui } from './ui';

const props = defineProps<{ vehicleId: number }>();
const emit = defineEmits<{ change: [] }>();
const { t } = useI18n();
const { date, label } = useFormat();
const base = `/admin/vehicles/${props.vehicleId}/blocks`;
const { data: blocks, reload } = useAsync<any[]>(() => api.get(base));

const empty = () => ({ startDate: isoDay(1), endDate: isoDay(2), reason: 'MANUEL', note: '' });
const form = reactive(empty());
const editing = ref<number | null>(null);

function edit(block: any) {
  editing.value = block.id;
  Object.assign(form, { startDate: block.startDate, endDate: block.endDate, reason: block.reason, note: block.note });
}

function reset() {
  editing.value = null;
  Object.assign(form, empty());
}

async function save() {
  try {
    if (editing.value) await api.patch(`${base}/${editing.value}`, form);
    else await api.post(base, form);
    reset();
    await reload();
    emit('change');
    ui.notify(t('admin.saved'));
  } catch (e) {
    ui.fail(e);
  }
}

async function remove(id: number) {
  if (!(await ui.ask(t('admin.deleteTitle'), t('admin.blocks.confirmDelete')))) return;
  try {
    await api.delete(`${base}/${id}`);
    await reload();
    emit('change');
    ui.notify(t('admin.deleted'));
  } catch (e) {
    ui.fail(e);
  }
}
</script>

<template>
  <section class="sub">
    <h3><CalendarClock :size="18" aria-hidden="true" />{{ t('admin.blocks.title') }}</h3>
    <p v-if="blocks && !blocks.length" class="muted">{{ t('admin.blocks.empty') }}</p>
    <div v-for="b in blocks" :key="b.id" class="item">
      <span class="item-icon"><component :is="b.reason === 'MAINTENANCE' ? Wrench : CalendarClock" :size="17" aria-hidden="true" /></span>
      <div class="grow">
        <strong>{{ date(b.startDate) }} → {{ date(b.endDate) }}</strong>
        <span class="chip">{{ label('blockReason', b.reason) }}</span>
        <div class="muted small">{{ b.reservation ? t('admin.blocks.fromBooking', { ref: b.reservation.reference }) : b.note }}</div>
      </div>
      <div v-if="!b.reservationId" class="row">
        <button type="button" class="icon-btn" :aria-label="t('common.edit')" :title="t('common.edit')" @click="edit(b)"><Pencil :size="16" /></button>
        <button type="button" class="icon-btn danger" :aria-label="t('common.delete')" :title="t('common.delete')" @click="remove(b.id)"><Trash2 :size="16" /></button>
      </div>
    </div>
    <form class="form-grid" style="margin-top: 0.9rem" @submit.prevent="save">
      <label class="field">{{ t('admin.blocks.start') }}<input v-model="form.startDate" type="date" required /></label>
      <label class="field">{{ t('admin.blocks.end') }}<input v-model="form.endDate" type="date" :min="form.startDate" required /></label>
      <label class="field">
        {{ t('admin.blocks.reason') }}
        <select v-model="form.reason">
          <option value="MANUEL">{{ label('blockReason', 'MANUEL') }}</option>
          <option value="MAINTENANCE">{{ label('blockReason', 'MAINTENANCE') }}</option>
        </select>
      </label>
      <label class="field">{{ t('admin.blocks.note') }}<input v-model="form.note" maxlength="255" /></label>
      <div class="row wide">
        <button class="btn sm"><component :is="editing ? Save : Plus" :size="15" />{{ editing ? t('common.save') : t('common.add') }}</button>
        <button v-if="editing" type="button" class="btn sm ghost" @click="reset"><X :size="15" />{{ t('common.cancel') }}</button>
      </div>
    </form>
  </section>
</template>
