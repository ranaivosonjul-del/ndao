<script setup lang="ts">
import { ImagePlus, Images, LoaderCircle, Trash2 } from '@lucide/vue';
import { computed, ref } from 'vue';
import { useI18n } from 'vue-i18n';
import { api } from '../api';
import { ui } from './ui';

const props = defineProps<{ endpoint: string; record: any; single?: boolean }>();
const emit = defineEmits<{ change: [record: any] }>();
const { t } = useI18n();
const busy = ref(false);
const photos = computed<string[]>(() =>
  props.single ? (props.record.photoUrl ? [props.record.photoUrl] : []) : (props.record.photos ?? []),
);

async function upload(event: Event) {
  const input = event.target as HTMLInputElement;
  if (!input.files?.length) return;
  const body = new FormData();
  for (const file of input.files) body.append('files', file);
  busy.value = true;
  try {
    emit('change', await api.post(`${props.endpoint}/${props.record.id}/photos`, body));
    ui.notify(t('admin.saved'));
  } catch (e) {
    ui.fail(e);
  } finally {
    busy.value = false;
    input.value = '';
  }
}

async function remove(url: string) {
  if (!(await ui.ask(t('admin.deleteTitle'), t('admin.deleteText', { name: t('admin.field.photo') })))) return;
  try {
    emit('change', await api.delete(`${props.endpoint}/${props.record.id}/photos`, props.single ? undefined : { url }));
    ui.notify(t('admin.deleted'));
  } catch (e) {
    ui.fail(e);
  }
}
</script>

<template>
  <section class="sub">
    <h3><Images :size="18" aria-hidden="true" />{{ t('admin.photos') }}</h3>
    <div class="thumbs">
      <div v-for="url in photos" :key="url" class="thumb">
        <img :src="url" alt="" />
        <button type="button" :aria-label="t('common.delete')" @click="remove(url)"><Trash2 :size="14" /></button>
      </div>
    </div>
    <label class="dropzone" :class="{ busy }">
      <component :is="busy ? LoaderCircle : ImagePlus" :size="30" :class="{ spin: busy }" aria-hidden="true" />
      <strong>{{ t('admin.addPhotos') }}</strong>
      <span class="muted small">{{ t('admin.photoHint') }}</span>
      <input type="file" accept="image/jpeg,image/png,image/webp" :multiple="!single" :disabled="busy" @change="upload" />
    </label>
  </section>
</template>
