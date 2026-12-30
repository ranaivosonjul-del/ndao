<script setup lang="ts">
import { LoaderCircle, Save, Smartphone } from '@lucide/vue';
import { onMounted, reactive, ref } from 'vue';
import { useI18n } from 'vue-i18n';
import { api } from '../api';
import { sectionIcons } from './icons';
import PageHeader from './PageHeader.vue';
import { ui } from './ui';

const { t } = useI18n();
const form = reactive({ mvolaNumber: '', mvolaName: '', depositPercent: 30, termsFr: '', termsEn: '' });
const loaded = ref(false);
const saving = ref(false);

onMounted(async () => {
  try {
    const data = await api.get('/admin/settings');
    for (const key of Object.keys(form) as (keyof typeof form)[]) (form as any)[key] = data[key];
    loaded.value = true;
  } catch (e) {
    ui.fail(e);
  }
});

async function save() {
  saving.value = true;
  try {
    await api.put('/admin/settings', { ...form, depositPercent: Number(form.depositPercent) });
    ui.notify(t('admin.saved'));
  } catch (e) {
    ui.fail(e);
  } finally {
    saving.value = false;
  }
}
</script>

<template>
  <PageHeader :icon="sectionIcons.settings" :title="t('admin.nav.settings')" :subtitle="t('admin.settings.lead')" />
  <form class="stack settings" @submit.prevent="save">
    <section class="card pad stack">
      <h2><Smartphone :size="20" aria-hidden="true" /> {{ t('admin.settings.payment') }}</h2>
      <div class="form-grid">
        <label class="field">
          {{ t('admin.settings.mvolaNumber') }}
          <input v-model="form.mvolaNumber" type="tel" maxlength="40" placeholder="034 00 000 00" autocomplete="off" />
        </label>
        <label class="field">
          {{ t('admin.settings.mvolaName') }}
          <input v-model="form.mvolaName" maxlength="150" autocomplete="off" />
        </label>
        <label class="field">
          {{ t('admin.settings.depositPercent') }}
          <input v-model.number="form.depositPercent" type="number" min="1" max="100" required />
          <small class="muted">{{ t('admin.settings.depositHint') }}</small>
        </label>
      </div>
    </section>

    <section class="card pad stack">
      <h2>{{ t('admin.settings.terms') }}</h2>
      <p class="muted small">{{ t('admin.settings.termsHint') }}</p>
      <label class="field">
        {{ t('admin.settings.termsFr') }}
        <textarea v-model="form.termsFr" rows="12" maxlength="20000" />
      </label>
      <label class="field">
        {{ t('admin.settings.termsEn') }}
        <textarea v-model="form.termsEn" rows="12" maxlength="20000" />
      </label>
    </section>

    <div class="row" style="justify-content: flex-end">
      <button class="btn" type="submit" :disabled="saving || !loaded">
        <component :is="saving ? LoaderCircle : Save" :size="17" :class="{ spin: saving }" aria-hidden="true" />{{ t('common.save') }}
      </button>
    </div>
  </form>
</template>

<style scoped>
.settings { max-width: 860px; }
.settings h2 { display: flex; align-items: center; gap: .5rem; margin: 0; }
</style>
