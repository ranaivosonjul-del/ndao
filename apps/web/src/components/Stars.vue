<script setup lang="ts">
/** Note sur 5, lisible aussi sans couleur (étoiles pleines / vides + texte pour lecteur d'écran). */
import { Star } from '@lucide/vue';
import { useI18n } from 'vue-i18n';

withDefaults(defineProps<{ value: number; size?: number }>(), { size: 16 });
const { t } = useI18n();
</script>

<template>
  <span class="stars" role="img" :aria-label="t('track.review.stars', { n: value })">
    <Star v-for="i in 5" :key="i" :size="size" :fill="i <= value ? 'currentColor' : 'none'" :class="{ on: i <= value }" aria-hidden="true" />
  </span>
</template>

<style scoped>
.stars { display: inline-flex; gap: 2px; color: #c98a00; vertical-align: middle; }
.stars svg:not(.on) { color: #b9b39a; }
</style>
