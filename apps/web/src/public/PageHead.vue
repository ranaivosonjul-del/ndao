<script setup lang="ts">
import type { Component } from 'vue';

defineProps<{ icon: Component; title: string; lead: string }>();
</script>

<template>
  <div class="page-head with-icon">
    <span class="head-icon"><component :is="icon" :size="28" aria-hidden="true" /></span>
    <div>
      <h1>{{ title }}</h1>
      <p>{{ lead }}</p>
    </div>
  </div>
</template>
