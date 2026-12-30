import {
  Column,
  CreateDateColumn,
  Entity,
  Index,
  JoinColumn,
  ManyToOne,
  OneToMany,
  PrimaryGeneratedColumn,
  UpdateDateColumn,
  ValueTransformer,
} from 'typeorm';
import {
  AccommodationType,
  AdminRole,
  BlockReason,
  OptionCategory,
  PaymentMethod,
  PricingUnit,
  ReservationSource,
  ReservationStatus,
  ResourceStatus,
  RoadCondition,
  RoadType,
  VehicleType,
} from '../common/enums';

const numeric: ValueTransformer = {
  to: (v) => v,
  from: (v) => (v === null ? null : Number(v)),
};

const Money = () => Column({ type: 'decimal', precision: 12, scale: 2, default: 0, transformer: numeric });
const Decimal = (scale = 1) => Column({ type: 'decimal', precision: 8, scale, default: 0, transformer: numeric });

abstract class Base {
  @PrimaryGeneratedColumn()
  id: number;

  @CreateDateColumn({ type: 'timestamptz' })
  createdAt: Date;

  @UpdateDateColumn({ type: 'timestamptz' })
  updatedAt: Date;
}

@Entity('admins')
export class Admin extends Base {
  @Column({ unique: true, length: 190 }) email: string;
  @Column({ length: 150 }) fullName: string;
  @Column({ select: false, length: 100 }) passwordHash: string;
  @Column({ type: 'enum', enum: AdminRole, default: AdminRole.ADMIN }) role: AdminRole;
  @Column({ default: true }) isActive: boolean;
  /** Incrémenté pour révoquer les jetons existants (mot de passe changé, désactivation). */
  @Column({ default: 0 }) tokenVersion: number;
  @Column({ type: 'timestamptz', nullable: true }) lastLoginAt: Date | null;
}

@Entity('cities')
export class City extends Base {
  @Column({ unique: true, length: 120 }) name: string;
  @Column({ length: 120 }) region: string;
  @Column({ type: 'decimal', precision: 9, scale: 6, transformer: numeric }) lat: number;
  @Column({ type: 'decimal', precision: 9, scale: 6, transformer: numeric }) lng: number;
  @Column({ default: true }) isActive: boolean;
}

@Entity('road_segments')
@Index(['fromCityId', 'toCityId'], { unique: true })
export class RoadSegment extends Base {
  @Column() fromCityId: number;
  @ManyToOne(() => City, { onDelete: 'RESTRICT' }) @JoinColumn() fromCity: City;
  @Column() toCityId: number;
  @ManyToOne(() => City, { onDelete: 'RESTRICT' }) @JoinColumn() toCity: City;
  @Decimal() distanceKm: number;
  @Decimal() durationHours: number;
  @Column({ type: 'enum', enum: RoadCondition, default: RoadCondition.GOOD }) roadCondition: RoadCondition;
  @Column({ length: 60, default: '' }) roadName: string;
  /** Tracé [lat, lng][] ; null = ligne droite. */
  @Column({ type: 'json', nullable: true }) geometry: [number, number][] | null;
  @Column({ default: true }) isActive: boolean;
}

@Entity('drivers')
export class Driver extends Base {
  @Column({ length: 150 }) fullName: string;
  @Column({ length: 30 }) phone: string;
  @Column({ type: 'json' }) languages: string[];
  @Column({ default: 0 }) yearsExperience: number;
  @Column({ type: 'varchar', length: 255, nullable: true }) photoUrl: string | null;
  @Column({ default: true }) isAvailable: boolean;
  @Column({ default: true }) isActive: boolean;
}

@Entity('vehicles')
export class Vehicle extends Base {
  @Column({ unique: true, length: 170 }) slug: string;
  @Column({ length: 150 }) name: string;
  @Column({ type: 'enum', enum: VehicleType }) type: VehicleType;
  @Column({ type: 'text' }) descriptionFr: string;
  @Column({ type: 'text' }) descriptionEn: string;
  @Column({ type: 'json' }) photos: string[];
  @Column() passengerCapacity: number;
  @Column({ default: 0 }) luggageCapacity: number;
  @Column({ default: false }) airConditioning: boolean;
  @Column({ default: false }) roofRack: boolean;
  @Column({ default: false }) wifi: boolean;
  @Column({ default: 1 }) spareWheels: number;
  @Column({ default: false }) fuelIncluded: boolean;
  @Money() dailyRateEur: number;
  @Money() dailyRateMga: number;
  /** Forfait kilométrique inclus par jour (0 = illimité). */
  @Column({ default: 0 }) includedKmPerDay: number;
  /** Indemnité chauffeur par km hors forfait. */
  @Money() extraKmRateEur: number;
  @Money() extraKmRateMga: number;
  @Column({ type: 'json' }) allowedZones: string[];
  @Column({ type: 'enum', enum: ResourceStatus, default: ResourceStatus.AVAILABLE }) status: ResourceStatus;
  @Column({ default: true }) isActive: boolean;
  @Column({ type: 'int', nullable: true }) driverId: number | null;
  @ManyToOne(() => Driver, { onDelete: 'SET NULL', nullable: true }) @JoinColumn() driver: Driver | null;
}

@Entity('circuits')
export class Circuit extends Base {
  @Column({ unique: true, length: 170 }) slug: string;
  @Column({ length: 150 }) nameFr: string;
  @Column({ length: 150 }) nameEn: string;
  @Column({ type: 'text' }) descriptionFr: string;
  @Column({ type: 'text' }) descriptionEn: string;
  @Column() durationDays: number;
  @Column({ type: 'enum', enum: RoadType, default: RoadType.PAVED }) roadType: RoadType;
  @Column({ default: false }) recommends4x4: boolean;
  @Column({ type: 'json' }) photos: string[];
  @Column({ default: true }) isActive: boolean;
  @OneToMany(() => CircuitStage, (stage) => stage.circuit) stages: CircuitStage[];
}

@Entity('accommodations')
export class Accommodation extends Base {
  @Column({ unique: true, length: 170 }) slug: string;
  @Column({ length: 150 }) name: string;
  @Column({ type: 'enum', enum: AccommodationType }) type: AccommodationType;
  @Column() cityId: number;
  @ManyToOne(() => City, { onDelete: 'RESTRICT' }) @JoinColumn() city: City;
  @Column({ type: 'text' }) descriptionFr: string;
  @Column({ type: 'text' }) descriptionEn: string;
  @Column({ type: 'json' }) photos: string[];
  /** Nombre total de personnes. */
  @Column() capacity: number;
  @Column() rooms: number;
  @Money() pricePerNightEur: number;
  @Money() pricePerNightMga: number;
  @Column({ type: 'json' }) amenities: string[];
  @Column({ type: 'int', nullable: true }) circuitId: number | null;
  @ManyToOne(() => Circuit, { onDelete: 'SET NULL', nullable: true }) @JoinColumn() circuit: Circuit | null;
  @Column({ type: 'enum', enum: ResourceStatus, default: ResourceStatus.AVAILABLE }) status: ResourceStatus;
  @Column({ default: true }) isActive: boolean;
}

@Entity('circuit_stages')
export class CircuitStage extends Base {
  @Column() circuitId: number;
  @ManyToOne(() => Circuit, (c) => c.stages, { onDelete: 'CASCADE' }) @JoinColumn() circuit: Circuit;
  @Column() position: number;
  @Column() fromCityId: number;
  @ManyToOne(() => City, { onDelete: 'RESTRICT' }) @JoinColumn() fromCity: City;
  @Column() toCityId: number;
  @ManyToOne(() => City, { onDelete: 'RESTRICT' }) @JoinColumn() toCity: City;
  @Decimal() distanceKm: number;
  @Decimal() durationHours: number;
  @Column({ type: 'enum', enum: RoadCondition, default: RoadCondition.GOOD }) roadCondition: RoadCondition;
  /** Nuits passées à l'arrivée de l'étape. */
  @Column({ default: 1 }) nights: number;
  @Column({ type: 'int', nullable: true }) accommodationId: number | null;
  @ManyToOne(() => Accommodation, { onDelete: 'SET NULL', nullable: true }) @JoinColumn()
  accommodation: Accommodation | null;
}

@Entity('service_options')
export class ServiceOption extends Base {
  @Column({ length: 150 }) nameFr: string;
  @Column({ length: 150 }) nameEn: string;
  @Column({ type: 'enum', enum: OptionCategory, default: OptionCategory.OTHER }) category: OptionCategory;
  @Column({ type: 'enum', enum: PricingUnit, default: PricingUnit.PER_TRIP }) pricingUnit: PricingUnit;
  @Money() priceEur: number;
  @Money() priceMga: number;
  @Column({ default: true }) isActive: boolean;
}

export interface QuoteLine {
  kind: 'VEHICLE' | 'EXTRA_KM' | 'LODGING' | 'OPTION';
  labelFr: string;
  labelEn: string;
  quantity: number;
  unitEur: number;
  unitMga: number;
  totalEur: number;
  totalMga: number;
  optionId?: number;
}

export interface Stay {
  accommodationId: number;
  name: string;
  checkIn: string;
  checkOut: string;
  rooms: number;
}

export interface SelectedOption {
  id: number;
  quantity: number;
}

/** Paiement enregistré à la main par l'administrateur (MVola, virement, espèces...). */
export interface Payment {
  id: string;
  kind: 'DEPOSIT' | 'BALANCE';
  amountMga: number;
  method: PaymentMethod;
  /** Numéro de transaction ou remarque. */
  note: string;
  /** Jour de réception (AAAA-MM-JJ). */
  receivedAt: string;
}

@Entity('reservations')
export class Reservation extends Base {
  @Column({ unique: true, length: 20 }) reference: string;
  @Column({ length: 150 }) customerName: string;
  @Column({ length: 30 }) customerPhone: string;
  @Column({ type: 'varchar', length: 190, nullable: true }) customerEmail: string | null;
  @Column({ length: 2, default: 'fr' }) locale: string;
  @Column({ type: 'text', nullable: true }) message: string | null;
  @Column({ type: 'text', nullable: true }) adminNotes: string | null;

  @Column({ type: 'int', nullable: true }) circuitId: number | null;
  @ManyToOne(() => Circuit, { onDelete: 'SET NULL', nullable: true }) @JoinColumn() circuit: Circuit | null;
  @Column({ type: 'int', nullable: true }) vehicleId: number | null;
  @ManyToOne(() => Vehicle, { onDelete: 'SET NULL', nullable: true }) @JoinColumn() vehicle: Vehicle | null;
  @Column({ type: 'int', nullable: true }) accommodationId: number | null;
  @ManyToOne(() => Accommodation, { onDelete: 'SET NULL', nullable: true }) @JoinColumn()
  accommodation: Accommodation | null;
  @Column({ type: 'int', nullable: true }) departureCityId: number | null;
  @ManyToOne(() => City, { onDelete: 'SET NULL', nullable: true }) @JoinColumn() departureCity: City | null;
  @Column({ type: 'int', nullable: true }) destinationCityId: number | null;
  @ManyToOne(() => City, { onDelete: 'SET NULL', nullable: true }) @JoinColumn() destinationCity: City | null;

  @Column({ type: 'date' }) startDate: string;
  @Column({ type: 'date' }) endDate: string;
  @Column() travelers: number;
  @Column({ default: true }) includeLodging: boolean;

  /** Instantanés pris à la création : l'historique survit aux modifications du catalogue. */
  @Column({ length: 300, default: '' }) tripLabel: string;
  @Column({ type: 'varchar', length: 150, nullable: true }) vehicleName: string | null;
  @Column({ type: 'json' }) selectedOptions: SelectedOption[];
  @Column({ type: 'json' }) stays: Stay[];
  @Column({ type: 'json' }) priceLines: QuoteLine[];
  @Money() totalEur: number;
  @Money() totalMga: number;
  /** Prix fixé manuellement par un admin (devis négocié). */
  @Column({ default: false }) priceOverridden: boolean;

  @Index()
  @Column({ type: 'enum', enum: ReservationStatus, default: ReservationStatus.PENDING_WHATSAPP })
  status: ReservationStatus;
  @Column({ type: 'enum', enum: ReservationSource, default: ReservationSource.WEBSITE }) source: ReservationSource;
  @Column({ type: 'timestamptz', nullable: true }) confirmedAt: Date | null;

  /** Date d'envoi du devis au client. */
  @Column({ type: 'timestamptz', nullable: true }) quoteSentAt: Date | null;
  /** Acompte demandé, figé à l'envoi du devis. */
  @Money() depositEur: number;
  @Money() depositMga: number;
  @Column({ type: 'json', default: () => "'[]'" }) payments: Payment[];

  /** Chauffeur affecté (par défaut celui du véhicule). */
  @Column({ type: 'int', nullable: true }) driverId: number | null;
  @ManyToOne(() => Driver, { onDelete: 'SET NULL', nullable: true }) @JoinColumn() driver: Driver | null;

  /** Moment où le client a accepté les conditions en envoyant sa demande. */
  @Column({ type: 'timestamptz', nullable: true }) termsAcceptedAt: Date | null;
}

/** Réglages du site (une seule ligne, id = 1) : paiement, acompte, conditions de vente. */
@Entity('site_settings')
export class SiteSettings {
  @PrimaryGeneratedColumn() id: number;
  @Column({ length: 40, default: '' }) mvolaNumber: string;
  @Column({ length: 150, default: '' }) mvolaName: string;
  @Column({ default: 30 }) depositPercent: number;
  @Column({ type: 'text', default: '' }) termsFr: string;
  @Column({ type: 'text', default: '' }) termsEn: string;
  @UpdateDateColumn({ type: 'timestamptz' }) updatedAt: Date;
}

/** Avis laissé par un client après son voyage ; publié seulement après validation de l'administrateur. */
@Entity('reviews')
export class Review extends Base {
  @Index({ unique: true })
  @Column() reservationId: number;
  @ManyToOne(() => Reservation, { onDelete: 'CASCADE' }) @JoinColumn() reservation: Reservation;
  @Column() rating: number;
  @Column({ type: 'text' }) comment: string;
  /** Prénom et initiale : jamais le nom complet. */
  @Column({ length: 80 }) displayName: string;
  @Column({ length: 300, default: '' }) tripLabel: string;
  @Column({ length: 2, default: 'fr' }) locale: string;
  @Column({ default: false }) isPublished: boolean;
}

/** Période indisponible (bornes incluses). */
@Entity('availability_blocks')
@Index(['vehicleId', 'startDate', 'endDate'])
@Index(['accommodationId', 'startDate', 'endDate'])
export class AvailabilityBlock extends Base {
  @Column({ type: 'int', nullable: true }) vehicleId: number | null;
  @ManyToOne(() => Vehicle, { onDelete: 'CASCADE', nullable: true }) @JoinColumn() vehicle: Vehicle | null;
  @Column({ type: 'int', nullable: true }) accommodationId: number | null;
  @ManyToOne(() => Accommodation, { onDelete: 'CASCADE', nullable: true }) @JoinColumn()
  accommodation: Accommodation | null;
  @Column({ type: 'int', nullable: true }) reservationId: number | null;
  @ManyToOne(() => Reservation, { onDelete: 'CASCADE', nullable: true }) @JoinColumn()
  reservation: Reservation | null;
  @Column({ type: 'date' }) startDate: string;
  @Column({ type: 'date' }) endDate: string;
  /** Chambres bloquées (hébergement uniquement). */
  @Column({ default: 1 }) rooms: number;
  @Column({ type: 'enum', enum: BlockReason, default: BlockReason.RESERVATION }) reason: BlockReason;
  @Column({ length: 255, default: '' }) note: string;
}

export const entities = [
  Admin,
  City,
  RoadSegment,
  Driver,
  Vehicle,
  Circuit,
  Accommodation,
  CircuitStage,
  ServiceOption,
  Reservation,
  AvailabilityBlock,
  SiteSettings,
  Review,
];
