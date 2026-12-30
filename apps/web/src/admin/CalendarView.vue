<script setup lang="ts">
/** Planning mensuel : une ligne par véhicule, hébergement ou chauffeur ; les périodes sont des barres. */
import { CarFront, ChevronLeft, ChevronRight, Hotel, IdCard, Wrench } from '@lucide/vue';
import { computed, ref } from 'vue';
import { useI18n } from 'vue-i18n';
import { useRouter } from 'vue-router';
import { api, query } from '../api';
import { useAsync, useFormat } from '../utils';
import { sectionIcons } from './icons';
import PageHeader from './PageHeader.vue';

const { t, locale } = useI18n();
const { label } = useFormat();
const router = useRouter();

const tab = ref<'vehicles' | 'accommodations' | 'drivers'>('vehicles');
const tabs = [
  { key: 'vehicles', icon: CarFront, text: 'vehicles' },
  { key: 'accommodations', icon: Hotel, text: 'stays' },
  { key: 'drivers', icon: IdCard, text: 'drivers' },
] as const;

const now = new Date();
const month = ref({ year: now.getFullYear(), index: now.getMonth() }); // index 0-11
const pad = (n: number) => String(n).padStart(2, '0');
const first = computed(() => `${month.value.year}-${pad(month.value.index + 1)}-01`);
const dayCount = computed(() => new Date(month.value.year, month.value.index + 1, 0).getDate());
const last = computed(() => `${month.value.year}-${pad(month.value.index + 1)}-${pad(dayCount.value)}`);
const days = computed(() =>
  Array.from({ length: dayCount.value }, (_, i) => {
    const d = new Date(Date.UTC(month.value.year, month.value.index, i + 1));
    return { n: i + 1, weekend: [0, 6].includes(d.getUTCDay()), letter: d.toLocaleDateString(locale.value === 'en' ? 'en-GB' : 'fr-FR', { weekday: 'narrow', timeZone: 'UTC' }) };
  }),
);
const title = computed(() =>
  new Intl.DateTimeFormat(locale.value === 'en' ? 'en-GB' : 'fr-FR', { month: 'long', year: 'numeric', timeZone: 'UTC' }).format(
    new Date(Date.UTC(month.value.year, month.value.index, 1)),
  ),
);
const todayIso = `${now.getFullYear()}-${pad(now.getMonth() + 1)}-${pad(now.getDate())}`;
const todayIndex = computed(() => (todayIso >= first.value && todayIso <= last.value ? Number(todayIso.slice(8)) - 1 : -1));

function shift(by: number) {
  const d = new Date(month.value.year, month.value.index + by, 1);
  month.value = { year: d.getFullYear(), index: d.getMonth() };
}
const goToday = () => (month.value = { year: now.getFullYear(), index: now.getMonth() });

const { data, error } = useAsync<any>(() => api.get(`/admin/calendar${query({ from: first.value, to: last.value })}`));

interface Bar { key: string; item: any; lane: number; left: number; width: number; clippedStart: boolean; clippedEnd: boolean }

/** Place les périodes dans la grille ; deux périodes qui se chevauchent sont superposées sur des lignes différentes. */
function layout(items: any[]): { bars: Bar[]; lanes: number } {
  const sorted = [...items].sort((a, b) => a.start.localeCompare(b.start));
  const laneEnds: string[] = [];
  const bars: Bar[] = sorted.map((item, i) => {
    let lane = laneEnds.findIndex((end) => end < item.start);
    if (lane === -1) lane = laneEnds.length;
    laneEnds[lane] = item.end;
    const start = item.start < first.value ? 1 : Number(item.start.slice(8));
    const end = item.end > last.value ? dayCount.value : Number(item.end.slice(8));
    return {
      key: `${i}-${item.reference ?? item.kind}`,
      item,
      lane,
      left: ((start - 1) / dayCount.value) * 100,
      width: ((end - start + 1) / dayCount.value) * 100,
      clippedStart: item.start < first.value,
      clippedEnd: item.end > last.value,
    };
  });
  return { bars, lanes: Math.max(1, laneEnds.length) };
}

const rows = computed(() => (data.value?.[tab.value] ?? []).map((row: any) => ({ ...row, ...layout(row.items) })));

const tip = (item: any, rows?: number) =>
  [item.reference, item.customer, item.status && label('status', item.status), item.note, item.rooms ? t('admin.cal.rooms', item.rooms) : '']
    .filter(Boolean)
    .join(' · ') + (rows ? '' : '');

function open(item: any) {
  if (item.reference) router.push({ path: '/admin/reservations', query: { q: item.reference } });
}
const legend = ['RESERVATION', 'REQUEST', 'MANUAL', 'MAINTENANCE'];
</script>

<template>
  <PageHeader :icon="sectionIcons.calendar" :title="t('admin.nav.calendar')">
    <div class="row">
      <button class="icon-btn" :aria-label="t('admin.cal.prev')" :title="t('admin.cal.prev')" @click="shift(-1)"><ChevronLeft :size="18" /></button>
      <strong class="month">{{ title }}</strong>
      <button class="icon-btn" :aria-label="t('admin.cal.next')" :title="t('admin.cal.next')" @click="shift(1)"><ChevronRight :size="18" /></button>
      <button class="btn sm ghost" @click="goToday">{{ t('admin.cal.today') }}</button>
    </div>
  </PageHeader>

  <div class="tabs-bar" role="group">
    <button v-for="x in tabs" :key="x.key" type="button" :aria-pressed="tab === x.key" @click="tab = x.key">
      <component :is="x.icon" :size="15" aria-hidden="true" />{{ t(`admin.cal.${x.text}`) }}
    </button>
  </div>

  <ul class="legend" aria-label="legend">
    <li v-for="k in legend" :key="k"><span class="swatch" :class="k" />{{ t(`admin.cal.legend.${k}`) }}</li>
  </ul>

  <p v-if="error" class="notice danger">{{ error.message }}</p>
  <div class="card cal" :style="{ '--days': dayCount }">
    <div class="cal-row head">
      <div class="who" />
      <div class="track">
        <span v-for="d in days" :key="d.n" class="day" :class="{ weekend: d.weekend, today: d.n - 1 === todayIndex }">
          <small>{{ d.letter }}</small>{{ d.n }}
        </span>
      </div>
    </div>
    <div v-for="row in rows" :key="row.id" class="cal-row">
      <div class="who">
        <strong>{{ row.name }}</strong>
        <small v-if="row.maintenance" class="muted"><Wrench :size="12" aria-hidden="true" /> {{ t('admin.cal.maintenance') }}</small>
        <small v-else-if="row.sub" class="muted">{{ row.sub }}</small>
      </div>
      <div class="track body" :style="{ height: `${row.lanes * 30 + 8}px` }">
        <span v-if="todayIndex >= 0" class="now" :style="{ left: `${((todayIndex + 0.5) / dayCount) * 100}%` }" />
        <button
          v-for="bar in row.bars"
          :key="bar.key"
          type="button"
          class="bar"
          :class="[bar.item.kind, { cut: bar.clippedStart || bar.clippedEnd, link: bar.item.reference }]"
          :style="{ left: `${bar.left}%`, width: `calc(${bar.width}% - 2px)`, top: `${bar.lane * 30 + 5}px` }"
          :title="tip(bar.item)"
          @click="open(bar.item)"
        >
          <span>{{ bar.item.reference ?? t(`admin.cal.legend.${bar.item.kind}`) }}</span>
          <small v-if="bar.item.customer">{{ bar.item.customer }}</small>
          <small v-if="bar.item.rooms > 1">×{{ bar.item.rooms }}</small>
        </button>
      </div>
    </div>
    <p v-if="data && !rows.length" class="muted pad">{{ t('admin.cal.empty') }}</p>
  </div>
</template>

<style scoped>
.month { min-width: 9.5rem; text-align: center; text-transform: capitalize; }
.legend { display: flex; flex-wrap: wrap; gap: .4rem 1.1rem; list-style: none; margin: 0 0 .8rem; padding: 0; font-size: .82rem; color: var(--muted); }
.legend li { display: inline-flex; align-items: center; gap: .4rem; }
.swatch { width: 22px; height: 12px; border-radius: 4px; }
.cal { overflow-x: auto; padding: 0; --label: 11.5rem; }
.cal-row { display: grid; grid-template-columns: var(--label) minmax(calc(var(--days) * 28px), 1fr); border-bottom: 1px solid var(--line); min-width: calc(var(--label) + var(--days) * 28px); }
.cal-row:last-child { border-bottom: 0; }
.who { position: sticky; left: 0; z-index: 3; display: flex; flex-direction: column; justify-content: center; gap: .1rem; padding: .35rem .8rem; background: var(--surface); border-right: 1px solid var(--line); font-size: .86rem; }
.who small { display: inline-flex; align-items: center; gap: .25rem; }
.track { position: relative; display: grid; }
.head .track { grid-template-columns: repeat(var(--days), 1fr); }
.day { display: grid; justify-items: center; padding: .25rem 0; font-size: .76rem; font-weight: 700; border-left: 1px solid var(--line); }
.day small { font-weight: 500; color: var(--muted); }
.day.weekend { background: color-mix(in srgb, var(--azur-soft) 55%, transparent); }
.day.today { background: var(--azur); color: var(--shell); border-radius: 6px; }
.day.today small { color: var(--shell); }
.body { background-image: repeating-linear-gradient(to right, transparent 0, transparent calc(100% / var(--days) - 1px), var(--line) calc(100% / var(--days) - 1px), var(--line) calc(100% / var(--days))); }
.now { position: absolute; top: 0; bottom: 0; width: 2px; background: var(--azur); opacity: .45; pointer-events: none; }
.bar { position: absolute; z-index: 1; display: flex; align-items: center; gap: .4rem; height: 24px; padding: 0 .45rem; border: 1px solid transparent; border-radius: 6px; font-size: .73rem; font-weight: 700; white-space: nowrap; overflow: hidden; text-overflow: ellipsis; cursor: default; text-align: left; }
.bar.link { cursor: pointer; }
.bar.link:hover { filter: brightness(1.08); box-shadow: 0 3px 10px rgb(0 0 0 / 18%); }
.bar small { font-weight: 500; opacity: .85; overflow: hidden; text-overflow: ellipsis; }
.bar.cut { border-radius: 6px; }
.RESERVATION { background: var(--azur); color: var(--shell); }
.REQUEST { background: var(--warn-soft); color: var(--warn); border: 1px dashed var(--warn); }
.MANUAL { background: #cfd3d2; color: #3b4443; }
.MAINTENANCE { background: var(--danger-soft); color: var(--danger); border: 1px solid var(--danger); }
.swatch.REQUEST { border: 1px dashed var(--warn); }
.swatch.MAINTENANCE { border: 1px solid var(--danger); }
.pad { padding: 1rem; }
</style>
