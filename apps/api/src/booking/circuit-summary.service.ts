import { Injectable } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { In, Repository } from 'typeorm';
import { ResourceStatus, VehicleType } from '../common/enums';
import { Circuit, Vehicle } from '../database/entities';
import { computePrice, roomsNeeded } from './pricing';

export interface CircuitTotals {
  distanceKm: number;
  durationHours: number;
  stageCount: number;
  /** Estimation « à partir de » : 2 voyageurs, véhicule le moins cher adapté, hébergements des étapes. */
  fromEur: number;
  fromMga: number;
}

const REFERENCE_TRAVELERS = 2;

@Injectable()
export class CircuitsSummaryService {
  constructor(
    @InjectRepository(Circuit) private readonly circuits: Repository<Circuit>,
    @InjectRepository(Vehicle) private readonly vehicles: Repository<Vehicle>,
  ) {}

  async totals(ids: number[], { publicOnly = true } = {}): Promise<Map<number, CircuitTotals>> {
    const result = new Map<number, CircuitTotals>();
    if (!ids.length) return result;
    const [circuits, fleet] = await Promise.all([
      this.circuits.find({
        where: { id: In(ids) },
        relations: { stages: { accommodation: true } },
        order: { stages: { position: 'ASC' } },
      }),
      this.vehicles.findBy({ isActive: true, status: ResourceStatus.AVAILABLE }),
    ]);
    const cheapest = [...fleet].sort((a, b) => a.dailyRateEur - b.dailyRateEur);

    for (const circuit of circuits) {
      const vehicle =
        cheapest.find(
          (v) =>
            v.passengerCapacity >= REFERENCE_TRAVELERS &&
            (!circuit.recommends4x4 || v.type === VehicleType.FOUR_BY_FOUR),
        ) ?? null;
      const distanceKm = circuit.stages.reduce((s, x) => s + x.distanceKm, 0);
      const days = circuit.durationDays;
      let night = 0;
      const lodging = circuit.stages.flatMap((stage) => {
        const nights = Math.max(0, Math.min(stage.nights, days - 1 - night));
        night += nights;
        const h = stage.accommodation;
        if (!h || !nights || (publicOnly && !h.isActive)) return [];
        return [
          {
            name: h.name,
            nights,
            rooms: roomsNeeded(REFERENCE_TRAVELERS, h),
            pricePerNightEur: h.pricePerNightEur,
            pricePerNightMga: h.pricePerNightMga,
          },
        ];
      });
      const price = computePrice({
        days,
        nights: days - 1,
        travelers: REFERENCE_TRAVELERS,
        distanceKm,
        vehicle,
        lodging,
        options: [],
      });
      result.set(circuit.id, {
        distanceKm: Math.round(distanceKm * 10) / 10,
        durationHours: Math.round(circuit.stages.reduce((s, x) => s + x.durationHours, 0) * 10) / 10,
        stageCount: circuit.stages.length,
        fromEur: price.totalEur,
        fromMga: price.totalMga,
      });
    }
    return result;
  }
}
