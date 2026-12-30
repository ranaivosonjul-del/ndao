export enum AdminRole {
  SUPER_ADMIN = 'SUPER_ADMIN',
  ADMIN = 'ADMIN',
}

export enum VehicleType {
  FOUR_BY_FOUR = '4X4',
  MINIBUS = 'MINIBUS',
  SEDAN = 'BERLINE',
}

/** Statut saisi par l'admin. « RESERVED » est déduit des périodes bloquées. */
export enum ResourceStatus {
  AVAILABLE = 'DISPONIBLE',
  MAINTENANCE = 'MAINTENANCE',
}

export enum AccommodationType {
  HOTEL = 'HOTEL',
  LODGE = 'LODGE',
  BUNGALOW = 'BUNGALOW',
}

export enum RoadType {
  PAVED = 'BITUMEE',
  TRACK = 'PISTE',
  MIXED = 'MIXTE',
}

export enum RoadCondition {
  GOOD = 'BON',
  FAIR = 'MOYEN',
  POOR = 'DEGRADE',
  TRACK = 'PISTE',
}

export enum OptionCategory {
  GUIDE = 'GUIDE',
  TRANSFER = 'TRANSFERT',
  FUEL = 'CARBURANT',
  BABY_SEAT = 'SIEGE_BEBE',
  VEHICLE = 'EQUIPEMENT_VEHICULE',
  LODGING = 'EQUIPEMENT_HEBERGEMENT',
  OTHER = 'AUTRE',
}

export enum PricingUnit {
  PER_TRIP = 'PAR_SEJOUR',
  PER_DAY = 'PAR_JOUR',
  PER_NIGHT = 'PAR_NUIT',
  PER_PERSON = 'PAR_PERSONNE',
  PER_PERSON_PER_DAY = 'PAR_PERSONNE_PAR_JOUR',
}

export enum ReservationStatus {
  PENDING_WHATSAPP = 'EN_ATTENTE_WHATSAPP',
  QUOTE_SENT = 'DEVIS_ENVOYE',
  DEPOSIT_RECEIVED = 'ACOMPTE_RECU',
  CONFIRMED = 'CONFIRMEE',
  CANCELLED = 'ANNULEE',
}

export enum ReservationSource {
  WEBSITE = 'SITE',
  ADMIN = 'ADMIN',
}

export enum BlockReason {
  RESERVATION = 'RESERVATION',
  MANUAL = 'MANUEL',
  MAINTENANCE = 'MAINTENANCE',
}

export enum PaymentMethod {
  MVOLA = 'MVOLA',
  ORANGE_MONEY = 'ORANGE_MONEY',
  AIRTEL_MONEY = 'AIRTEL_MONEY',
  TRANSFER = 'VIREMENT',
  CASH = 'ESPECES',
  OTHER = 'AUTRE',
}

/** Statuts qui bloquent véhicule et chambres : le client a payé son acompte ou la réservation est confirmée. */
export const BLOCKING_STATUSES = [ReservationStatus.DEPOSIT_RECEIVED, ReservationStatus.CONFIRMED];
