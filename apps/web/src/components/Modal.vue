<script setup lang="ts">
import { X } from '@lucide/vue';
import { onMounted, ref, type Component } from 'vue';
import { useI18n } from 'vue-i18n';

defineProps<{ title: string; narrow?: boolean; icon?: Component }>();
const emit = defineEmits<{ close: [] }>();
const { t } = useI18n();
const dialog = ref<HTMLDialogElement>();
onMounted(() => dialog.value?.showModal());
</script>

<template>
  <dialog ref="dialog" :class="{ narrow }" :aria-label="title" @cancel.prevent="emit('close')">
    <div class="dialog-head">
      <h2><component :is="icon" v-if="icon" :size="20" aria-hidden="true" />{{ title }}</h2>
      <button type="button" :aria-label="t('common.close')" @click="emit('close')"><X :size="20" /></button>
    </div>
    <div class="dialog-body"><slot /></div>
  </dialog>
</template>
