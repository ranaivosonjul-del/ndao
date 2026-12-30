import { Payment, Reservation } from '../database/entities';

/** Montants encaissés et reste à payer (en ariary : MVola et virements se font en ariary). */
export const paidMga = (r: Pick<Reservation, 'payments'>) =>
  (r.payments ?? []).reduce((sum, p) => sum + p.amountMga, 0);

export const balanceMga = (r: Pick<Reservation, 'payments' | 'totalMga'>) =>
  Math.max(0, Math.round((r.totalMga - paidMga(r)) * 100) / 100);

export type PaymentState = 'UNPAID' | 'PARTIAL' | 'PAID';

export function paymentState(r: Pick<Reservation, 'payments' | 'totalMga'>): PaymentState {
  const paid = paidMga(r);
  if (paid <= 0) return 'UNPAID';
  return paid >= r.totalMga ? 'PAID' : 'PARTIAL';
}

/** Acompte demandé pour un montant total donné, arrondi à l'ariary et au centime d'euro. */
export const depositFor = (total: { eur: number; mga: number }, percent: number) => ({
  eur: Math.round(total.eur * percent) / 100,
  mga: Math.round((total.mga * percent) / 100),
});

export type { Payment };
