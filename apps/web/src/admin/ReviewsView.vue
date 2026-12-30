<script setup lang="ts">
import { Eye, EyeOff, Inbox, Trash2 } from '@lucide/vue';
import { computed, ref } from 'vue';
import { useI18n } from 'vue-i18n';
import { api, query } from '../api';
import Stars from '../components/Stars.vue';
import { useAsync, useFormat } from '../utils';
import Badge from './Badge.vue';
import { sectionIcons } from './icons';
import PageHeader from './PageHeader.vue';
import { ui } from './ui';

const { t } = useI18n();
const { date } = useFormat();
const filter = ref<'' | 'false' | 'true'>('false');
const { data, error, reload } = useAsync<any>(() => api.get(`/admin/reviews${query({ isPublished: filter.value, limit: 100 })}`));
const items = computed<any[]>(() => data.value?.items ?? []);

async function setPublished(review: any, isPublished: boolean) {
  try {
    await api.patch(`/admin/reviews/${review.id}`, { isPublished });
    await reload();
  } catch (e) {
    ui.fail(e);
  }
}

async function remove(review: any) {
  if (!(await ui.ask(t('admin.deleteTitle'), t('admin.deleteText', { name: review.displayName })))) return;
  try {
    await api.delete(`/admin/reviews/${review.id}`);
    ui.notify(t('admin.deleted'));
    await reload();
  } catch (e) {
    ui.fail(e);
  }
}
</script>

<template>
  <PageHeader :icon="sectionIcons.reviews" :title="t('admin.nav.reviews')" :subtitle="t('admin.reviews.lead')" />
  <div class="tabs-bar" role="group">
    <button type="button" :aria-pressed="filter === 'false'" @click="filter = 'false'">{{ t('admin.reviews.pending') }}</button>
    <button type="button" :aria-pressed="filter === 'true'" @click="filter = 'true'">{{ t('admin.reviews.published') }}</button>
    <button type="button" :aria-pressed="filter === ''" @click="filter = ''">{{ t('common.all') }}</button>
  </div>
  <p v-if="error" class="notice danger">{{ error.message }}</p>
  <div class="stack">
    <article v-for="r in items" :key="r.id" class="card pad review">
      <div class="row between">
        <div>
          <strong>{{ r.displayName }}</strong>
          <Stars :value="r.rating" />
        </div>
        <Badge :tone="r.isPublished ? 'ok' : 'warn'">{{ r.isPublished ? t('admin.reviews.published') : t('admin.reviews.pending') }}</Badge>
      </div>
      <p v-if="r.comment" class="comment">{{ r.comment }}</p>
      <p class="muted small">
        {{ date(r.createdAt) }} · {{ r.tripLabel }}
        <template v-if="r.reservation"> · {{ t('admin.reviews.reservation') }} {{ r.reservation.reference }}</template>
      </p>
      <div class="row">
        <button v-if="!r.isPublished" class="btn sm" @click="setPublished(r, true)"><Eye :size="16" />{{ t('admin.reviews.publish') }}</button>
        <button v-else class="btn sm ghost" @click="setPublished(r, false)"><EyeOff :size="16" />{{ t('admin.reviews.unpublish') }}</button>
        <button class="icon-btn danger" :aria-label="t('common.delete')" :title="t('common.delete')" @click="remove(r)"><Trash2 :size="17" /></button>
      </div>
    </article>
    <div v-if="data && !items.length" class="card empty"><Inbox :size="44" aria-hidden="true" /><p>{{ t('admin.reviews.empty') }}</p></div>
  </div>
</template>

<style scoped>
.review { display: grid; gap: .5rem; max-width: 760px; }
.comment { margin: 0; white-space: pre-wrap; }
</style>
