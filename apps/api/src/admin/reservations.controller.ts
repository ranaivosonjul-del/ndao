import {
  Body,
  Controller,
  ConflictException,
  Delete,
  Get,
  HttpCode,
  Param,
  ParseIntPipe,
  Patch,
  Post,
  Put,
  Query,
  StreamableFile,
} from '@nestjs/common';
import { PartialType } from '@nestjs/mapped-types';
import { InjectRepository } from '@nestjs/typeorm';
import { Type } from 'class-transformer';
import {
  IsBoolean,
  IsEmail,
  IsEnum,
  IsIn,
  IsNumber,
  IsOptional,
  IsString,
  Matches,
  Max,
  MaxLength,
  Min,
  ValidateIf,
} from 'class-validator';
import { Not, Repository } from 'typeorm';
import { AdminOnly } from '../auth/auth';
import { QuoteService, TripDto } from '../booking/quote.service';
import { ReservationsService } from '../booking/reservations.service';
import { balanceMga, paidMga } from '../booking/payments';
import { renderReceipt } from '../booking/receipt';
import { SettingsService } from '../booking/settings.service';
import {
  confirmationMessage,
  driverMessage,
  quoteMessage,
  paymentReceivedMessage,
  refusalMessage,
  reservationMessage,
  reviewRequestMessage,
  whatsappLink,
} from '../booking/whatsapp';
import { today } from '../common/dates';
import { PaymentMethod, ReservationSource, ReservationStatus, ResourceStatus } from '../common/enums';
import { ListQuery, paginate } from '../common/list';
import { Int, IsDay, Money, Name, Text, Trim } from '../common/validators';
import { env } from '../config/env';
import { Accommodation, Driver, Reservation, Vehicle } from '../database/entities';
import { AvailabilityService } from '../booking/availability.service';

class AdminReservationDto extends TripDto {
  @Name() customerName: string;
  @Trim() @IsString() @Matches(/^\+?[0-9 ().-]{7,25}$/, { message: 'Numéro de téléphone invalide' })
  customerPhone: string;
  @IsOptional() @IsEmail() @MaxLength(190) customerEmail?: string | null;
  @IsOptional() @IsIn(['fr', 'en']) locale?: string;
  @IsOptional() @Text(1000) message?: string | null;
  @IsOptional() @Text() adminNotes?: string | null;
  @IsOptional() @IsEnum(ReservationStatus) status?: ReservationStatus;
  @IsOptional() @Money() totalEur?: number;
  @IsOptional() @Money() totalMga?: number;
}

class UpdateReservationDto extends PartialType(AdminReservationDto, { skipNullProperties: false }) {
  @IsOptional() @IsBoolean() recalculate?: boolean;
}

class RefuseDto {
  @IsOptional() @IsIn(['UNAVAILABLE', 'OTHER']) reason?: 'UNAVAILABLE' | 'OTHER';
}

class QuoteDto {
  /** Pourcentage d'acompte propre à ce devis ; sinon celui des paramètres. */
  @IsOptional() @Int(1, 100) depositPercent?: number;
}

class PaymentDto {
  @Type(() => Number) @IsNumber({ maxDecimalPlaces: 2 }) @Min(1) @Max(9_999_999_999) amountMga: number;
  @IsEnum(PaymentMethod) method: PaymentMethod;
  @IsOptional() @Trim() @IsString() @MaxLength(200) note?: string;
  @IsOptional() @IsDay() receivedAt?: string;
}

class DriverAssignDto {
  @ValidateIf((_, v) => v !== null) @Int(1) driverId: number | null;
}

class ReservationQuery extends ListQuery {
  @IsOptional() @IsEnum(ReservationStatus) status?: ReservationStatus;
  @IsOptional() @IsEnum(ReservationSource) source?: ReservationSource;
  @IsOptional() @IsDay() from?: string;
  @IsOptional() @IsDay() to?: string;
}

function split(dto: Partial<UpdateReservationDto>) {
  const {
    customerName,
    customerPhone,
    customerEmail,
    locale,
    message,
    adminNotes,
    status,
    totalEur,
    totalMga,
    recalculate,
    ...trip
  } = dto;
  return {
    trip,
    data: {
      customerName,
      customerPhone,
      customerEmail,
      locale,
      message,
      adminNotes,
      status,
      totalEur,
      totalMga,
      recalculate,
    },
  };
}

@Controller('admin/reservations')
@AdminOnly()
export class ReservationsController {
  constructor(
    @InjectRepository(Reservation) private readonly reservations: Repository<Reservation>,
    @InjectRepository(Driver) private readonly drivers: Repository<Driver>,
    private readonly service: ReservationsService,
    private readonly quotes: QuoteService,
    private readonly settings: SettingsService,
  ) {}

  @Get()
  list(@Query() query: ReservationQuery) {
    const qb = this.reservations.createQueryBuilder('r').orderBy('r.createdAt', 'DESC').addOrderBy('r.id', 'DESC');
    if (query.status) qb.andWhere('r.status = :status', { status: query.status });
    if (query.source) qb.andWhere('r.source = :source', { source: query.source });
    if (query.from) qb.andWhere('r.endDate >= :from', { from: query.from });
    if (query.to) qb.andWhere('r.startDate <= :to', { to: query.to });
    return paginate(qb, query, ['r.reference', 'r.customerName', 'r.customerPhone', 'r.tripLabel']);
  }

  /** Prévisualisation du prix dans le formulaire admin (éléments inactifs autorisés). */
  @Post('quote')
  @HttpCode(200)
  preview(@Body() trip: TripDto, @Query('exclude') exclude?: string) {
    // La réservation en cours de modification ne doit pas se signaler elle-même comme conflit.
    return this.quotes.quote(trip, { publicOnly: false, excludeReservationId: Number(exclude) || 0 });
  }

  /** Doublons et chevauchements, indexés par id de réservation (déclaré avant « :id »). */
  @Get('alerts')
  alerts() {
    return this.service.alerts();
  }

  @Get(':id')
  get(@Param('id', ParseIntPipe) id: number) {
    return this.service.findOne(id);
  }

  /**
   * Lien vers la discussion WhatsApp du client, avec un message pré-rempli selon l'état du dossier :
   * devis, accusé de paiement, confirmation ou refus. `kind=review` demande un avis après le voyage.
   */
  @Get(':id/whatsapp')
  async whatsapp(@Param('id', ParseIntPipe) id: number, @Query('kind') kind?: string) {
    const r = await this.service.findOne(id);
    const settings = await this.settings.get();
    const greeting =
      r.locale === 'en'
        ? `Hello ${r.customerName}, this is Ndao Voyage about your request ${r.reference}.`
        : `Bonjour ${r.customerName}, ici Ndao Voyage au sujet de votre demande ${r.reference}.`;
    let text = greeting;
    if (kind === 'review') text = reviewRequestMessage(r, env.siteUrl);
    else if (r.status === ReservationStatus.CONFIRMED) text = confirmationMessage(r, env.siteUrl);
    else if (r.status === ReservationStatus.CANCELLED) text = refusalMessage(r, 'UNAVAILABLE', env.siteUrl);
    else if (r.status === ReservationStatus.QUOTE_SENT && settings.mvolaNumber) {
      text = quoteMessage(r, settings, env.siteUrl);
    } else if (r.status === ReservationStatus.DEPOSIT_RECEIVED && r.payments.length) {
      const last = r.payments[r.payments.length - 1];
      text = paymentReceivedMessage(r, last.amountMga, last.method, env.siteUrl);
    }
    return { url: whatsappLink(r.customerPhone, text), summary: reservationMessage(r) };
  }

  /** « Envoyer le devis » : statut « Devis envoyé », acompte figé, message WhatsApp avec les coordonnées MVola. */
  @Post(':id/send-quote')
  @HttpCode(200)
  async sendQuote(@Param('id', ParseIntPipe) id: number, @Body() dto: QuoteDto) {
    const reservation = await this.service.sendQuote(id, dto.depositPercent);
    const settings = await this.settings.get();
    return {
      reservation,
      url: whatsappLink(reservation.customerPhone, quoteMessage(reservation, settings, env.siteUrl)),
    };
  }

  /** « Acompte reçu » (ou solde) : enregistre le paiement et renvoie l'accusé de réception WhatsApp. */
  @Post(':id/payments')
  async addPayment(@Param('id', ParseIntPipe) id: number, @Body() dto: PaymentDto) {
    const reservation = await this.service.addPayment(id, dto);
    return {
      reservation,
      url: whatsappLink(
        reservation.customerPhone,
        paymentReceivedMessage(reservation, dto.amountMga, dto.method, env.siteUrl),
      ),
    };
  }

  @Delete(':id/payments/:paymentId')
  removePayment(@Param('id', ParseIntPipe) id: number, @Param('paymentId') paymentId: string) {
    return this.service.removePayment(id, paymentId);
  }

  @Put(':id/driver')
  assignDriver(@Param('id', ParseIntPipe) id: number, @Body() dto: DriverAssignDto) {
    return this.service.assignDriver(id, dto.driverId);
  }

  /** Fiche de mission du chauffeur affecté, à envoyer sur son WhatsApp. */
  @Get(':id/driver-whatsapp')
  async driverWhatsapp(@Param('id', ParseIntPipe) id: number) {
    const r = await this.service.findOne(id);
    if (!r.driverId) throw new ConflictException('Aucun chauffeur affecté à cette réservation');
    const driver = await this.drivers.findOneByOrFail({ id: r.driverId });
    return { url: whatsappLink(driver.phone, driverMessage(r, driver)) };
  }

  /** Devis ou reçu au format PDF. */
  @Get(':id/receipt')
  async receipt(@Param('id', ParseIntPipe) id: number) {
    const r = await this.service.findOne(id);
    const pdf = await renderReceipt(r, {
      settings: await this.settings.get(),
      whatsappNumber: env.whatsappNumber,
      siteUrl: env.siteUrl,
      today: today(),
    });
    return new StreamableFile(pdf, { type: 'application/pdf', disposition: `inline; filename="${r.reference}.pdf"` });
  }

  @Post()
  async create(@Body() dto: AdminReservationDto) {
    const { trip, data } = split(dto);
    const saved = await this.service.create(trip as TripDto, data, ReservationSource.ADMIN);
    return this.service.findOne(saved.id);
  }

  @Patch(':id')
  update(@Param('id', ParseIntPipe) id: number, @Body() dto: UpdateReservationDto) {
    const { trip, data } = split(dto);
    return this.service.update(id, trip, data);
  }

  @Post(':id/confirm')
  @HttpCode(200)
  confirm(@Param('id', ParseIntPipe) id: number) {
    return this.service.confirm(id);
  }

  /** Refuse la demande (statut « Annulée », dates libérées) et renvoie le message WhatsApp de refus. */
  @Post(':id/refuse')
  @HttpCode(200)
  async refuse(@Param('id', ParseIntPipe) id: number, @Body() dto: RefuseDto) {
    const reason = dto.reason ?? 'UNAVAILABLE';
    const reservation = await this.service.refuse(id, reason);
    return { reservation, url: whatsappLink(reservation.customerPhone, refusalMessage(reservation, reason, env.siteUrl)) };
  }

  @Delete(':id')
  @HttpCode(204)
  remove(@Param('id', ParseIntPipe) id: number) {
    return this.service.remove(id);
  }
}

@Controller('admin/dashboard')
@AdminOnly()
export class DashboardController {
  constructor(
    @InjectRepository(Reservation) private readonly reservations: Repository<Reservation>,
    @InjectRepository(Vehicle) private readonly vehicles: Repository<Vehicle>,
    @InjectRepository(Accommodation) private readonly accommodations: Repository<Accommodation>,
    private readonly availability: AvailabilityService,
  ) {}

  @Get()
  async stats() {
    const [pending, confirmed, hotels, fleet, busy, recent, statuses, money] = await Promise.all([
      this.reservations.countBy({ status: ReservationStatus.PENDING_WHATSAPP }),
      this.reservations.countBy({ status: ReservationStatus.CONFIRMED }),
      this.accommodations.countBy({ isActive: true }),
      this.vehicles.findBy({ isActive: true, status: ResourceStatus.AVAILABLE }),
      this.availability.busyVehicleIds(today()),
      this.reservations.find({ order: { createdAt: 'DESC', id: 'DESC' }, take: 6 }),
      this.reservations
        .createQueryBuilder('r')
        .select('r.status', 'status')
        .addSelect('COUNT(*)', 'count')
        .groupBy('r.status')
        .getRawMany<{ status: ReservationStatus; count: string }>(),
      this.reservations.find({
        where: { status: Not(ReservationStatus.CANCELLED) },
        select: { id: true, status: true, totalMga: true, payments: true },
      }),
    ]);
    // Encaissé : tout ce qui est payé. À encaisser : le solde des dossiers dont les dates sont bloquées.
    const collectedMga = money.reduce((sum, r) => sum + paidMga(r), 0);
    const dueMga = money
      .filter((r) => [ReservationStatus.DEPOSIT_RECEIVED, ReservationStatus.CONFIRMED].includes(r.status))
      .reduce((sum, r) => sum + balanceMga(r), 0);
    return {
      pendingRequests: pending,
      availableVehicles: fleet.filter((v) => !busy.has(v.id)).length,
      partnerHotels: hotels,
      confirmedReservations: confirmed,
      recent,
      collectedMga,
      dueMga,
      byStatus: Object.fromEntries(statuses.map((s) => [s.status, Number(s.count)])),
    };
  }
}
