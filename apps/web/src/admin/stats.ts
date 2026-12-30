import { reactive } from 'vue';
import { api } from '../api';

/** Indicateurs partagés par le menu (badge), le tableau de bord et les réservations. */
export const stats = reactive({ data: null as any, error: '' });
let run = 0;

export async function refreshStats() {
  const current = ++run;
  try {
    const data = await api.get('/admin/dashboard');
    if (current !== run) return;
    stats.data = data;
    stats.error = '';
  } catch (e) {
    if (current === run) stats.error = (e as Error).message;
  }
}

export function clearStats() {
  run++;
  stats.data = null;
  stats.error = '';
}
