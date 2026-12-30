<script setup lang="ts">
/** Champ mot de passe avec bouton « œil » pour afficher la saisie. */
import { Eye, EyeOff } from '@lucide/vue';
import { ref } from 'vue';
import { useI18n } from 'vue-i18n';

defineOptions({ inheritAttrs: false });
const model = defineModel<string>();
const { t } = useI18n();
const visible = ref(false);
</script>

<template>
  <span class="password">
    <input v-bind="$attrs" v-model="model" :type="visible ? 'text' : 'password'" spellcheck="false" autocapitalize="off" />
    <button
      type="button"
      :aria-label="t(visible ? 'common.hidePassword' : 'common.showPassword')"
      :title="t(visible ? 'common.hidePassword' : 'common.showPassword')"
      :aria-pressed="visible"
      @click="visible = !visible"
    >
      <component :is="visible ? EyeOff : Eye" :size="19" aria-hidden="true" />
    </button>
  </span>
</template>
