<script setup lang="ts">
import type { Component } from 'vue';

defineProps<{ icon: Component; title: string; subtitle?: string }>();
</script>

<template>
  <header class="page-header">
    <span class="page-icon"><component :is="icon" :size="26" aria-hidden="true" /></span>
    <div class="grow">
      <h1>{{ title }}</h1>
      <p v-if="subtitle" class="muted small">{{ subtitle }}</p>
    </div>
    <slot />
  </header>
</template>
