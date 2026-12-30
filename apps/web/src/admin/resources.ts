/** Description déclarative des modules CRUD du back-office. */

export interface Option {
  value: string | number | boolean;
  label: string;
}

export interface Field {
  key: string;
  type: 'text' | 'email' | 'password' | 'number' | 'textarea' | 'bool' | 'select' | 'multi' | 'tags';
  /** Valeurs fixes d'une énumération (libellés dans i18n `enum.<group>`). */
  enum?: { group: string; values: string[] };
  /** Valeurs chargées depuis un autre module. */
  relation?: { endpoint: string; label: (row: any) => string };
  required?: boolean;
  nullable?: boolean;
  wide?: boolean;
  step?: string;
  default?: unknown;
}

export interface Column {
  key: string;
  label?: string;
  type?: 'bool' | 'enum' | 'eur' | 'text' | 'photo' | 'badge';
  group?: string;
  value?: (row: any, format: any) => string;
}

export interface Resource {
  endpoint: string;
  title: (row: any) => string;
  columns: Column[];
  filters: { key: string; label: string; enum?: Field['enum']; relation?: Field['relation']; bool?: boolean }[];
  fields: Field[];
  photos?: 'multi' | 'single';
  extra?: 'vehicle-blocks' | 'circuit-stages';
}

const VEHICLE_TYPES = { group: 'vehicleType', values: ['4X4', 'MINIBUS', 'BERLINE'] };
const STAY_TYPES = { group: 'accommodationType', values: ['HOTEL', 'LODGE', 'BUNGALOW'] };
const STATUS = { group: 'resourceStatus', values: ['DISPONIBLE', 'MAINTENANCE'] };
const ROAD_TYPES = { group: 'roadType', values: ['BITUMEE', 'PISTE', 'MIXTE'] };
export const ROAD_CONDITIONS = { group: 'roadCondition', values: ['BON', 'MOYEN', 'DEGRADE', 'PISTE'] };
const CATEGORIES = {
  group: 'optionCategory',
  values: ['GUIDE', 'TRANSFERT', 'CARBURANT', 'SIEGE_BEBE', 'EQUIPEMENT_VEHICULE', 'EQUIPEMENT_HEBERGEMENT', 'AUTRE'],
};
const UNITS = {
  group: 'pricingUnit',
  values: ['PAR_SEJOUR', 'PAR_JOUR', 'PAR_NUIT', 'PAR_PERSONNE', 'PAR_PERSONNE_PAR_JOUR'],
};
const AMENITIES = {
  group: 'amenity',
  values: [
    'wifi',
    'breakfast',
    'restaurant',
    'pool',
    'parking',
    'hot_water',
    'air_conditioning',
    'solar_power',
    'mosquito_net',
    'guide_on_site',
  ],
};
const LANGUAGES = { group: 'language', values: ['FR', 'EN', 'MG'] };
const ROLES = { group: 'role', values: ['ADMIN', 'SUPER_ADMIN'] };

const cities = { endpoint: '/admin/cities?limit=200', label: (c: any) => c.name };
const active: Field = { key: 'isActive', type: 'bool', default: true };
const activeFilter = { key: 'isActive', label: 'isActive', bool: true };

export const resources: Record<string, Resource> = {
  vehicles: {
    endpoint: '/admin/vehicles',
    title: (v) => v.name,
    photos: 'multi',
    extra: 'vehicle-blocks',
    columns: [
      { key: 'photos', label: 'photo', type: 'photo' },
      { key: 'name' },
      { key: 'type', type: 'enum', group: 'vehicleType' },
      { key: 'passengerCapacity' },
      { key: 'dailyRateEur', label: 'price', type: 'eur' },
      { key: 'driver', label: 'driverId', value: (v) => v.driver?.fullName ?? '—' },
      { key: 'availability', type: 'badge', group: 'availability' },
      { key: 'isActive', type: 'bool' },
    ],
    filters: [
      { key: 'type', label: 'type', enum: VEHICLE_TYPES },
      { key: 'availability', label: 'availability', enum: { group: 'availability', values: ['DISPONIBLE', 'RESERVE', 'MAINTENANCE'] } },
      activeFilter,
    ],
    fields: [
      { key: 'name', type: 'text', required: true },
      { key: 'type', type: 'select', enum: VEHICLE_TYPES, required: true, default: '4X4' },
      { key: 'passengerCapacity', type: 'number', required: true, default: 4 },
      { key: 'luggageCapacity', type: 'number', default: 4 },
      { key: 'dailyRateEur', type: 'number', step: '0.01', required: true },
      { key: 'dailyRateMga', type: 'number', required: true },
      { key: 'includedKmPerDay', type: 'number', default: 200 },
      { key: 'spareWheels', type: 'number', default: 1 },
      { key: 'extraKmRateEur', type: 'number', step: '0.01', default: 0 },
      { key: 'extraKmRateMga', type: 'number', default: 0 },
      { key: 'airConditioning', type: 'bool', default: true },
      { key: 'roofRack', type: 'bool', default: false },
      { key: 'wifi', type: 'bool', default: false },
      { key: 'fuelIncluded', type: 'bool', default: false },
      { key: 'driverId', type: 'select', nullable: true, relation: { endpoint: '/admin/drivers?limit=200', label: (d) => d.fullName } },
      { key: 'status', type: 'select', enum: STATUS, default: 'DISPONIBLE' },
      { key: 'allowedZones', type: 'tags', wide: true },
      { key: 'descriptionFr', type: 'textarea', wide: true },
      { key: 'descriptionEn', type: 'textarea', wide: true },
      active,
    ],
  },
  drivers: {
    endpoint: '/admin/drivers',
    title: (d) => d.fullName,
    photos: 'single',
    columns: [
      { key: 'photoUrl', label: 'photo', type: 'photo' },
      { key: 'fullName' },
      { key: 'phone' },
      { key: 'languages', value: (d) => d.languages.join(', ') },
      { key: 'yearsExperience' },
      { key: 'isAvailable', type: 'bool' },
      { key: 'isActive', type: 'bool' },
    ],
    filters: [
      { key: 'language', label: 'languages', enum: LANGUAGES },
      { key: 'isAvailable', label: 'isAvailable', bool: true },
      activeFilter,
    ],
    fields: [
      { key: 'fullName', type: 'text', required: true },
      { key: 'phone', type: 'text', required: true },
      { key: 'yearsExperience', type: 'number', default: 0 },
      { key: 'languages', type: 'multi', enum: LANGUAGES, default: ['MG'], wide: true },
      { key: 'isAvailable', type: 'bool', default: true },
      active,
    ],
  },
  accommodations: {
    endpoint: '/admin/accommodations',
    title: (h) => h.name,
    photos: 'multi',
    columns: [
      { key: 'photos', label: 'photo', type: 'photo' },
      { key: 'name' },
      { key: 'type', type: 'enum', group: 'accommodationType' },
      { key: 'city', label: 'cityId', value: (h) => `${h.city.name} (${h.city.region})` },
      { key: 'rooms' },
      { key: 'pricePerNightEur', label: 'price', type: 'eur' },
      { key: 'status', type: 'badge', group: 'resourceStatus' },
      { key: 'isActive', type: 'bool' },
    ],
    filters: [
      { key: 'type', label: 'type', enum: STAY_TYPES },
      { key: 'cityId', label: 'cityId', relation: cities },
      { key: 'status', label: 'status', enum: STATUS },
      activeFilter,
    ],
    fields: [
      { key: 'name', type: 'text', required: true },
      { key: 'type', type: 'select', enum: STAY_TYPES, required: true, default: 'HOTEL' },
      { key: 'cityId', type: 'select', relation: cities, required: true },
      { key: 'circuitId', type: 'select', nullable: true, relation: { endpoint: '/admin/circuits?limit=200', label: (c) => c.nameFr } },
      { key: 'capacity', type: 'number', required: true },
      { key: 'rooms', type: 'number', required: true },
      { key: 'pricePerNightEur', type: 'number', step: '0.01', required: true },
      { key: 'pricePerNightMga', type: 'number', required: true },
      { key: 'amenities', type: 'multi', enum: AMENITIES, default: [], wide: true },
      { key: 'descriptionFr', type: 'textarea', wide: true },
      { key: 'descriptionEn', type: 'textarea', wide: true },
      { key: 'status', type: 'select', enum: STATUS, default: 'DISPONIBLE' },
      active,
    ],
  },
  circuits: {
    endpoint: '/admin/circuits',
    title: (c) => c.nameFr,
    photos: 'multi',
    extra: 'circuit-stages',
    columns: [
      { key: 'photos', label: 'photo', type: 'photo' },
      { key: 'nameFr', label: 'name' },
      { key: 'durationDays' },
      { key: 'roadType', type: 'enum', group: 'roadType' },
      { key: 'stageCount' },
      { key: 'totals', value: (c, f) => `${f.km(c.distanceKm)} · ${f.hours(c.durationHours)}` },
      { key: 'fromEur', label: 'price', type: 'eur' },
      { key: 'isActive', type: 'bool' },
    ],
    filters: [{ key: 'roadType', label: 'roadType', enum: ROAD_TYPES }, activeFilter],
    fields: [
      { key: 'nameFr', type: 'text', required: true },
      { key: 'nameEn', type: 'text', required: true },
      { key: 'durationDays', type: 'number', required: true, default: 3 },
      { key: 'roadType', type: 'select', enum: ROAD_TYPES, default: 'BITUMEE' },
      { key: 'recommends4x4', type: 'bool', default: false },
      { key: 'descriptionFr', type: 'textarea', wide: true },
      { key: 'descriptionEn', type: 'textarea', wide: true },
      active,
    ],
  },
  options: {
    endpoint: '/admin/options',
    title: (o) => o.nameFr,
    columns: [
      { key: 'nameFr' },
      { key: 'nameEn' },
      { key: 'category', type: 'enum', group: 'optionCategory' },
      { key: 'pricingUnit', type: 'enum', group: 'pricingUnit' },
      { key: 'priceEur', type: 'eur' },
      { key: 'priceMga', value: (o, f) => f.mga(o.priceMga) },
      { key: 'isActive', type: 'bool' },
    ],
    filters: [{ key: 'category', label: 'category', enum: CATEGORIES }, activeFilter],
    fields: [
      { key: 'nameFr', type: 'text', required: true },
      { key: 'nameEn', type: 'text', required: true },
      { key: 'category', type: 'select', enum: CATEGORIES, required: true, default: 'AUTRE' },
      { key: 'pricingUnit', type: 'select', enum: UNITS, required: true, default: 'PAR_SEJOUR' },
      { key: 'priceEur', type: 'number', step: '0.01', required: true },
      { key: 'priceMga', type: 'number', required: true },
      active,
    ],
  },
  cities: {
    endpoint: '/admin/cities',
    title: (c) => c.name,
    columns: [{ key: 'name' }, { key: 'region' }, { key: 'lat' }, { key: 'lng' }, { key: 'isActive', type: 'bool' }],
    filters: [activeFilter],
    fields: [
      { key: 'name', type: 'text', required: true },
      { key: 'region', type: 'text', required: true },
      { key: 'lat', type: 'number', step: 'any', required: true },
      { key: 'lng', type: 'number', step: 'any', required: true },
      active,
    ],
  },
  'road-segments': {
    endpoint: '/admin/road-segments',
    title: (s) => `${s.fromCity.name} → ${s.toCity.name}`,
    columns: [
      { key: 'route', value: (s) => `${s.fromCity.name} → ${s.toCity.name}` },
      { key: 'roadName' },
      { key: 'distanceKm', value: (s, f) => f.km(s.distanceKm) },
      { key: 'durationHours', value: (s, f) => f.hours(s.durationHours) },
      { key: 'roadCondition', type: 'enum', group: 'roadCondition' },
      { key: 'hasGeometry', label: 'geometry', type: 'bool' },
      { key: 'isActive', type: 'bool' },
    ],
    filters: [{ key: 'roadCondition', label: 'roadCondition', enum: ROAD_CONDITIONS }, activeFilter],
    fields: [
      { key: 'fromCityId', type: 'select', relation: cities, required: true },
      { key: 'toCityId', type: 'select', relation: cities, required: true },
      { key: 'distanceKm', type: 'number', step: '0.1', required: true },
      { key: 'durationHours', type: 'number', step: '0.1', required: true },
      { key: 'roadCondition', type: 'select', enum: ROAD_CONDITIONS, default: 'BON' },
      { key: 'roadName', type: 'text' },
      active,
    ],
  },
  admins: {
    endpoint: '/admin/admins',
    title: (a) => a.fullName,
    columns: [
      { key: 'fullName' },
      { key: 'email' },
      { key: 'role', type: 'enum', group: 'role' },
      { key: 'isActive', type: 'bool' },
    ],
    filters: [{ key: 'role', label: 'role', enum: ROLES }, activeFilter],
    fields: [
      { key: 'fullName', type: 'text', required: true },
      { key: 'email', type: 'email', required: true },
      { key: 'password', type: 'password', required: true },
      { key: 'role', type: 'select', enum: ROLES, default: 'ADMIN' },
      active,
    ],
  },
};
