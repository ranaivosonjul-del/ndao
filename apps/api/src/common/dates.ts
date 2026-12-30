/** Les dates métier sont des chaînes « AAAA-MM-JJ » (sans fuseau horaire). */
const DAY = 86_400_000;

const toUtc = (date: string) => Date.parse(`${date}T00:00:00Z`);

export const addDays = (date: string, days: number) =>
  new Date(toUtc(date) + days * DAY).toISOString().slice(0, 10);

export const diffDays = (from: string, to: string) => Math.round((toUtc(to) - toUtc(from)) / DAY);

/** Date du jour à Madagascar (UTC+3, sans heure d'été). */
export const today = () => new Date(Date.now() + 3 * 3_600_000).toISOString().slice(0, 10);

export const isValidDate = (value: string) =>
  /^\d{4}-\d{2}-\d{2}$/.test(value) &&
  !Number.isNaN(toUtc(value)) &&
  new Date(toUtc(value)).toISOString().startsWith(value);
