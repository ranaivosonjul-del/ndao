<script setup lang="ts">
import L from 'leaflet';
import { onBeforeUnmount, onMounted, ref, watch } from 'vue';
import { useFormat } from '../utils';

const props = defineProps<{ legs?: any[]; cities?: any[] }>();
const emit = defineEmits<{ pick: [cityId: number] }>();
const { km, hours, label } = useFormat();

const COLORS: Record<string, string> = { BON: '#2f7d5b', MOYEN: '#c08a1e', DEGRADE: '#c4572d', PISTE: '#7a3f22' };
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
      color: '#2a2321',
      weight: 2,
      fillColor: main ? '#b9552a' : '#fff7ee',
      fillOpacity: 1,
    })
      .bindTooltip(text(city.name), { permanent: true, direction: 'top', offset: [0, -6], className: 'city-label' })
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
  map = L.map(el.value!, { scrollWheelZoom: false, minZoom: 5, maxZoom: 19 }).setView([-19.5, 46.8], 6);
  const plan = L.tileLayer('https://tile.openstreetmap.org/{z}/{x}/{y}.png', {
    maxZoom: 19,
    referrerPolicy: 'strict-origin-when-cross-origin',
    attribution: '&copy; <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a>',
  }).addTo(map);
  const satellite = L.tileLayer('https://server.arcgisonline.com/ArcGIS/rest/services/World_Imagery/MapServer/tile/{z}/{y}/{x}', {
    maxZoom: 19,
    attribution: 'Imagery &copy; Esri',
  });
  L.control.layers({ Plan: plan, Satellite: satellite }, undefined, { position: 'topright' }).addTo(map);
  L.control.scale({ imperial: false }).addTo(map);
  layer = L.layerGroup().addTo(map);
  // Zoom à la molette seulement une fois la carte activée (clic), pour ne pas bloquer le défilement de la page.
  map.on('click', () => map?.scrollWheelZoom.enable());
  map.on('mouseout', () => map?.scrollWheelZoom.disable());
  // Les noms des villes s'affichent en permanence dès que l'on zoome.
  const sync = () => el.value?.classList.toggle('labels', (map?.getZoom() ?? 0) >= 8);
  map.on('zoomend', sync);
  draw();
  sync();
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
