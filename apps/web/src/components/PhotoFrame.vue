<script setup lang="ts">
defineProps<{ src?: string | null; alt: string }>();
</script>

<template>
  <div class="photo">
    <img v-if="src" :src="src" :alt="alt" loading="lazy" />
    <!-- Paysage stylisé tant qu'aucune photo n'a été envoyée. -->
    <svg v-else viewBox="0 0 160 100" preserveAspectRatio="xMidYMax slice" aria-hidden="true">
      <circle cx="122" cy="28" r="12" fill="#fffbe6" />
      <path d="M0 100V72l34-30 26 24 30-36 44 46 26-18v42z" fill="#fffbe6" />
    </svg>
  </div>
</template>
