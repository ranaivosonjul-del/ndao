import { BadRequestException, Injectable } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { Type } from 'class-transformer';
import { ArrayMaxSize, IsArray, IsBoolean, IsOptional, ValidateNested } from 'class-validator';
import { In, Repository } from 'typeorm';
import { addDays, diffDays } from '../common/dates';
import { ResourceStatus, VehicleType } from '../common/enums';
import { Int, IsDay } from '../common/validators';
import {
  Accommodation,
  Circuit,
  City,
  QuoteLine,
  ServiceOption,
  Stay,
  Vehicle,
} from '../database/entities';
import { AvailabilityService } from './availability.service';
import { computePrice, PricingInput, roomsNeeded } from './pricing';
import { RouteService } from './route.service';

export class SelectedOptionDto {
  @Int(1) id: number;
  @IsOptional() @Int(1, 50) quantity?: number;
}

export class TripDto {
  @IsOptional() @Int(1) circuitId?: number | null;
  @IsOptional() @Int(1) vehicleId?: number | null;
  @IsOptional() @Int(1) accommodationId?: number | null;
  @IsOptional() @Int(1) departureCityId?: number | null;
  @IsOptional() @Int(1) destinationCityId?: number | null;
  @IsDay() startDate: string;
  /** Ignoré pour un circuit : la durée est celle du circuit. */
  @IsOptional() @IsDay() endDate?: string;
  @Int(1, 60) travelers: number;
  @IsOptional() @IsBoolean() includeLodging?: boolean;
  @IsOptional() @IsArray() @ArrayMaxSize(30) @ValidateNested({ each: true }) @Type(() => SelectedOptionDto)
  options?: SelectedOptionDto[];
}

export type QuoteWarning =
  | 'VEHICLE_CAPACITY'
  | 'VEHICLE_UNAVAILABLE'
  | 'ACCOMMODATION_UNAVAILABLE'
  | 'RECOMMENDS_4X4'
  | 'NIGHTS_WITHOUT_LODGING'
  | 'NO_ROUTE';

export interface Quote {
  startDate: string;
  endDate: string;
  days: number;
  nights: number;
  travelers: number;
  tripLabelFr: string;
  tripLabelEn: string;
  vehicleName: string | null;
  route: Awaited<ReturnType<RouteService['route']>>;
  stays: Stay[];
  lines: QuoteLine[];
  totalEur: number;
  totalMga: number;
  warnings: QuoteWarning[];
}

@Injectable()
export class QuoteService {
  constructor(
    @InjectRepository(Circuit) private readonly circuits: Repository<Circuit>,
    @InjectRepository(Vehicle) private readonly vehicles: Repository<Vehicle>,
    @InjectRepository(Accommodation) private readonly accommodations: Repository<Accommodation>,
    @InjectRepository(City) private readonly cities: Repository<City>,
    @InjectRepository(ServiceOption) private readonly options: Repository<ServiceOption>,
    private readonly routes: RouteService,
    private readonly availability: AvailabilityService,
  ) {}

  /**
   * Calcule un devis à partir des tarifs en base (jamais de prix venant du client).
   * `publicOnly` refuse les éléments inactifs.
   */
  async quote(trip: TripDto, { publicOnly = true, excludeReservationId = 0 } = {}): Promise<Quote> {
    const visible = publicOnly ? { isActive: true } : {};
    const warnings = new Set<QuoteWarning>();
    const stays: (Stay & { accommodation: Accommodation })[] = [];
    let route: Quote['route'] = null;
    let tripLabelFr = 'Séjour sur mesure';
    let tripLabelEn = 'Tailor-made trip';
    let days: number;
    let needs4x4 = false;

    const circuit = trip.circuitId
      ? await this.circuits.findOne({
          where: { id: trip.circuitId, ...visible },
          relations: { stages: { fromCity: true, toCity: true, accommodation: true } },
          order: { stages: { position: 'ASC' } },
        })
      : null;
    if (trip.circuitId && !circuit) throw new BadRequestException('Circuit indisponible');

    if (circuit) {
      days = circuit.durationDays;
    } else {
      const end = trip.endDate ?? trip.startDate;
      days = diffDays(trip.startDate, end) + 1;
      if (days < 1) throw new BadRequestException('La date de retour précède la date de départ');
      if (days > 90) throw new BadRequestException('Séjour limité à 90 jours');
    }
    const endDate = addDays(trip.startDate, days - 1);
    const nights = days - 1;

    if (circuit) {
      tripLabelFr = circuit.nameFr;
      tripLabelEn = circuit.nameEn;
      route = await this.routes.stageLegs(circuit.stages);
      needs4x4 = circuit.recommends4x4;
      if (trip.includeLodging !== false) {
        let night = 0;
        for (const stage of circuit.stages) {
          const count = Math.min(stage.nights, nights - night);
          if (count <= 0) continue;
          const accommodation = stage.accommodation;
          if (accommodation && (!publicOnly || accommodation.isActive)) {
            stays.push({
              accommodationId: accommodation.id,
              name: accommodation.name,
              checkIn: addDays(trip.startDate, night),
              checkOut: addDays(trip.startDate, night + count),
              rooms: roomsNeeded(trip.travelers, accommodation),
              accommodation,
            });
          }
          night += count;
        }
        if (stays.reduce((s, x) => s + diffDays(x.checkIn, x.checkOut), 0) < nights) {
          warnings.add('NIGHTS_WITHOUT_LODGING');
        }
      }
    } else {
      const ids = [trip.departureCityId, trip.destinationCityId].filter((id): id is number => !!id);
      const found = ids.length ? await this.cities.findBy({ id: In(ids), ...visible }) : [];
      const from = found.find((c) => c.id === trip.departureCityId);
      const to = found.find((c) => c.id === trip.destinationCityId);
      if (from && to) {
        tripLabelFr = tripLabelEn = `${from.name} → ${to.name}`;
        route = await this.routes.route(from.id, to.id);
        if (!route) warnings.add('NO_ROUTE');
      }
      if (trip.accommodationId) {
        const accommodation = await this.accommodations.findOneBy({ id: trip.accommodationId, ...visible });
        if (!accommodation) throw new BadRequestException('Hébergement indisponible');
        if (!from && !to) tripLabelFr = tripLabelEn = accommodation.name;
        stays.push({
          accommodationId: accommodation.id,
          name: accommodation.name,
          checkIn: trip.startDate,
          checkOut: addDays(trip.startDate, Math.max(1, nights)),
          rooms: roomsNeeded(trip.travelers, accommodation),
          accommodation,
        });
      }
    }

    const vehicle = trip.vehicleId
      ? await this.vehicles.findOneBy({ id: trip.vehicleId, ...visible })
      : null;
    if (trip.vehicleId && !vehicle) throw new BadRequestException('Véhicule indisponible');

    if (vehicle) {
      if (vehicle.passengerCapacity < trip.travelers) warnings.add('VEHICLE_CAPACITY');
      if (
        vehicle.status === ResourceStatus.MAINTENANCE ||
        !(await this.availability.vehicleIsFree(vehicle.id, trip.startDate, endDate, excludeReservationId))
      ) {
        warnings.add('VEHICLE_UNAVAILABLE');
      }
    }
    if ((needs4x4 || route?.recommends4x4) && vehicle?.type !== VehicleType.FOUR_BY_FOUR) {
      warnings.add('RECOMMENDS_4X4');
    }
    for (const stay of stays) {
      const free = await this.availability.freeRooms(
        stay.accommodation,
        stay.checkIn,
        addDays(stay.checkOut, -1),
        excludeReservationId,
      );
      if (stay.accommodation.status === ResourceStatus.MAINTENANCE || free < stay.rooms) {
        warnings.add('ACCOMMODATION_UNAVAILABLE');
      }
    }

    const ids = (trip.options ?? []).map((o) => o.id);
    const chosen = ids.length ? await this.options.findBy({ id: In(ids), ...visible }) : [];
    if (chosen.length !== new Set(ids).size) throw new BadRequestException('Option indisponible');

    const input: PricingInput = {
      days,
      nights,
      travelers: trip.travelers,
      distanceKm: route?.distanceKm ?? 0,
      vehicle,
      lodging: stays.map((s) => ({
        name: s.name,
        nights: diffDays(s.checkIn, s.checkOut),
        rooms: s.rooms,
        pricePerNightEur: s.accommodation.pricePerNightEur,
        pricePerNightMga: s.accommodation.pricePerNightMga,
      })),
      options: chosen.map((o) => ({
        ...o,
        quantity: trip.options!.find((x) => x.id === o.id)?.quantity ?? 1,
      })),
    };

    return {
      startDate: trip.startDate,
      endDate,
      days,
      nights,
      travelers: trip.travelers,
      tripLabelFr,
      tripLabelEn,
      vehicleName: vehicle?.name ?? null,
      route,
      stays: stays.map(({ accommodation: _, ...stay }) => stay),
      ...computePrice(input),
      warnings: [...warnings],
    };
  }
}
