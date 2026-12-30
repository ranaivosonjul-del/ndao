import { computed, ref, watchEffect } from 'vue';
import { useI18n } from 'vue-i18n';

export function useFormat() {
  const { t, locale } = useI18n();
  const tag = computed(() => (locale.value === 'en' ? 'en-GB' : 'fr-FR'));
  const number = (n: number, digits = 0) =>
    new Intl.NumberFormat(tag.value, { maximumFractionDigits: digits }).format(n ?? 0);

  return {
    number,
    eur: (n: number) =>
      new Intl.NumberFormat(tag.value, { style: 'currency', currency: 'EUR', maximumFractionDigits: 2, minimumFractionDigits: 0 }).format(n ?? 0),
    mga: (n: number) => `${number(n)} Ar`,
    date: (value?: string | null) =>
      value
        ? new Intl.DateTimeFormat(tag.value, { dateStyle: 'medium', timeZone: 'UTC' }).format(
            new Date(value.length === 10 ? `${value}T00:00:00Z` : value),
          )
        : '—',
    km: (n: number) => `${number(n, 1)} km`,
    hours: (n: number) => {
      const total = Math.round((n ?? 0) * 60);
      const minutes = total % 60;
      return `${Math.floor(total / 60)} h${minutes ? ` ${String(minutes).padStart(2, '0')}` : ''}`;
    },
    /** Champ bilingue (nameFr / nameEn), avec repli sur le français. */
    loc: (item: any, field: string): string =>
      (locale.value === 'en' ? item?.[`${field}En`] : null) || item?.[`${field}Fr`] || '',
    /** Libellé d'une valeur d'énumération. */
    label: (group: string, value: string) => t(`enum.${group}.v${value}`),
  };
}

/** Chargement asynchrone réactif, sans réponse périmée. */
export function useAsync<T>(loader: () => Promise<T>) {
  const data = ref<T>();
  const error = ref<Error | null>(null);
  const loading = ref(true);
  let run = 0;
  const reload = async () => {
    const current = ++run;
    loading.value = true;
    error.value = null;
    try {
      const value = await loader();
      if (current === run) data.value = value;
    } catch (e) {
      if (current === run) error.value = e as Error;
    } finally {
      if (current === run) loading.value = false;
    }
  };
  watchEffect(() => void reload());
  return { data, error, loading, reload };
}

export const isoDay = (offset = 0) => {
  const d = new Date();
  d.setDate(d.getDate() + offset);
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
};
