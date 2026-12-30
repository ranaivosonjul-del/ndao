<script setup lang="ts">
import type { Component } from 'vue';
import type { Tone } from './icons';

defineProps<{ tone?: Tone; icon?: Component }>();
</script>

<template>
  <span class="badge" :class="tone ?? 'muted'">
    <component :is="icon" v-if="icon" :size="13" aria-hidden="true" />
    <slot />
  </span>
</template>
