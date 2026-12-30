/** Calcul du prix : fonctions pures, testées dans pricing.spec.ts. */
import { PricingUnit } from '../common/enums';
import { QuoteLine } from '../database/entities';

export interface PricingInput {
  days: number;
  nights: number;
  travelers: number;
  distanceKm: number;
  vehicle?: {
    name: string;
    dailyRateEur: number;
    dailyRateMga: number;
    includedKmPerDay: number;
    extraKmRateEur: number;
    extraKmRateMga: number;
  } | null;
  lodging: { name: string; nights: number; rooms: number; pricePerNightEur: number; pricePerNightMga: number }[];
  options: {
    id: number;
    nameFr: string;
    nameEn: string;
    pricingUnit: PricingUnit;
    priceEur: number;
    priceMga: number;
    quantity: number;
  }[];
}

const round = (n: number) => Math.round(n * 100) / 100;

export const roomsNeeded = (travelers: number, accommodation: { capacity: number; rooms: number }) =>
  Math.max(1, Math.ceil(travelers / Math.max(1, Math.ceil(accommodation.capacity / Math.max(1, accommodation.rooms)))));

export function unitMultiplier(unit: PricingUnit, ctx: { days: number; nights: number; travelers: number }) {
  switch (unit) {
    case PricingUnit.PER_DAY:
      return ctx.days;
    case PricingUnit.PER_NIGHT:
      return ctx.nights;
    case PricingUnit.PER_PERSON:
      return ctx.travelers;
    case PricingUnit.PER_PERSON_PER_DAY:
      return ctx.travelers * ctx.days;
    default:
      return 1;
  }
}

export function computePrice(input: PricingInput) {
  const lines: QuoteLine[] = [];
  const add = (
    kind: QuoteLine['kind'],
    labelFr: string,
    labelEn: string,
    quantity: number,
    unitEur: number,
    unitMga: number,
    optionId?: number,
  ) => {
    if (quantity <= 0) return;
    lines.push({
      kind,
      labelFr,
      labelEn,
      quantity,
      unitEur,
      unitMga,
      totalEur: round(quantity * unitEur),
      totalMga: round(quantity * unitMga),
      optionId,
    });
  };

  const { vehicle, days, distanceKm } = input;
  if (vehicle) {
    add(
      'VEHICLE',
      `${vehicle.name} avec chauffeur (jours)`,
      `${vehicle.name} with driver (days)`,
      days,
      vehicle.dailyRateEur,
      vehicle.dailyRateMga,
    );
    if (vehicle.includedKmPerDay > 0) {
      const extra = Math.ceil(distanceKm - vehicle.includedKmPerDay * days);
      add(
        'EXTRA_KM',
        'Kilomètres hors forfait',
        'Extra kilometres',
        extra,
        vehicle.extraKmRateEur,
        vehicle.extraKmRateMga,
      );
    }
  }
  for (const stay of input.lodging) {
    add(
      'LODGING',
      `${stay.name} (nuits × chambres)`,
      `${stay.name} (nights × rooms)`,
      stay.nights * stay.rooms,
      stay.pricePerNightEur,
      stay.pricePerNightMga,
    );
  }
  for (const option of input.options) {
    add(
      'OPTION',
      option.nameFr,
      option.nameEn,
      option.quantity * unitMultiplier(option.pricingUnit, input),
      option.priceEur,
      option.priceMga,
      option.id,
    );
  }

  return {
    lines,
    totalEur: round(lines.reduce((s, l) => s + l.totalEur, 0)),
    totalMga: round(lines.reduce((s, l) => s + l.totalMga, 0)),
  };
}
