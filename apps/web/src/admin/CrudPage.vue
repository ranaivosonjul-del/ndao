<script setup lang="ts">
/** Écran CRUD générique : liste (recherche, filtres, pagination), formulaire, photos, suppression. */
import {
  Check,
  ChevronLeft,
  ChevronRight,
  FilterX,
  LoaderCircle,
  Pencil,
  Plus,
  Save,
  Search,
  Trash2,
  X,
} from '@lucide/vue';
import { computed, reactive, ref, watch } from 'vue';
import { useI18n } from 'vue-i18n';
import { useRouter } from 'vue-router';
import { api, query } from '../api';
import Modal from '../components/Modal.vue';
import PasswordInput from '../components/PasswordInput.vue';
import { useAsync, useFormat } from '../utils';
import Badge from './Badge.vue';
import CircuitStages from './CircuitStages.vue';
import { initials, resourceStatusMeta, sectionIcons } from './icons';
import PageHeader from './PageHeader.vue';
import PhotoManager from './PhotoManager.vue';
import { Field, Option, resources } from './resources';
import { ui } from './ui';
import VehicleBlocks from './VehicleBlocks.vue';

const props = defineProps<{ resource: string }>();
const { t } = useI18n();
const format = useFormat();
const { eur, label } = format;
const router = useRouter();

const config = resources[props.resource];
if (!config) void router.replace('/admin');

const search = ref('');
const term = ref('');
const filters = reactive<Record<string, string>>({});
const page = ref(1);
let debounce: ReturnType<typeof setTimeout>;
watch(search, (value) => {
  clearTimeout(debounce);
  debounce = setTimeout(() => {
    term.value = value;
    page.value = 1;
  }, 300);
});

const { data, error, loading, reload } = useAsync<any>(() =>
  api.get(`${config.endpoint}${query({ q: term.value, page: page.value, limit: 20, ...filters })}`),
);
const pages = computed(() => Math.max(1, Math.ceil((data.value?.total ?? 0) / 20)));

const MAIN_COLUMNS = ['name', 'nameFr', 'fullName', 'route'];
const filtered = computed(() => !!search.value || Object.values(filters).some(Boolean));
function resetFilters() {
  search.value = term.value = '';
  for (const key of Object.keys(filters)) delete filters[key];
  page.value = 1;
}

/* Listes liées (chauffeurs, villes, circuits…) */
const related = reactive<Record<string, Option[]>>({});
for (const item of [...config.fields, ...config.filters]) {
  const relation = item.relation;
  if (!relation) continue;
  api
    .get(relation.endpoint)
    .then((res) => (related[item.key] = res.items.map((r: any) => ({ value: r.id, label: relation.label(r) }))))
    .catch(ui.fail.bind(ui));
}

function choices(item: { key: string; enum?: Field['enum']; bool?: boolean }): Option[] {
  if (item.bool) {
    return [
      { value: 'true', label: t('common.yes') },
      { value: 'false', label: t('common.no') },
    ];
  }
  if (item.enum) return item.enum.values.map((v) => ({ value: v, label: label(item.enum!.group, v) }));
  return related[item.key] ?? [];
}

/* Formulaire */
const open = ref(false);
const record = ref<any>(null);
const form = reactive<Record<string, any>>({});
const saving = ref(false);

function fill(row: any) {
  for (const field of config.fields) {
    let value = row ? row[field.key] : field.default;
    if (field.type === 'tags') value = (value ?? []).join(', ');
    else if (field.type === 'multi') value = [...((value as string[]) ?? [])];
    else if (field.type === 'bool') value = !!value;
    else if (field.type === 'select') value = value ?? null;
    else value = value ?? '';
    form[field.key] = value;
  }
}

function create() {
  record.value = null;
  fill(null);
  open.value = true;
}

async function edit(row: any) {
  try {
    record.value = await api.get(`${config.endpoint}/${row.id}`);
    fill(record.value);
    open.value = true;
  } catch (e) {
    ui.fail(e);
  }
}

function payload() {
  const body: Record<string, unknown> = {};
  for (const field of config.fields) {
    const value = form[field.key];
    if (field.type === 'tags') {
      body[field.key] = String(value).split(',').map((s) => s.trim()).filter(Boolean);
    } else if (field.type === 'password' && !value) {
      continue;
    } else if (field.type === 'number' && value === '') {
      continue;
    } else if (field.type === 'select' && value === null) {
      if (field.nullable) body[field.key] = null;
    } else {
      body[field.key] = value;
    }
  }
  return body;
}

async function save() {
  saving.value = true;
  try {
    const creating = !record.value;
    record.value = creating
      ? await api.post(config.endpoint, payload())
      : await api.patch(`${config.endpoint}/${record.value.id}`, payload());
    fill(record.value);
    ui.notify(t('admin.saved'));
    void reload();
    // Après création, la fenêtre reste ouverte s'il reste des photos ou des détails à saisir.
    if (!creating || !(config.photos || config.extra)) open.value = false;
  } catch (e) {
    ui.fail(e);
  } finally {
    saving.value = false;
  }
}

async function remove(row: any) {
  if (!(await ui.ask(t('admin.deleteTitle'), t('admin.deleteText', { name: config.title(row) })))) return;
  try {
    await api.delete(`${config.endpoint}/${row.id}`);
    ui.notify(t('admin.deleted'));
    if (data.value.items.length === 1 && page.value > 1) page.value--;
    else await reload();
  } catch (e) {
    ui.fail(e);
  }
}

function updated(next: any) {
  record.value = next;
  void reload();
}

async function refreshRecord() {
  record.value = await api.get(`${config.endpoint}/${record.value.id}`);
  void reload();
}

const requiredField = (field: Field) => field.required && !(field.type === 'password' && record.value);
const fieldLabel = (field: Field) =>
  t(field.type === 'password' && record.value ? 'admin.field.passwordEdit' : `admin.field.${field.key}`);
</script>

<template>
  <template v-if="config">
    <PageHeader :icon="sectionIcons[resource]" :title="t(`admin.nav.${resource}`)" :subtitle="data && t('admin.total', data.total)">
      <button class="btn" @click="create"><Plus :size="17" />{{ t('common.add') }}</button>
    </PageHeader>

    <div class="card filters">
      <label class="search">
        <Search :size="17" aria-hidden="true" />
        <input v-model="search" type="search" :placeholder="t('common.search')" :aria-label="t('common.search')" />
      </label>
      <select
        v-for="f in config.filters"
        :key="f.key"
        :value="filters[f.key] ?? ''"
        :aria-label="t(`admin.field.${f.label}`)"
        @change="(filters[f.key] = ($event.target as HTMLSelectElement).value), (page = 1)"
      >
        <option value="">{{ t(`admin.field.${f.label}`) }} : {{ t('common.all') }}</option>
        <option v-for="o in choices(f)" :key="String(o.value)" :value="String(o.value)">{{ o.label }}</option>
      </select>
      <button v-if="filtered" type="button" class="icon-btn" :aria-label="t('common.reset')" :title="t('common.reset')" @click="resetFilters">
        <FilterX :size="18" />
      </button>
    </div>

    <p v-if="error" class="notice danger">{{ error.message }}</p>
    <div class="card table-wrap">
      <table class="data">
        <thead>
          <tr>
            <th v-for="c in config.columns" :key="c.key">{{ t(`admin.field.${c.label ?? c.key}`) }}</th>
            <th class="right">{{ t('common.actions') }}</th>
          </tr>
        </thead>
        <tbody>
          <tr v-for="(row, i) in data?.items" :key="row.id" :style="{ '--i': i }">
            <td v-for="c in config.columns" :key="c.key" :class="{ main: MAIN_COLUMNS.includes(c.key) }">
              <template v-if="c.value">{{ c.value(row, format) }}</template>
              <Badge v-else-if="c.type === 'bool'" :tone="row[c.key] ? 'ok' : 'muted'" :icon="row[c.key] ? Check : X">
                {{ row[c.key] ? t('common.yes') : t('common.no') }}
              </Badge>
              <Badge v-else-if="c.type === 'badge'" :tone="resourceStatusMeta[row[c.key]].tone" :icon="resourceStatusMeta[row[c.key]].icon">
                {{ label(c.group!, row[c.key]) }}
              </Badge>
              <span v-else-if="c.type === 'enum'" class="badge info">{{ label(c.group!, row[c.key]) }}</span>
              <strong v-else-if="c.type === 'eur'">{{ eur(row[c.key]) }}</strong>
              <template v-else-if="c.type === 'photo'">
                <span class="picture" :class="{ round: resource === 'drivers' }">
                  <img v-if="[row[c.key]].flat()[0]" :src="[row[c.key]].flat()[0]" alt="" />
                  <template v-else-if="resource === 'drivers'">{{ initials(row.fullName) }}</template>
                  <component :is="sectionIcons[resource]" v-else :size="22" aria-hidden="true" />
                </span>
              </template>
              <div v-else-if="resource === 'admins' && c.key === 'fullName'" class="person">
                <span class="avatar">{{ initials(row.fullName) }}</span>{{ row.fullName }}
              </div>
              <template v-else>{{ row[c.key] }}</template>
            </td>
            <td class="actions">
              <button class="icon-btn" :aria-label="t('common.edit')" :title="t('common.edit')" @click="edit(row)">
                <Pencil :size="17" />
              </button>
              <button class="icon-btn danger" :aria-label="t('common.delete')" :title="t('common.delete')" @click="remove(row)">
                <Trash2 :size="17" />
              </button>
            </td>
          </tr>
          <template v-if="loading && !data">
            <tr v-for="n in 5" :key="`s${n}`"><td :colspan="config.columns.length + 1"><span class="skeleton" /></td></tr>
          </template>
          <tr v-else-if="data && !data.items.length">
            <td :colspan="config.columns.length + 1">
              <div class="empty">
                <component :is="sectionIcons[resource]" :size="44" aria-hidden="true" />
                <p>{{ t('admin.empty') }}</p>
              </div>
            </td>
          </tr>
        </tbody>
      </table>
    </div>

    <div v-if="pages > 1" class="pager">
      <button class="btn sm ghost" :disabled="page <= 1" @click="page--"><ChevronLeft :size="15" />{{ t('admin.previous') }}</button>
      <span>{{ t('admin.page', { page, pages }) }}</span>
      <button class="btn sm ghost" :disabled="page >= pages" @click="page++">{{ t('admin.next') }}<ChevronRight :size="15" /></button>
    </div>

    <Modal v-if="open" :title="record ? config.title(record) : t('admin.new')" :icon="sectionIcons[resource]" @close="open = false">
      <form class="form-grid" @submit.prevent="save">
        <template v-for="field in config.fields" :key="field.key">
          <label v-if="field.type === 'bool'" class="check switch">
            <input v-model="form[field.key]" type="checkbox" role="switch" /> {{ fieldLabel(field) }}
          </label>
          <fieldset v-else-if="field.type === 'multi'" :class="{ wide: field.wide }">
            <legend>{{ fieldLabel(field) }}</legend>
            <div class="row">
              <label v-for="o in choices(field)" :key="String(o.value)" class="check pill">
                <input v-model="form[field.key]" type="checkbox" :value="o.value" /> {{ o.label }}
              </label>
            </div>
          </fieldset>
          <label v-else class="field" :class="{ wide: field.wide }">
            {{ fieldLabel(field) }}
            <select v-if="field.type === 'select'" v-model="form[field.key]" :required="requiredField(field)">
              <option v-if="field.nullable" :value="null">—</option>
              <option v-for="o in choices(field)" :key="String(o.value)" :value="o.value">{{ o.label }}</option>
            </select>
            <textarea v-else-if="field.type === 'textarea'" v-model="form[field.key]" maxlength="5000" />
            <input
              v-else-if="field.type === 'number'"
              v-model.number="form[field.key]"
              type="number"
              :step="field.step ?? '1'"
              :required="requiredField(field)"
            />
            <PasswordInput
              v-else-if="field.type === 'password'"
              v-model="form[field.key]"
              :required="requiredField(field)"
              minlength="10"
              autocomplete="new-password"
            />
            <input
              v-else
              v-model="form[field.key]"
              :type="field.type === 'tags' ? 'text' : field.type"
              :required="requiredField(field)"
              autocomplete="off"
            />
          </label>
        </template>
        <div class="row wide form-actions">
          <button type="button" class="btn ghost" @click="open = false"><X :size="16" />{{ t('common.close') }}</button>
          <button class="btn" :disabled="saving">
            <LoaderCircle v-if="saving" class="spin" :size="16" />
            <Save v-else :size="16" />
            {{ t('common.save') }}
          </button>
        </div>
      </form>

      <template v-if="record">
        <PhotoManager
          v-if="config.photos"
          :endpoint="config.endpoint"
          :record="record"
          :single="config.photos === 'single'"
          @change="updated"
        />
        <VehicleBlocks v-if="config.extra === 'vehicle-blocks'" :vehicle-id="record.id" @change="refreshRecord" />
        <CircuitStages v-if="config.extra === 'circuit-stages'" :circuit="record" @change="updated" />
      </template>
      <p v-else-if="config.photos || config.extra" class="notice" style="margin-top: 1rem">{{ t('admin.saveFirst') }}</p>
    </Modal>
  </template>
</template>
