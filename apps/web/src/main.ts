import '@fontsource-variable/fraunces';
import '@fontsource-variable/manrope';
import '@fontsource-variable/caveat';
import 'leaflet/dist/leaflet.css';
import './styles.css';
import { createApp } from 'vue';
import App from './App.vue';
import { i18n } from './i18n';
import { router } from './router';

createApp(App).use(i18n).use(router).mount('#app');
