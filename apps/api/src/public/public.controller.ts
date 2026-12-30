/** API du site touriste (sans compte). Les fiches sont mises en cache dans Redis. */
import {
  Body,
  Controller,
  Get,
  HttpCode,
  NotFoundException,
  Param,
  Post,
  Query,
} from '@nestjs/common';
import { Throttle } from '@nestjs/throttler';
import { InjectRepository } from '@nestjs/typeorm';
import { Equals, IsIn, IsOptional, IsString, Matches, MaxLength } from 'class-validator';
import { Repository } from 'typeorm';
import { AvailabilityService } from '../booking/availability.service';
import { CircuitsSummaryService } from '../booking/circuit-summary.service';
import { QuoteService, TripDto } from '../booking/quote.service';
import { ReservationsService } from '../booking/reservations.service';
import { RouteService } from '../booking/route.service';
import { reservationMessage, whatsappLink } from '../booking/whatsapp';
import { CacheService } from '../common/cache';
import { today } from '../common/dates';
import { ReservationSource, ResourceStatus } from '../common/enums';
import { Int, Name, Text, Trim } from '../common/validators';
import { env } from '../config/env';
import {
  Accommodation,
  Circuit,
  City,
  Driver,
  Reservation,
  ServiceOption,
  Vehicle,
} from '../database/entities';

class RouteQuery {
  @Int(1) from: number;
  @Int(1) to: number;
}

class BookingDto extends TripDto {
  @Name() customerName: string;
  /** Indicatif pays obligatoire : nécessaire pour recontacter le client sur WhatsApp. */
  @Trim() @IsString() @Matches(/^\+[0-9 ().-]{7,25}$/, { message: 'Indiquez votre numéro avec l’indicatif (+33…)' })
  customerPhone: string;
  @IsOptional() @IsIn(['fr', 'en']) locale?: string;
  @IsOptional() @Text(500) message?: string;
  /** Champ piège anti-robots : doit rester vide. */
  @IsOptional() @Equals('') website?: string;
}

class TrackDto {
  @Trim() @IsString() @MaxLength(20) reference: string;
  @Trim() @IsString() @Matches(/^\+?[0-9 ().-]{7,25}$/, { message: 'Numéro de téléphone invalide' })
  phone: string;
}

/** Chiffres seuls, sans le préfixe international « 00 » : « +33 6… » et « 00336… » se valent. */
const digits = (phone: string) => phone.replace(/\D/g, '').replace(/^00/, '');

/** Jamais de nom complet ni de téléphone de chauffeur côté public. */
const publicDriver = (d: Driver | null) =>
  d?.isActive
    ? {
        firstName: d.fullName.split(' ')[0],
        languages: d.languages,
        yearsExperience: d.yearsExperience,
        photoUrl: d.photoUrl,
      }
    : null;

const publicCity = (c: City) => ({ id: c.id, name: c.name, region: c.region, lat: c.lat, lng: c.lng });

const publicAccommodation = (h: Accommodation) => ({
  id: h.id,
  slug: h.slug,
  name: h.name,
  type: h.type,
  city: publicCity(h.city),
  descriptionFr: h.descriptionFr,
  descriptionEn: h.descriptionEn,
  photos: h.photos,
  capacity: h.capacity,
  rooms: h.rooms,
  pricePerNightEur: h.pricePerNightEur,
  pricePerNightMga: h.pricePerNightMga,
  amenities: h.amenities,
  circuit: h.circuit?.isActive
    ? { slug: h.circuit.slug, nameFr: h.circuit.nameFr, nameEn: h.circuit.nameEn }
    : null,
});

const publicVehicle = ({ driver, driverId: _, status, createdAt: _c, updatedAt: _u, isActive: _a, ...v }: Vehicle) => ({
  ...v,
  maintenance: status === ResourceStatus.MAINTENANCE,
  driver: publicDriver(driver),
});

@Controller('public')
export class PublicController {
  constructor(
    @InjectRepository(Circuit) private readonly circuits: Repository<Circuit>,
    @InjectRepository(Accommodation) private readonly accommodations: Repository<Accommodation>,
    @InjectRepository(Vehicle) private readonly vehicles: Repository<Vehicle>,
    @InjectRepository(City) private readonly cities: Repository<City>,
    @InjectRepository(ServiceOption) private readonly options: Repository<ServiceOption>,
    private readonly cache: CacheService,
    private readonly summaries: CircuitsSummaryService,
    private readonly routes: RouteService,
    private readonly quotes: QuoteService,
    private readonly availability: AvailabilityService,
  ) {}

  @Get('config')
  config() {
    return { whatsappNumber: env.whatsappNumber };
  }

  @Get('cities')
  listCities() {
    return this.cache.wrap('cities', async () =>
      (await this.cities.find({ where: { isActive: true }, order: { name: 'ASC' } })).map(publicCity),
    );
  }

  @Get('options')
  listOptions() {
    return this.cache.wrap('options', () =>
      this.options.find({
        where: { isActive: true },
        order: { nameFr: 'ASC' },
        select: {
          id: true,
          nameFr: true,
          nameEn: true,
          category: true,
          pricingUnit: true,
          priceEur: true,
          priceMga: true,
        },
      }),
    );
  }

  @Get('circuits')
  listCircuits() {
    return this.cache.wrap('circuits', async () => {
      const circuits = await this.circuits.find({ where: { isActive: true }, order: { nameFr: 'ASC' } });
      const totals = await this.summaries.totals(circuits.map((c) => c.id));
      return circuits.map((c) => ({ ...c, ...totals.get(c.id) }));
    });
  }

  @Get('circuits/:slug')
  circuit(@Param('slug') slug: string) {
    return this.cache.wrap(`circuit:${slug.slice(0, 170)}`, async () => {
      const circuit = await this.circuits.findOne({
        where: { slug, isActive: true },
        relations: { stages: { fromCity: true, toCity: true, accommodation: true } },
        order: { stages: { position: 'ASC' } },
      });
      if (!circuit) throw new NotFoundException('Circuit introuvable');
      const totals = (await this.summaries.totals([circuit.id])).get(circuit.id);
      const route = await this.routes.stageLegs(circuit.stages);
      const { stages, ...fields } = circuit;
      return {
        ...fields,
        ...totals,
        route,
        stages: stages.map((s) => ({
          position: s.position,
          from: s.fromCity.name,
          to: s.toCity.name,
          distanceKm: s.distanceKm,
          durationHours: s.durationHours,
          roadCondition: s.roadCondition,
          nights: s.nights,
          accommodation: s.accommodation?.isActive
            ? { slug: s.accommodation.slug, name: s.accommodation.name }
            : null,
        })),
      };
    });
  }

  @Get('accommodations')
  listAccommodations() {
    return this.cache.wrap('accommodations', async () =>
      (
        await this.accommodations.find({
          where: { isActive: true },
          relations: { city: true, circuit: true },
          order: { name: 'ASC' },
        })
      ).map(publicAccommodation),
    );
  }

  @Get('accommodations/:slug')
  accommodation(@Param('slug') slug: string) {
    return this.cache.wrap(`accommodation:${slug.slice(0, 170)}`, async () => {
      const found = await this.accommodations.findOne({
        where: { slug, isActive: true },
        relations: { city: true, circuit: true },
      });
      if (!found) throw new NotFoundException('Hébergement introuvable');
      return publicAccommodation(found);
    });
  }

  @Get('vehicles')
  listVehicles() {
    return this.cache.wrap(`vehicles:${today()}`, async () => {
      const busy = await this.availability.busyVehicleIds(today());
      const vehicles = await this.vehicles.find({
        where: { isActive: true },
        relations: { driver: true },
        order: { dailyRateEur: 'ASC' },
      });
      return vehicles.map((v) => ({ ...publicVehicle(v), availableToday: !busy.has(v.id) }));
    });
  }

  @Get('vehicles/:slug')
  vehicle(@Param('slug') slug: string) {
    return this.cache.wrap(`vehicle:${slug.slice(0, 170)}`, async () => {
      const found = await this.vehicles.findOne({ where: { slug, isActive: true }, relations: { driver: true } });
      if (!found) throw new NotFoundException('Véhicule introuvable');
      return publicVehicle(found);
    });
  }

  /** Distance, durée et état de la route entre deux villes. */
  @Get('route')
  async route(@Query() { from, to }: RouteQuery) {
    const route = await this.cache.wrap(`route:${from}:${to}`, () => this.routes.route(from, to));
    if (!route) throw new NotFoundException('Aucun itinéraire connu entre ces deux villes');
    return route;
  }

  @Post('quote')
  @HttpCode(200)
  quote(@Body() trip: TripDto) {
    return this.quotes.quote(trip);
  }
}

@Controller('reservations')
export class BookingController {
  constructor(
    @InjectRepository(Reservation) private readonly reservations: Repository<Reservation>,
    private readonly service: ReservationsService,
    private readonly cache: CacheService,
  ) {}

  /**
   * Suivi sans compte : la référence et le numéro doivent correspondre.
   * En POST pour que le numéro n'apparaisse ni dans l'adresse ni dans les journaux.
   */
  @Post('track')
  @HttpCode(200)
  @Throttle({ default: { limit: 10, ttl: 60_000 } })
  async track(@Body() { reference, phone }: TrackDto) {
    const r = await this.reservations.findOneBy({ reference: reference.toUpperCase() });
    // Même réponse dans les deux cas, pour ne pas révéler qu'une référence existe.
    if (!r || digits(r.customerPhone) !== digits(phone)) {
      throw new NotFoundException('Aucune réservation ne correspond à cette référence et à ce numéro');
    }
    // Ni nom, ni téléphone, ni notes internes : uniquement ce qui concerne le voyage.
    return {
      reference: r.reference,
      status: r.status,
      tripLabel: r.tripLabel,
      startDate: r.startDate,
      endDate: r.endDate,
      travelers: r.travelers,
      vehicleName: r.vehicleName,
      stays: r.stays.map(({ name, checkIn, checkOut }) => ({ name, checkIn, checkOut })),
      totalEur: r.totalEur,
      totalMga: r.totalMga,
      createdAt: r.createdAt,
    };
  }

  /** Enregistre la demande puis renvoie le lien WhatsApp pré-rempli. */
  @Post()
  @Throttle({ default: { limit: 6, ttl: 60_000 } })
  async create(@Body() dto: BookingDto) {
    const { customerName, customerPhone, locale, message, website: _, ...trip } = dto;
    // Double clic ou renvoi du formulaire : on renvoie la demande existante au lieu d'en créer une seconde.
    const saved =
      (await this.service.findRecentDuplicate(trip, customerPhone)) ??
      (await this.service.create(trip, { customerName, customerPhone, locale, message }, ReservationSource.WEBSITE));
    return {
      reference: saved.reference,
      status: saved.status,
      totalEur: saved.totalEur,
      totalMga: saved.totalMga,
      whatsappUrl: whatsappLink(env.whatsappNumber, reservationMessage(saved)),
    };
  }
}
