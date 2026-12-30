<script setup lang="ts">
import L from 'leaflet';
import { onBeforeUnmount, onMounted, ref, watch } from 'vue';
import { useFormat } from '../utils';

const props = defineProps<{ legs?: any[]; cities?: any[] }>();
const emit = defineEmits<{ pick: [cityId: number] }>();
const { km, hours, label } = useFormat();

const COLORS: Record<string, string> = { BON: '#327370', MOYEN: '#c08a1e', DEGRADE: '#c4572d', PISTE: '#7a3f22' };
const el = ref<HTMLElement>();
let map: L.Map | undefined;
let layer: L.LayerGroup;

/** Le texte est inséré comme nœud DOM : les noms saisis ne sont jamais interprétés en HTML. */
const text = (value: string) => Object.assign(document.createElement('span'), { textContent: value });

function draw() {
  if (!map) return;
  layer.clearLayers();
  const bounds: [number, number][] = [];
  const dot = (city: any, main: boolean) =>
    L.circleMarker([city.lat, city.lng], {
      radius: main ? 7 : 5,
      color: '#1d4543',
      weight: 2,
      fillColor: main ? '#327370' : '#fffbe6',
      fillOpacity: 1,
    })
      .bindTooltip(text(city.name))
      .addTo(layer);

  for (const city of props.cities ?? []) {
    dot(city, false).on('click', () => emit('pick', city.id));
    if (!props.legs?.length) bounds.push([city.lat, city.lng]);
  }
  for (const leg of props.legs ?? []) {
    L.polyline(leg.geometry, {
      color: COLORS[leg.roadCondition],
      weight: 5,
      dashArray: leg.roadCondition === 'PISTE' ? '8 8' : undefined,
    })
      .bindPopup(
        text(
          `${leg.from.name} → ${leg.to.name} · ${km(leg.distanceKm)} · ${hours(leg.durationHours)} · ${label('roadCondition', leg.roadCondition)}`,
        ),
      )
      .addTo(layer);
    dot(leg.from, true);
    dot(leg.to, true);
    bounds.push(...leg.geometry);
  }
  if (bounds.length) map.fitBounds(bounds, { padding: [30, 30], maxZoom: 10 });
}

onMounted(() => {
  map = L.map(el.value!, { scrollWheelZoom: false }).setView([-19.5, 46.8], 5);
  L.tileLayer('https://tile.openstreetmap.org/{z}/{x}/{y}.png', {
    maxZoom: 18,
    referrerPolicy: 'strict-origin-when-cross-origin',
    attribution: '&copy; <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a>',
  }).addTo(map);
  layer = L.layerGroup().addTo(map);
  draw();
});
onBeforeUnmount(() => map?.remove());
watch(() => [props.legs, props.cities], draw);
</script>

<template>
  <div>
    <div ref="el" class="map" />
    <div class="legend">
      <span v-for="(color, key) in COLORS" :key="key"><i :style="{ background: color }" />{{ label('roadCondition', key) }}</span>
    </div>
  </div>
</template>
