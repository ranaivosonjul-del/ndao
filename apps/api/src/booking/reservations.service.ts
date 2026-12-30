import { BadRequestException, ConflictException, Injectable, NotFoundException } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { randomInt, randomUUID } from 'node:crypto';
import { EntityManager, MoreThanOrEqual, Not, Repository } from 'typeorm';
import { addDays, today } from '../common/dates';
import {
  BLOCKING_STATUSES,
  BlockReason,
  PaymentMethod,
  ReservationSource,
  ReservationStatus,
  ResourceStatus,
} from '../common/enums';
import { Accommodation, AvailabilityBlock, Driver, Payment, Reservation, Vehicle } from '../database/entities';
import { AvailabilityService } from './availability.service';
import { depositFor, paidMga } from './payments';
import { Quote, QuoteService, TripDto } from './quote.service';
import { SettingsService } from './settings.service';

export interface ReservationData {
  customerName?: string;
  customerPhone?: string;
  customerEmail?: string | null;
  locale?: string;
  message?: string | null;
  adminNotes?: string | null;
  status?: ReservationStatus;
  totalEur?: number;
  totalMga?: number;
  // Champs gérés par le serveur (jamais lus depuis un formulaire).
  quoteSentAt?: Date;
  depositEur?: number;
  depositMga?: number;
  driverId?: number | null;
  termsAcceptedAt?: Date | null;
}

export interface PaymentInput {
  amountMga: number;
  method: PaymentMethod;
  note?: string;
  receivedAt?: string;
  kind?: Payment['kind'];
}

const TRIP_KEYS = [
  'circuitId',
  'vehicleId',
  'accommodationId',
  'departureCityId',
  'destinationCityId',
  'startDate',
  'endDate',
  'travelers',
  'includeLodging',
  'options',
] as const;

export const phoneDigits = (phone: string) => phone.replace(/\D/g, '').replace(/^00/, '');

/** Signaux affichés à l'administrateur sur une réservation encore active. */
export interface ReservationAlert {
  /** Même client, même voyage, mêmes dates : probablement envoyée deux fois. */
  duplicates: string[];
  /** Autres demandes actives sur le même véhicule et des dates qui se chevauchent. */
  overlaps: string[];
  /** Une réservation déjà confirmée occupe ce véhicule sur ces dates : impossible à confirmer. */
  taken: string[];
}

const ALPHABET = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';

function newReference() {
  const stamp = new Date().toISOString().slice(2, 10).replace(/-/g, '');
  const code = Array.from({ length: 4 }, () => ALPHABET[randomInt(ALPHABET.length)]).join('');
  return `NV-${stamp}-${code}`;
}

const tripColumns = (trip: TripDto, quote: Quote, locale: string) => ({
  circuitId: trip.circuitId ?? null,
  vehicleId: trip.vehicleId ?? null,
  accommodationId: trip.circuitId ? null : (trip.accommodationId ?? null),
  departureCityId: trip.departureCityId ?? null,
  destinationCityId: trip.destinationCityId ?? null,
  startDate: quote.startDate,
  endDate: quote.endDate,
  travelers: trip.travelers,
  includeLodging: trip.includeLodging !== false,
  selectedOptions: (trip.options ?? []).map((o) => ({ id: o.id, quantity: o.quantity ?? 1 })),
  tripLabel: locale === 'en' ? quote.tripLabelEn : quote.tripLabelFr,
  vehicleName: quote.vehicleName,
  stays: quote.stays,
  priceLines: quote.lines,
});

@Injectable()
export class ReservationsService {
  constructor(
    @InjectRepository(Reservation) private readonly reservations: Repository<Reservation>,
    private readonly quotes: QuoteService,
    private readonly availability: AvailabilityService,
    private readonly settings: SettingsService,
  ) {}

  async findOne(id: number) {
    const reservation = await this.reservations.findOne({
      where: { id },
      relations: { circuit: true, vehicle: true, accommodation: true, departureCity: true, destinationCity: true },
    });
    if (!reservation) throw new NotFoundException('Réservation introuvable');
    return reservation;
  }

  async create(trip: TripDto, data: ReservationData, source: ReservationSource) {
    const fromSite = source === ReservationSource.WEBSITE;
    const quote = await this.quotes.quote(trip, { publicOnly: fromSite });
    const locale = data.locale ?? 'fr';
    const manualPrice = data.totalEur !== undefined || data.totalMga !== undefined;
    const status = data.status ?? ReservationStatus.PENDING_WHATSAPP;

    return this.reservations.manager.transaction(async (manager) => {
      const vehicle = trip.vehicleId ? await manager.findOneBy(Vehicle, { id: trip.vehicleId }) : null;
      let reference = newReference();
      while (await manager.existsBy(Reservation, { reference })) reference = newReference();
      const saved = await manager.save(
        manager.create(Reservation, {
          ...tripColumns(trip, quote, locale),
          reference,
          source,
          locale,
          customerName: data.customerName,
          customerPhone: data.customerPhone,
          customerEmail: data.customerEmail ?? null,
          message: data.message ?? null,
          adminNotes: data.adminNotes ?? null,
          driverId: data.driverId !== undefined ? data.driverId : (vehicle?.driverId ?? null),
          termsAcceptedAt: data.termsAcceptedAt ?? null,
          totalEur: data.totalEur ?? quote.totalEur,
          totalMga: data.totalMga ?? quote.totalMga,
          priceOverridden: manualPrice,
          status,
          confirmedAt: status === ReservationStatus.CONFIRMED ? new Date() : null,
        }),
      );
      await this.syncBlocks(manager, saved);
      return saved;
    });
  }

  /**
   * Modifie une réservation. Le prix n'est recalculé que si le voyage change ;
   * les dates bloquées suivent le statut, dans la même transaction.
   */
  async update(id: number, trip: Partial<TripDto>, data: ReservationData & { recalculate?: boolean }) {
    const current = await this.findOne(id);
    const tripChanged =
      data.recalculate ||
      TRIP_KEYS.some((key) => trip[key] !== undefined && this.differs(current, key, trip[key]));
    const changes: Partial<Reservation> = {};

    if (tripChanged) {
      const merged: TripDto = {
        circuitId: current.circuitId,
        vehicleId: current.vehicleId,
        accommodationId: current.accommodationId,
        departureCityId: current.departureCityId,
        destinationCityId: current.destinationCityId,
        startDate: current.startDate,
        endDate: current.endDate,
        travelers: current.travelers,
        includeLodging: current.includeLodging,
        options: current.selectedOptions,
        ...trip,
      };
      const quote = await this.quotes.quote(merged, { publicOnly: false, excludeReservationId: id });
      Object.assign(changes, tripColumns(merged, quote, data.locale ?? current.locale), {
        totalEur: quote.totalEur,
        totalMga: quote.totalMga,
        priceOverridden: false,
      });
    }

    // Un autre véhicule amène son chauffeur, sauf si l'administrateur en désigne un.
    if (changes.vehicleId !== undefined && changes.vehicleId !== current.vehicleId && data.driverId === undefined) {
      const vehicle = changes.vehicleId ? await this.reservations.manager.findOneBy(Vehicle, { id: changes.vehicleId }) : null;
      changes.driverId = vehicle?.driverId ?? null;
    }

    const { recalculate: _, totalEur, totalMga, ...fields } = data;
    Object.assign(changes, Object.fromEntries(Object.entries(fields).filter(([, v]) => v !== undefined)));
    // Un prix identique à l'actuel est un simple renvoi du formulaire, pas un prix négocié.
    if (totalEur !== undefined && totalEur !== current.totalEur) {
      Object.assign(changes, { totalEur, priceOverridden: true });
    }
    if (totalMga !== undefined && totalMga !== current.totalMga) {
      Object.assign(changes, { totalMga, priceOverridden: true });
    }

    await this.reservations.manager.transaction(async (manager) => {
      const locked = await manager.findOne(Reservation, { where: { id }, lock: { mode: 'pessimistic_write' } });
      if (!locked) throw new NotFoundException('Réservation introuvable');
      const { confirmedAt, status: previousStatus } = locked;
      Object.assign(locked, changes);
      locked.confirmedAt = locked.status === ReservationStatus.CONFIRMED ? (confirmedAt ?? new Date()) : null;
      await manager.save(locked);
      // Modifier une note ne doit pas revérifier les disponibilités d'une réservation déjà bloquée.
      if (tripChanged || locked.status !== previousStatus) await this.syncBlocks(manager, locked);
    });
    return this.findOne(id);
  }

  /**
   * Refuse une demande : elle passe en « Annulée » (les dates bloquées sont libérées) et le motif est noté.
   * On annule plutôt que de supprimer pour que le client voie « Annulée » dans le suivi.
   */
  async refuse(id: number, reason: 'UNAVAILABLE' | 'OTHER') {
    const current = await this.findOne(id);
    const label = reason === 'UNAVAILABLE' ? 'indisponible' : 'autre motif';
    const note = `Refusée le ${today()} (${label})`;
    const adminNotes = [current.adminNotes, note].filter(Boolean).join('\n');
    return this.update(id, {}, { status: ReservationStatus.CANCELLED, adminNotes });
  }

  /** Doublons et chevauchements entre les réservations encore actives (non annulées, non terminées). */
  async alerts(): Promise<Record<number, ReservationAlert>> {
    const active = await this.reservations.find({
      where: { status: Not(ReservationStatus.CANCELLED), endDate: MoreThanOrEqual(today()) },
    });
    const result: Record<number, ReservationAlert> = {};
    for (const a of active) {
      const alert: ReservationAlert = { duplicates: [], overlaps: [], taken: [] };
      for (const b of active) {
        if (a.id === b.id) continue;
        const sameTrip =
          phoneDigits(a.customerPhone) === phoneDigits(b.customerPhone) &&
          a.circuitId === b.circuitId &&
          a.vehicleId === b.vehicleId &&
          a.startDate === b.startDate &&
          a.endDate === b.endDate;
        if (sameTrip) {
          alert.duplicates.push(b.reference);
          continue;
        }
        const sameVehicle = a.vehicleId !== null && a.vehicleId === b.vehicleId;
        if (sameVehicle && a.startDate <= b.endDate && b.startDate <= a.endDate) {
          alert.overlaps.push(b.reference);
          if (BLOCKING_STATUSES.includes(b.status) && !BLOCKING_STATUSES.includes(a.status)) {
            alert.taken.push(b.reference);
          }
        }
      }
      if (alert.duplicates.length || alert.overlaps.length) result[a.id] = alert;
    }
    return result;
  }

  /** Demande identique (même numéro, même voyage, mêmes dates) envoyée depuis le site dans les dernières 24 h. */
  async findRecentDuplicate(trip: TripDto, phone: string) {
    const since = new Date(Date.now() - 24 * 3_600_000);
    const candidates = await this.reservations.find({
      where: {
        status: Not(ReservationStatus.CANCELLED),
        source: ReservationSource.WEBSITE,
        startDate: trip.startDate,
        circuitId: trip.circuitId ?? undefined,
        vehicleId: trip.vehicleId ?? undefined,
        createdAt: MoreThanOrEqual(since),
      },
    });
    return candidates.find(
      (r) =>
        phoneDigits(r.customerPhone) === phoneDigits(phone) &&
        r.travelers === trip.travelers &&
        r.circuitId === (trip.circuitId ?? null) &&
        r.vehicleId === (trip.vehicleId ?? null) &&
        r.departureCityId === (trip.departureCityId ?? null) &&
        r.destinationCityId === (trip.destinationCityId ?? null) &&
        (trip.circuitId || r.endDate === (trip.endDate ?? trip.startDate)),
    );
  }

  /**
   * Envoie le devis : l'acompte est calculé (pourcentage des réglages) et figé, le statut passe à « Devis envoyé ».
   * Le message WhatsApp est construit par le contrôleur.
   */
  async sendQuote(id: number, percent?: number) {
    const settings = await this.settings.get();
    if (!settings.mvolaNumber) {
      throw new BadRequestException('Renseignez d’abord votre numéro MVola dans Paramètres.');
    }
    const current = await this.findOne(id);
    if (![ReservationStatus.PENDING_WHATSAPP, ReservationStatus.QUOTE_SENT].includes(current.status)) {
      throw new ConflictException('Le devis ne peut être envoyé que pour une demande en attente.');
    }
    const deposit = depositFor({ eur: current.totalEur, mga: current.totalMga }, percent ?? settings.depositPercent);
    return this.update(id, {}, {
      status: ReservationStatus.QUOTE_SENT,
      quoteSentAt: new Date(),
      depositEur: deposit.eur,
      depositMga: deposit.mga,
    });
  }

  /**
   * Enregistre un paiement reçu. Quand l'acompte est atteint, la réservation passe à « Acompte reçu »
   * et bloque ses dates — le tout dans une transaction : si le véhicule n'est plus libre, rien n'est enregistré.
   */
  async addPayment(id: number, input: PaymentInput) {
    const settings = await this.settings.get();
    await this.reservations.manager.transaction(async (manager) => {
      const locked = await manager.findOne(Reservation, { where: { id }, lock: { mode: 'pessimistic_write' } });
      if (!locked) throw new NotFoundException('Réservation introuvable');
      if (locked.status === ReservationStatus.CANCELLED) {
        throw new ConflictException('Cette réservation est annulée : impossible d’enregistrer un paiement.');
      }
      const previousStatus = locked.status;
      const first = locked.payments.length === 0;
      locked.payments = [
        ...locked.payments,
        {
          id: randomUUID(),
          kind: input.kind ?? (first ? 'DEPOSIT' : 'BALANCE'),
          amountMga: input.amountMga,
          method: input.method,
          note: input.note ?? '',
          receivedAt: input.receivedAt ?? today(),
        },
      ];
      if (locked.depositMga <= 0) {
        const deposit = depositFor({ eur: locked.totalEur, mga: locked.totalMga }, settings.depositPercent);
        locked.depositEur = deposit.eur;
        locked.depositMga = deposit.mga;
      }
      const waiting = [ReservationStatus.PENDING_WHATSAPP, ReservationStatus.QUOTE_SENT].includes(locked.status);
      if (waiting && paidMga(locked) >= locked.depositMga) locked.status = ReservationStatus.DEPOSIT_RECEIVED;
      await manager.save(locked);
      if (locked.status !== previousStatus) await this.syncBlocks(manager, locked);
    });
    return this.findOne(id);
  }

  /** Supprime un paiement saisi par erreur ; sans acompte suffisant, les dates bloquées sont libérées. */
  async removePayment(id: number, paymentId: string) {
    await this.reservations.manager.transaction(async (manager) => {
      const locked = await manager.findOne(Reservation, { where: { id }, lock: { mode: 'pessimistic_write' } });
      if (!locked) throw new NotFoundException('Réservation introuvable');
      if (!locked.payments.some((p) => p.id === paymentId)) throw new NotFoundException('Paiement introuvable');
      locked.payments = locked.payments.filter((p) => p.id !== paymentId);
      const previousStatus = locked.status;
      if (locked.status === ReservationStatus.DEPOSIT_RECEIVED && paidMga(locked) < locked.depositMga) {
        locked.status = ReservationStatus.QUOTE_SENT;
      }
      await manager.save(locked);
      if (locked.status !== previousStatus) await this.syncBlocks(manager, locked);
    });
    return this.findOne(id);
  }

  /** Affecte un chauffeur ; refuse s'il est déjà pris par une réservation payée aux mêmes dates. */
  async assignDriver(id: number, driverId: number | null) {
    const current = await this.findOne(id);
    if (driverId !== null) {
      const driver = await this.reservations.manager.findOneBy(Driver, { id: driverId });
      if (!driver || !driver.isActive) throw new NotFoundException('Chauffeur introuvable');
      const clash = await this.reservations
        .createQueryBuilder('r')
        .where('r.driverId = :driverId AND r.id <> :id', { driverId, id })
        .andWhere('r.status IN (:...statuses)', { statuses: BLOCKING_STATUSES })
        .andWhere('r.startDate <= :end AND r.endDate >= :start', { start: current.startDate, end: current.endDate })
        .getOne();
      if (clash) {
        throw new ConflictException(`${driver.fullName} est déjà affecté à la réservation ${clash.reference} sur ces dates`);
      }
    }
    return this.update(id, {}, { driverId });
  }

  confirm(id: number) {
    return this.update(id, {}, { status: ReservationStatus.CONFIRMED });
  }

  async remove(id: number) {
    // Les blocages liés disparaissent par cascade.
    await this.reservations.remove(await this.findOne(id));
  }

  private differs(current: Reservation, key: (typeof TRIP_KEYS)[number], value: unknown) {
    if (key === 'options') {
      const normalize = (list: { id: number; quantity?: number }[]) =>
        JSON.stringify(list.map((o) => [o.id, o.quantity ?? 1]).sort((a, b) => a[0] - b[0]));
      return normalize(value as []) !== normalize(current.selectedOptions);
    }
    // La date de fin d'un circuit est calculée.
    if (key === 'endDate' && current.circuitId) return false;
    return (current[key] ?? null) !== (value ?? null);
  }

  /**
   * Bloque (ou libère) véhicule et chambres selon le statut. Les lignes concernées sont
   * verrouillées pour empêcher deux confirmations simultanées sur les mêmes dates.
   */
  private async syncBlocks(manager: EntityManager, r: Reservation) {
    await manager.delete(AvailabilityBlock, { reservationId: r.id });
    if (!BLOCKING_STATUSES.includes(r.status)) return;
    const blocks = manager.getRepository(AvailabilityBlock);

    if (r.vehicleId) {
      const vehicle = await manager.findOne(Vehicle, {
        where: { id: r.vehicleId },
        lock: { mode: 'pessimistic_write' },
      });
      if (!vehicle) throw new ConflictException('Le véhicule de cette réservation n’existe plus');
      if (vehicle.status === ResourceStatus.MAINTENANCE) {
        throw new ConflictException(`${vehicle.name} est en maintenance`);
      }
      if (!(await this.availability.vehicleIsFree(vehicle.id, r.startDate, r.endDate, r.id, blocks))) {
        throw new ConflictException(`${vehicle.name} est déjà réservé sur ces dates`);
      }
      await blocks.insert({
        vehicleId: vehicle.id,
        reservationId: r.id,
        startDate: r.startDate,
        endDate: r.endDate,
        reason: BlockReason.RESERVATION,
      });
    }

    // Ordre stable des verrous pour éviter les interblocages.
    for (const stay of [...r.stays].sort((a, b) => a.accommodationId - b.accommodationId)) {
      const accommodation = await manager.findOne(Accommodation, {
        where: { id: stay.accommodationId },
        lock: { mode: 'pessimistic_write' },
      });
      if (!accommodation) throw new ConflictException(`L’hébergement « ${stay.name} » n’existe plus`);
      const lastNight = addDays(stay.checkOut, -1);
      const free = await this.availability.freeRooms(accommodation, stay.checkIn, lastNight, undefined, blocks);
      if (accommodation.status === ResourceStatus.MAINTENANCE || free < stay.rooms) {
        throw new ConflictException(`${accommodation.name} : pas assez de chambres libres sur ces dates`);
      }
      await blocks.insert({
        accommodationId: accommodation.id,
        reservationId: r.id,
        startDate: stay.checkIn,
        endDate: lastNight,
        rooms: stay.rooms,
        reason: BlockReason.RESERVATION,
      });
    }
  }
}
