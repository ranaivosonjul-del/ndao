<script setup lang="ts">
/** Compte jusqu'à la valeur (affichage direct si l'utilisateur réduit les animations). */
import { onBeforeUnmount, ref, watch } from 'vue';

const props = defineProps<{ value?: number; money?: boolean }>();
const shown = ref<number | null>(null);
let frame = 0;

watch(
  () => props.value,
  (target) => {
    cancelAnimationFrame(frame);
    if (target === undefined) return;
    if (matchMedia('(prefers-reduced-motion: reduce)').matches) {
      shown.value = target;
      return;
    }
    const from = shown.value ?? 0;
    const start = performance.now();
    const tick = (now: number) => {
      const progress = Math.max(0, Math.min(1, (now - start) / 800));
      shown.value = Math.round(from + (target - from) * (1 - (1 - progress) ** 3));
      if (progress < 1) frame = requestAnimationFrame(tick);
    };
    frame = requestAnimationFrame(tick);
  },
  { immediate: true },
);
onBeforeUnmount(() => cancelAnimationFrame(frame));
</script>

<template>{{ shown === null ? '…' : money ? `${shown.toLocaleString('fr-FR')} Ar` : shown }}</template>
