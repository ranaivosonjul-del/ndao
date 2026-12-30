import { Injectable } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { Brackets, LessThanOrEqual, MoreThanOrEqual, Repository } from 'typeorm';
import { addDays } from '../common/dates';
import { AvailabilityBlock } from '../database/entities';

/** Nombre maximal de chambres bloquées sur une même nuit de la période. */
export function peakRooms(
  blocks: Pick<AvailabilityBlock, 'startDate' | 'endDate' | 'rooms'>[],
  from: string,
  to: string,
) {
  let peak = 0;
  for (let night = from; night <= to; night = addDays(night, 1)) {
    const used = blocks
      .filter((b) => b.startDate <= night && b.endDate >= night)
      .reduce((sum, b) => sum + b.rooms, 0);
    peak = Math.max(peak, used);
  }
  return peak;
}

@Injectable()
export class AvailabilityService {
  constructor(@InjectRepository(AvailabilityBlock) private readonly blocks: Repository<AvailabilityBlock>) {}

  private overlapping(
    where: { vehicleId: number } | { accommodationId: number },
    from: string,
    to: string,
    excludeReservationId: number | undefined,
    repo: Repository<AvailabilityBlock>,
  ) {
    const qb = repo
      .createQueryBuilder('b')
      .where(where)
      .andWhere({ startDate: LessThanOrEqual(to), endDate: MoreThanOrEqual(from) });
    if (excludeReservationId) {
      qb.andWhere(
        new Brackets((w) =>
          w.where('b.reservationId IS NULL').orWhere('b.reservationId <> :excluded', { excluded: excludeReservationId }),
        ),
      );
    }
    return qb.getMany();
  }

  async vehicleIsFree(vehicleId: number, from: string, to: string, exclude?: number, repo = this.blocks) {
    return (await this.overlapping({ vehicleId }, from, to, exclude, repo)).length === 0;
  }

  async freeRooms(
    accommodation: { id: number; rooms: number },
    from: string,
    lastNight: string,
    exclude?: number,
    repo = this.blocks,
  ) {
    const blocks = await this.overlapping({ accommodationId: accommodation.id }, from, lastNight, exclude, repo);
    return accommodation.rooms - peakRooms(blocks, from, lastNight);
  }

  /** Véhicules occupés un jour donné. */
  async busyVehicleIds(day: string): Promise<Set<number>> {
    const rows = await this.blocks.find({
      where: { startDate: LessThanOrEqual(day), endDate: MoreThanOrEqual(day) },
    });
    return new Set(rows.filter((r) => r.vehicleId).map((r) => r.vehicleId as number));
  }
}
