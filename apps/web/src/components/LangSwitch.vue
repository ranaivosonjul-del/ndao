<script setup lang="ts">
import { useI18n } from 'vue-i18n';

const { locale } = useI18n();
</script>

<template>
  <div class="lang" role="group" aria-label="Language">
    <button v-for="code in ['fr', 'en']" :key="code" type="button" :aria-pressed="locale === code" @click="locale = code">
      {{ code.toUpperCase() }}
    </button>
  </div>
</template>
