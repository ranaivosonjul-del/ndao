<script setup lang="ts">
import { FileText } from '@lucide/vue';
import { computed } from 'vue';
import { useI18n } from 'vue-i18n';
import { api } from '../api';
import { useAsync } from '../utils';
import PageHead from './PageHead.vue';

const { t, locale } = useI18n();
const { data } = useAsync(() => api.get<{ termsFr: string; termsEn: string; depositPercent: number }>('/public/terms'));
const text = computed(() => (locale.value === 'en' ? data.value?.termsEn : data.value?.termsFr) || data.value?.termsFr || '');
</script>

<template>
  <div class="container">
    <PageHead :icon="FileText" :title="t('terms.title')" :lead="t('terms.lead')" />
    <article v-if="data" class="card pad terms">
      <p class="chip">{{ t('terms.deposit', { percent: data.depositPercent }) }}</p>
      <p class="body">{{ text }}</p>
    </article>
  </div>
</template>

<style scoped>
.terms { max-width: 760px; margin-bottom: 3rem; display: grid; gap: 1rem; }
.body { margin: 0; white-space: pre-line; line-height: 1.65; }
</style>
