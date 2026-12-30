import { watch } from 'vue';
import { createI18n } from 'vue-i18n';
import en from './en';
import fr from './fr';

const stored = localStorage.getItem('nv.lang');
const locale = stored === 'fr' || stored === 'en' ? stored : navigator.language.startsWith('fr') ? 'fr' : 'en';

export const i18n = createI18n({
  legacy: false,
  locale,
  fallbackLocale: 'fr',
  messages: { fr, en },
});

watch(
  i18n.global.locale,
  (value) => {
    localStorage.setItem('nv.lang', value);
    document.documentElement.lang = value;
  },
  { immediate: true },
);
