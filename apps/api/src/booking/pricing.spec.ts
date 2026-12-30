import { PricingUnit } from '../common/enums';
import { addDays, diffDays, isValidDate } from '../common/dates';
import { peakRooms } from './availability.service';
import { computePrice, roomsNeeded } from './pricing';
import { shortestPath } from './routing';

const vehicle = {
  name: 'Prado',
  dailyRateEur: 85,
  dailyRateMga: 425_000,
  includedKmPerDay: 200,
  extraKmRateEur: 0.3,
  extraKmRateMga: 1500,
};

describe('computePrice', () => {
  it('additionne véhicule, km hors forfait, hébergement et options', () => {
    const price = computePrice({
      days: 3,
      nights: 2,
      travelers: 2,
      distanceKm: 750,
      vehicle,
      lodging: [{ name: 'Lodge', nights: 2, rooms: 1, pricePerNightEur: 50, pricePerNightMga: 250_000 }],
      options: [
        {
          id: 1,
          nameFr: 'Guide',
          nameEn: 'Guide',
          pricingUnit: PricingUnit.PER_DAY,
          priceEur: 25,
          priceMga: 125_000,
          quantity: 1,
        },
      ],
    });
    // 3 × 85 + 150 km × 0,30 + 2 × 50 + 3 × 25
    expect(price.totalEur).toBe(475);
    expect(price.totalMga).toBe(2_375_000);
    expect(price.lines.map((l) => l.kind)).toEqual(['VEHICLE', 'EXTRA_KM', 'LODGING', 'OPTION']);
  });

  it('ne facture aucun km hors forfait sous le seuil ou en forfait illimité', () => {
    const base = { days: 2, nights: 1, travelers: 1, lodging: [], options: [] };
    expect(computePrice({ ...base, distanceKm: 300, vehicle }).lines).toHaveLength(1);
    expect(
      computePrice({ ...base, distanceKm: 5000, vehicle: { ...vehicle, includedKmPerDay: 0 } }).lines,
    ).toHaveLength(1);
  });

  it('calcule le nombre de chambres', () => {
    expect(roomsNeeded(1, { capacity: 24, rooms: 12 })).toBe(1);
    expect(roomsNeeded(5, { capacity: 24, rooms: 12 })).toBe(3);
  });
});

describe('dates et disponibilités', () => {
  it('manipule les dates sans décalage de fuseau', () => {
    expect(addDays('2027-02-28', 1)).toBe('2027-03-01');
    expect(diffDays('2027-03-01', '2027-03-10')).toBe(9);
    expect(isValidDate('2027-02-30')).toBe(false);
  });

  it('retient le pic de chambres occupées sur une nuit', () => {
    const blocks = [
      { startDate: '2027-01-01', endDate: '2027-01-02', rooms: 2 },
      { startDate: '2027-01-02', endDate: '2027-01-04', rooms: 3 },
      { startDate: '2027-01-04', endDate: '2027-01-05', rooms: 1 },
    ];
    expect(peakRooms(blocks, '2027-01-01', '2027-01-05')).toBe(5);
    expect(peakRooms(blocks, '2027-01-03', '2027-01-03')).toBe(3);
  });
});

describe('shortestPath', () => {
  const edge = (fromCityId: number, toCityId: number, distanceKm: number) => ({
    fromCityId,
    toCityId,
    distanceKm,
    durationHours: 1,
  });
  const network = [edge(1, 2, 100), edge(2, 3, 100), edge(1, 3, 500), edge(4, 5, 10)];

  it('choisit le trajet le plus court, dans les deux sens', () => {
    expect(shortestPath(network, 1, 3)!.map((s) => s.edge.distanceKm)).toEqual([100, 100]);
    expect(shortestPath(network, 3, 1)!.every((s) => s.reversed)).toBe(true);
  });

  it('renvoie null sans liaison', () => {
    expect(shortestPath(network, 1, 5)).toBeNull();
  });
});
