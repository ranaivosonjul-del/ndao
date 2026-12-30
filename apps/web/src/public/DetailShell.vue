<script setup lang="ts">
/** Ossature commune des fiches : titre, photos, contenu à gauche, devis à droite. */
import { ArrowLeft, LoaderCircle } from '@lucide/vue';
import { useI18n } from 'vue-i18n';
import PhotoFrame from '../components/PhotoFrame.vue';

defineProps<{ title?: string; photos?: string[]; error?: Error | null; back: string }>();
const { t } = useI18n();
</script>

<template>
  <div class="container">
    <div class="page-head">
      <RouterLink :to="back" class="arrow-link backward small"><ArrowLeft :size="16" aria-hidden="true" />{{ t('detail.back') }}</RouterLink>
      <p v-if="error" class="notice danger">{{ error.message }}</p>
      <p v-else-if="!title"><LoaderCircle :size="18" class="spin" aria-hidden="true" /> {{ t('common.loading') }}</p>
      <h1 v-else>{{ title }}</h1>
    </div>
    <div v-if="title" class="split">
      <div class="stack">
        <div class="gallery">
          <PhotoFrame v-for="(src, i) in photos?.length ? photos : [null]" :key="i" :src="src" :alt="`${title} ${i + 1}`" />
        </div>
        <slot />
      </div>
      <aside><slot name="aside" /></aside>
    </div>
  </div>
</template>
