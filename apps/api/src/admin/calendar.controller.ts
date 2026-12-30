import { BadRequestException, Controller, Get, Query } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { In, LessThanOrEqual, MoreThanOrEqual, Repository } from 'typeorm';
import { AdminOnly } from '../auth/auth';
import { addDays, diffDays } from '../common/dates';
import { BLOCKING_STATUSES, BlockReason, ReservationStatus } from '../common/enums';
import { IsDay } from '../common/validators';
import { Accommodation, AvailabilityBlock, Driver, Reservation, Vehicle } from '../database/entities';

class CalendarQuery {
  @IsDay() from: string;
  @IsDay() to: string;
}

interface CalendarItem {
  start: string;
  end: string;
  /** RESERVATION = dates bloquées ; REQUEST = demande ou devis non payé ; MANUAL / MAINTENANCE = blocage saisi à la main. */
  kind: 'RESERVATION' | 'REQUEST' | 'MANUAL' | 'MAINTENANCE';
  reservationId?: number;
  reference?: string;
  customer?: string;
  status?: ReservationStatus;
  rooms?: number;
  note?: string;
}

interface CalendarRow {
  id: number;
  name: string;
  sub?: string;
  maintenance?: boolean;
  items: CalendarItem[];
}

/** Planning des véhicules, hébergements et chauffeurs sur une période (62 jours au plus). */
@Controller('admin/calendar')
@AdminOnly()
export class CalendarController {
  constructor(
    @InjectRepository(Vehicle) private readonly vehicles: Repository<Vehicle>,
    @InjectRepository(Accommodation) private readonly accommodations: Repository<Accommodation>,
    @InjectRepository(Driver) private readonly drivers: Repository<Driver>,
    @InjectRepository(AvailabilityBlock) private readonly blocks: Repository<AvailabilityBlock>,
    @InjectRepository(Reservation) private readonly reservations: Repository<Reservation>,
  ) {}

  @Get()
  async calendar(@Query() { from, to }: CalendarQuery) {
    if (to < from || diffDays(from, to) > 62) throw new BadRequestException('Période de 62 jours au maximum');

    const [vehicles, accommodations, drivers, blocks, requests, booked] = await Promise.all([
      this.vehicles.find({ where: { isActive: true }, order: { name: 'ASC' } }),
      this.accommodations.find({ where: { isActive: true }, relations: { city: true }, order: { name: 'ASC' } }),
      this.drivers.find({ where: { isActive: true }, order: { fullName: 'ASC' } }),
      this.blocks.find({
        where: { startDate: LessThanOrEqual(to), endDate: MoreThanOrEqual(from) },
        relations: { reservation: true },
      }),
      // Demandes et devis : elles ne bloquent rien mais montrent les conflits à venir.
      this.reservations.find({
        where: {
          status: In([ReservationStatus.PENDING_WHATSAPP, ReservationStatus.QUOTE_SENT]),
          startDate: LessThanOrEqual(to),
          endDate: MoreThanOrEqual(from),
        },
      }),
      this.reservations.find({
        where: { status: In(BLOCKING_STATUSES), startDate: LessThanOrEqual(to), endDate: MoreThanOrEqual(from) },
      }),
    ]);

    const fromReservation = (r: Reservation, kind: CalendarItem['kind'], start = r.startDate, end = r.endDate): CalendarItem => ({
      start,
      end,
      kind,
      reservationId: r.id,
      reference: r.reference,
      customer: r.customerName,
      status: r.status,
    });
    const blockKind = (b: AvailabilityBlock): CalendarItem['kind'] =>
      b.reason === BlockReason.RESERVATION ? 'RESERVATION' : b.reason === BlockReason.MAINTENANCE ? 'MAINTENANCE' : 'MANUAL';
    const blockItem = (b: AvailabilityBlock): CalendarItem => ({
      ...(b.reservation ? fromReservation(b.reservation, 'RESERVATION', b.startDate, b.endDate) : { start: b.startDate, end: b.endDate, kind: blockKind(b) }),
      kind: blockKind(b),
      rooms: b.rooms,
      note: b.note || undefined,
    });

    const vehicleRows: CalendarRow[] = vehicles.map((v) => ({
      id: v.id,
      name: v.name,
      sub: v.type,
      maintenance: v.status === 'MAINTENANCE',
      items: [
        ...blocks.filter((b) => b.vehicleId === v.id).map(blockItem),
        ...requests.filter((r) => r.vehicleId === v.id).map((r) => fromReservation(r, 'REQUEST')),
      ],
    }));

    const stayRows: CalendarRow[] = accommodations.map((h) => ({
      id: h.id,
      name: h.name,
      sub: `${h.city?.name ?? ''} · ${h.rooms}`,
      maintenance: h.status === 'MAINTENANCE',
      items: [
        ...blocks.filter((b) => b.accommodationId === h.id).map(blockItem),
        ...requests
          .flatMap((r) => r.stays.filter((s) => s.accommodationId === h.id).map((s) => ({ r, s })))
          .map(({ r, s }) => ({ ...fromReservation(r, 'REQUEST', s.checkIn, addDays(s.checkOut, -1)), rooms: s.rooms })),
      ],
    }));

    const driverRows: CalendarRow[] = drivers.map((d) => ({
      id: d.id,
      name: d.fullName,
      items: [
        ...booked.filter((r) => r.driverId === d.id).map((r) => fromReservation(r, 'RESERVATION')),
        ...requests.filter((r) => r.driverId === d.id).map((r) => fromReservation(r, 'REQUEST')),
      ],
    }));

    return { from, to, vehicles: vehicleRows, accommodations: stayRows, drivers: driverRows };
  }
}
