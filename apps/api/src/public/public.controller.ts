/** API du site touriste (sans compte). Les fiches sont mises en cache dans Redis. */
import {
  Body,
  ConflictException,
  Controller,
  Get,
  HttpCode,
  NotFoundException,
  Param,
  Post,
  Query,
  StreamableFile,
} from '@nestjs/common';
import { Throttle } from '@nestjs/throttler';
import { InjectRepository } from '@nestjs/typeorm';
import { Type } from 'class-transformer';
import { Equals, IsBoolean, IsIn, IsInt, IsOptional, IsString, Matches, Max, MaxLength, Min } from 'class-validator';
import { Repository } from 'typeorm';
import { AvailabilityService } from '../booking/availability.service';
import { CircuitsSummaryService } from '../booking/circuit-summary.service';
import { QuoteService, TripDto } from '../booking/quote.service';
import { ReservationsService } from '../booking/reservations.service';
import { RouteService } from '../booking/route.service';
import { balanceMga, paidMga, paymentState } from '../booking/payments';
import { renderReceipt } from '../booking/receipt';
import { SettingsService } from '../booking/settings.service';
import { reservationMessage, whatsappLink } from '../booking/whatsapp';
import { CacheService } from '../common/cache';
import { today } from '../common/dates';
import { ReservationSource, ReservationStatus, ResourceStatus } from '../common/enums';
import { Int, Name, Text, Trim } from '../common/validators';
import { env } from '../config/env';
import {
  Accommodation,
  Circuit,
  City,
  Driver,
  Reservation,
  Review,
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
  /** Le client doit accepter les conditions de vente pour envoyer sa demande. */
  @IsBoolean() @Equals(true, { message: 'Vous devez accepter les conditions de vente' }) acceptTerms: boolean;
  /** Champ piège anti-robots : doit rester vide. */
  @IsOptional() @Equals('') website?: string;
}

class TrackDto {
  @Trim() @IsString() @MaxLength(20) reference: string;
  @Trim() @IsString() @Matches(/^\+?[0-9 ().-]{7,25}$/, { message: 'Numéro de téléphone invalide' })
  phone: string;
}

class ReviewDto extends TrackDto {
  @Type(() => Number) @IsInt() @Min(1) @Max(5) rating: number;
  @IsOptional() @Trim() @IsString() @MaxLength(1000) comment?: string;
}

/** Prénom et initiale du nom : « Rindra Rakoto » → « Rindra R. ». */
const displayName = (full: string) => {
  const [first, ...rest] = full.trim().split(/\s+/);
  return rest.length ? `${first} ${rest[0][0].toUpperCase()}.` : first;
};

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
    @InjectRepository(Review) private readonly reviews: Repository<Review>,
    private readonly settings: SettingsService,
    private readonly cache: CacheService,
    private readonly summaries: CircuitsSummaryService,
    private readonly routes: RouteService,
    private readonly quotes: QuoteService,
    private readonly availability: AvailabilityService,
  ) {}

  @Get('config')
  async config() {
    return { whatsappNumber: env.whatsappNumber, depositPercent: (await this.settings.get()).depositPercent };
  }

  /** Conditions de vente, affichées avant l'envoi d'une demande. */
  @Get('terms')
  async terms() {
    const { termsFr, termsEn, depositPercent } = await this.settings.get();
    return { termsFr, termsEn, depositPercent };
  }

  /** Avis publiés (modérés par l'administrateur) et note moyenne. */
  @Get('reviews')
  listReviews() {
    return this.cache.wrap('reviews', async () => {
      const published = await this.reviews.find({ where: { isPublished: true }, order: { createdAt: 'DESC' } });
      const count = published.length;
      return {
        count,
        average: count ? Math.round((published.reduce((sum, r) => sum + r.rating, 0) / count) * 10) / 10 : 0,
        items: published.slice(0, 12).map((r) => ({
          id: r.id,
          displayName: r.displayName,
          rating: r.rating,
          comment: r.comment,
          tripLabel: r.tripLabel,
          locale: r.locale,
          createdAt: r.createdAt,
        })),
      };
    });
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
    @InjectRepository(Review) private readonly reviews: Repository<Review>,
    private readonly service: ReservationsService,
    private readonly settings: SettingsService,
  ) {}

  /** La référence et le numéro doivent correspondre ; même erreur dans les deux cas. */
  private async find({ reference, phone }: TrackDto) {
    const r = await this.reservations.findOneBy({ reference: reference.toUpperCase() });
    if (!r || digits(r.customerPhone) !== digits(phone)) {
      throw new NotFoundException('Aucune réservation ne correspond à cette référence et à ce numéro');
    }
    return r;
  }

  /**
   * Suivi sans compte : la référence et le numéro doivent correspondre.
   * En POST pour que le numéro n'apparaisse ni dans l'adresse ni dans les journaux.
   */
  @Post('track')
  @HttpCode(200)
  @Throttle({ default: { limit: 10, ttl: 60_000 } })
  async track(@Body() dto: TrackDto) {
    const r = await this.find(dto);
    const settings = await this.settings.get();
    const review = await this.reviews.findOneBy({ reservationId: r.id });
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
      payment: {
        state: paymentState(r),
        depositMga: r.depositMga,
        depositEur: r.depositEur,
        paidMga: paidMga(r),
        balanceMga: balanceMga(r),
        payments: r.payments.map(({ kind, amountMga, method, receivedAt }) => ({ kind, amountMga, method, receivedAt })),
        // Coordonnées MVola : seulement une fois le devis envoyé, pour ce client uniquement.
        instructions:
          r.status === ReservationStatus.QUOTE_SENT && settings.mvolaNumber
            ? { number: settings.mvolaNumber, name: settings.mvolaName }
            : null,
      },
      // L'avis est possible une fois le voyage terminé (réservation confirmée, dernier jour passé).
      canReview: r.status === ReservationStatus.CONFIRMED && r.endDate <= today() && !review,
      reviewed: !!review,
    };
  }

  /** Reçu PDF, avec la même vérification référence + numéro que le suivi. */
  @Post('receipt')
  @HttpCode(200)
  @Throttle({ default: { limit: 10, ttl: 60_000 } })
  async receipt(@Body() dto: TrackDto) {
    const r = await this.find(dto);
    const pdf = await renderReceipt(r, {
      settings: await this.settings.get(),
      whatsappNumber: env.whatsappNumber,
      siteUrl: env.siteUrl,
      today: today(),
    });
    return new StreamableFile(pdf, { type: 'application/pdf', disposition: `inline; filename="${r.reference}.pdf"` });
  }

  /** Avis d'un client sur son voyage terminé ; publié seulement après validation de l'administrateur. */
  @Post('review')
  @Throttle({ default: { limit: 5, ttl: 60_000 } })
  async review(@Body() dto: ReviewDto) {
    const r = await this.find(dto);
    if (r.status !== ReservationStatus.CONFIRMED || r.endDate > today()) {
      throw new ConflictException('Vous pourrez donner votre avis une fois votre voyage terminé.');
    }
    if (await this.reviews.existsBy({ reservationId: r.id })) {
      throw new ConflictException('Vous avez déjà donné votre avis. Merci !');
    }
    await this.reviews.save(
      this.reviews.create({
        reservationId: r.id,
        rating: dto.rating,
        comment: dto.comment ?? '',
        displayName: displayName(r.customerName),
        tripLabel: r.tripLabel.slice(0, 300),
        locale: r.locale,
      }),
    );
    return { ok: true };
  }

  /** Enregistre la demande puis renvoie le lien WhatsApp pré-rempli. */
  @Post()
  @Throttle({ default: { limit: 6, ttl: 60_000 } })
  async create(@Body() dto: BookingDto) {
    const { customerName, customerPhone, locale, message, acceptTerms: _terms, website: _, ...trip } = dto;
    // Double clic ou renvoi du formulaire : on renvoie la demande existante au lieu d'en créer une seconde.
    const saved =
      (await this.service.findRecentDuplicate(trip, customerPhone)) ??
      (await this.service.create(
        trip,
        { customerName, customerPhone, locale, message, termsAcceptedAt: new Date() },
        ReservationSource.WEBSITE,
      ));
    return {
      reference: saved.reference,
      status: saved.status,
      totalEur: saved.totalEur,
      totalMga: saved.totalMga,
      whatsappUrl: whatsappLink(env.whatsappNumber, reservationMessage(saved)),
    };
  }
}
