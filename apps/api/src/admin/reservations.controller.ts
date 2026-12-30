import {
  Body,
  Controller,
  Delete,
  Get,
  HttpCode,
  Param,
  ParseIntPipe,
  Patch,
  Post,
  Query,
} from '@nestjs/common';
import { PartialType } from '@nestjs/mapped-types';
import { InjectRepository } from '@nestjs/typeorm';
import { IsBoolean, IsEmail, IsEnum, IsIn, IsOptional, IsString, Matches, MaxLength } from 'class-validator';
import { Repository } from 'typeorm';
import { AdminOnly } from '../auth/auth';
import { QuoteService, TripDto } from '../booking/quote.service';
import { ReservationsService } from '../booking/reservations.service';
import { confirmationMessage, refusalMessage, reservationMessage, whatsappLink } from '../booking/whatsapp';
import { today } from '../common/dates';
import { ReservationSource, ReservationStatus, ResourceStatus } from '../common/enums';
import { ListQuery, paginate } from '../common/list';
import { IsDay, Money, Name, Text, Trim } from '../common/validators';
import { env } from '../config/env';
import { Accommodation, Reservation, Vehicle } from '../database/entities';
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
    private readonly service: ReservationsService,
    private readonly quotes: QuoteService,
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

  /** Lien vers la discussion WhatsApp du client. */
  @Get(':id/whatsapp')
  async whatsapp(@Param('id', ParseIntPipe) id: number) {
    const r = await this.service.findOne(id);
    const greeting =
      r.locale === 'en'
        ? `Hello ${r.customerName}, this is Ndao Voyage about your request ${r.reference}.`
        : `Bonjour ${r.customerName}, ici Ndao Voyage au sujet de votre demande ${r.reference}.`;
    // Le message pré-rempli suit l'état : confirmation, refus ou simple bonjour.
    const text =
      r.status === ReservationStatus.CONFIRMED
        ? confirmationMessage(r, env.siteUrl)
        : r.status === ReservationStatus.CANCELLED
          ? refusalMessage(r, 'UNAVAILABLE', env.siteUrl)
          : greeting;
    return { url: whatsappLink(r.customerPhone, text), summary: reservationMessage(r) };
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
    const [pending, confirmed, hotels, fleet, busy, recent, statuses] = await Promise.all([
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
    ]);
    return {
      pendingRequests: pending,
      availableVehicles: fleet.filter((v) => !busy.has(v.id)).length,
      partnerHotels: hotels,
      confirmedReservations: confirmed,
      recent,
      byStatus: Object.fromEntries(statuses.map((s) => [s.status, Number(s.count)])),
    };
  }
}
