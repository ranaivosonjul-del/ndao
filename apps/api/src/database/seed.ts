/**
 * Crée le premier super administrateur et, si la base est vide, un jeu de données de
 * démonstration (distances indicatives ; hébergements, chauffeurs et tarifs fictifs).
 */
import 'reflect-metadata';
import * as bcrypt from 'bcryptjs';
import { RouteService } from '../booking/route.service';
import {
  AccommodationType,
  AdminRole,
  OptionCategory,
  PricingUnit,
  RoadCondition,
  RoadType,
  VehicleType,
} from '../common/enums';
import { slugify } from '../common/list';
import dataSource from './data-source';
import {
  Accommodation,
  Admin,
  Circuit,
  CircuitStage,
  City,
  Driver,
  RoadSegment,
  ServiceOption,
  Vehicle,
} from './entities';

/** Taux indicatif utilisé uniquement pour générer les tarifs de démonstration. */
const mga = (eur: number) => Math.round((eur * 5000) / 500) * 500;

const CITIES: [string, string, number, number][] = [
  ['Antananarivo', 'Analamanga', -18.8792, 47.5079],
  ['Andasibe', 'Alaotra-Mangoro', -18.9236, 48.4174],
  ['Toamasina', 'Atsinanana', -18.1496, 49.4023],
  ['Mahajanga', 'Boeny', -15.7167, 46.3167],
  ['Antsirabe', 'Vakinankaratra', -19.8659, 47.0333],
  ['Ambositra', "Amoron'i Mania", -20.5303, 47.2436],
  ['Ranomafana', 'Vatovavy', -21.2586, 47.4578],
  ['Fianarantsoa', 'Haute Matsiatra', -21.4536, 47.0857],
  ['Ambalavao', 'Haute Matsiatra', -21.833, 46.9333],
  ['Ihosy', 'Ihorombe', -22.4035, 46.1256],
  ['Ranohira (Isalo)', 'Ihorombe', -22.5531, 45.4146],
  ['Toliara', 'Atsimo-Andrefana', -23.3516, 43.6855],
  ['Ifaty', 'Atsimo-Andrefana', -23.1494, 43.6167],
  ['Miandrivazo', 'Menabe', -19.5236, 45.4567],
  ['Morondava', 'Menabe', -20.2847, 44.3176],
  ['Bekopaka (Tsingy)', 'Melaky', -19.1417, 44.8167],
];

const { GOOD, FAIR, POOR, TRACK } = RoadCondition;
const SEGMENTS: [string, string, number, number, RoadCondition, string][] = [
  ['Antananarivo', 'Andasibe', 145, 3.5, FAIR, 'RN2'],
  ['Andasibe', 'Toamasina', 215, 5.5, FAIR, 'RN2'],
  ['Antananarivo', 'Mahajanga', 560, 11, FAIR, 'RN4'],
  ['Antananarivo', 'Antsirabe', 170, 4, GOOD, 'RN7'],
  ['Antsirabe', 'Ambositra', 92, 2, GOOD, 'RN7'],
  ['Ambositra', 'Fianarantsoa', 160, 4, FAIR, 'RN7'],
  ['Ambositra', 'Ranomafana', 138, 4, FAIR, 'RN7 / RN25'],
  ['Ranomafana', 'Fianarantsoa', 65, 2, FAIR, 'RN25'],
  ['Fianarantsoa', 'Ambalavao', 56, 1.5, GOOD, 'RN7'],
  ['Ambalavao', 'Ihosy', 150, 3.5, FAIR, 'RN7'],
  ['Ihosy', 'Ranohira (Isalo)', 90, 2, FAIR, 'RN7'],
  ['Ranohira (Isalo)', 'Toliara', 240, 4.5, FAIR, 'RN7'],
  ['Toliara', 'Ifaty', 27, 1, FAIR, 'RN9'],
  ['Antsirabe', 'Miandrivazo', 240, 5, FAIR, 'RN34'],
  ['Miandrivazo', 'Morondava', 285, 6, POOR, 'RN34 / RN35'],
  ['Morondava', 'Bekopaka (Tsingy)', 200, 9, TRACK, 'RN8'],
];

async function main() {
  await dataSource.initialize();
  const admins = dataSource.getRepository(Admin);
  if (!(await admins.count())) {
    const email = process.env.ADMIN_EMAIL?.toLowerCase();
    const password = process.env.ADMIN_PASSWORD;
    if (!email || !password || password.length < 10) {
      throw new Error('Définissez ADMIN_EMAIL et ADMIN_PASSWORD (10 caractères minimum) dans .env');
    }
    await admins.save({
      email,
      fullName: 'Super administrateur',
      passwordHash: await bcrypt.hash(password, 12),
      role: AdminRole.SUPER_ADMIN,
    });
    console.log(`Super administrateur créé : ${email}`);
  }

  const cities = dataSource.getRepository(City);
  if (await cities.count()) {
    console.log('Données déjà présentes : démonstration non réinsérée.');
    return;
  }

  const byName = new Map<string, City>();
  for (const [name, region, lat, lng] of CITIES) {
    byName.set(name, await cities.save({ name, region, lat, lng }));
  }
  const city = (name: string) => byName.get(name)!;

  const routes = new RouteService(dataSource.getRepository(RoadSegment));
  console.log('Liaisons routières (récupération des tracés)…');
  for (const [from, to, distanceKm, durationHours, roadCondition, roadName] of SEGMENTS) {
    const geometry = await routes.fetchGeometry(city(from), city(to));
    await dataSource.getRepository(RoadSegment).save({
      fromCityId: city(from).id,
      toCityId: city(to).id,
      distanceKm,
      durationHours,
      roadCondition,
      roadName,
      geometry,
    });
    // Le serveur public OSRM limite à environ une requête par seconde.
    if (geometry) await new Promise((r) => setTimeout(r, 1100));
  }

  const drivers = await dataSource.getRepository(Driver).save([
    { fullName: 'Hery (démo)', phone: '+261 34 00 000 01', languages: ['MG', 'FR'], yearsExperience: 12 },
    { fullName: 'Tahina (démo)', phone: '+261 34 00 000 02', languages: ['MG', 'FR', 'EN'], yearsExperience: 7 },
    { fullName: 'Njaka (démo)', phone: '+261 34 00 000 03', languages: ['MG', 'FR'], yearsExperience: 5 },
  ]);

  const vehicle = (name: string, type: VehicleType, extra: Partial<Vehicle>) => ({
    name,
    slug: slugify(name),
    type,
    photos: [],
    airConditioning: true,
    spareWheels: 1,
    includedKmPerDay: 200,
    extraKmRateEur: 0.3,
    extraKmRateMga: mga(0.3),
    ...extra,
  });
  await dataSource.getRepository(Vehicle).save([
    vehicle('Toyota Land Cruiser Prado 4x4', VehicleType.FOUR_BY_FOUR, {
      descriptionFr: 'Le 4x4 de référence pour les pistes de l’Ouest et le grand Sud.',
      descriptionEn: 'The go-to 4x4 for western tracks and the deep south.',
      passengerCapacity: 4,
      luggageCapacity: 5,
      roofRack: true,
      spareWheels: 2,
      dailyRateEur: 85,
      dailyRateMga: mga(85),
      allowedZones: ['Tout Madagascar'],
      driverId: drivers[0].id,
    }),
    vehicle('Hyundai Starex Minibus', VehicleType.MINIBUS, {
      descriptionFr: 'Confortable pour les familles et petits groupes sur route bitumée.',
      descriptionEn: 'Comfortable for families and small groups on paved roads.',
      passengerCapacity: 8,
      luggageCapacity: 8,
      roofRack: true,
      wifi: true,
      dailyRateEur: 75,
      dailyRateMga: mga(75),
      allowedZones: ['RN2', 'RN4', 'RN7'],
      driverId: drivers[1].id,
    }),
    vehicle('Peugeot 301 Berline', VehicleType.SEDAN, {
      descriptionFr: 'Berline économique pour les trajets sur route bitumée.',
      descriptionEn: 'Economical sedan for paved-road journeys.',
      passengerCapacity: 3,
      luggageCapacity: 3,
      dailyRateEur: 45,
      dailyRateMga: mga(45),
      allowedZones: ['RN2', 'RN7'],
      driverId: drivers[2].id,
    }),
  ]);

  const circuit = (nameFr: string, nameEn: string, extra: Partial<Circuit>) => ({
    nameFr,
    nameEn,
    slug: slugify(nameFr),
    photos: [],
    ...extra,
  });
  const [south, west, east] = await dataSource.getRepository(Circuit).save([
    circuit('Route du Sud — RN7', 'Southern Route — RN7', {
      descriptionFr: 'Des Hautes Terres au canal du Mozambique : rizières, forêts, massif de l’Isalo et plages.',
      descriptionEn: 'From the highlands to the Mozambique Channel: rice terraces, forests, Isalo and beaches.',
      durationDays: 9,
      roadType: RoadType.PAVED,
    }),
    circuit("Route de l'Ouest — Tsingy & Baobabs", 'Western Route — Tsingy & Baobabs', {
      descriptionFr: 'Descente vers Morondava, allée des baobabs et pistes jusqu’aux Tsingy de Bemaraha.',
      descriptionEn: 'Down to Morondava, the Avenue of the Baobabs and tracks to the Tsingy de Bemaraha.',
      durationDays: 7,
      roadType: RoadType.MIXED,
      recommends4x4: true,
    }),
    circuit('Escapade à l’Est — Andasibe', 'Eastern Escape — Andasibe', {
      descriptionFr: 'Deux jours en forêt humide à la rencontre des lémuriens Indri.',
      descriptionEn: 'Two days in the rainforest to meet the Indri lemurs.',
      durationDays: 2,
      roadType: RoadType.PAVED,
    }),
  ]);

  const HOTELS: [string, string, AccommodationType, number, number, number, number | null][] = [
    ['Hôtel Les Jacarandas (démo)', 'Antsirabe', AccommodationType.HOTEL, 40, 36, 18, south.id],
    ['Lodge des Lianes (démo)', 'Ranomafana', AccommodationType.LODGE, 55, 24, 12, south.id],
    ['Hôtel Haute Matsiatra (démo)', 'Fianarantsoa', AccommodationType.HOTEL, 35, 30, 15, south.id],
    ['Lodge Isalo Horizon (démo)', 'Ranohira (Isalo)', AccommodationType.LODGE, 65, 32, 16, south.id],
    ['Bungalows du Lagon (démo)', 'Ifaty', AccommodationType.BUNGALOW, 45, 20, 10, south.id],
    ['Hôtel du Fleuve (démo)', 'Miandrivazo', AccommodationType.HOTEL, 30, 24, 12, west.id],
    ['Bungalows des Baobabs (démo)', 'Morondava', AccommodationType.BUNGALOW, 45, 28, 14, west.id],
    ['Lodge des Tsingy (démo)', 'Bekopaka (Tsingy)', AccommodationType.LODGE, 60, 20, 10, west.id],
    ['Lodge de l’Indri (démo)', 'Andasibe', AccommodationType.LODGE, 50, 22, 11, east.id],
  ];
  const hotelByCity = new Map<string, Accommodation>();
  for (const [name, town, type, price, capacity, rooms, circuitId] of HOTELS) {
    const saved = await dataSource.getRepository(Accommodation).save({
      name,
      slug: slugify(name),
      type,
      cityId: city(town).id,
      circuitId,
      capacity,
      rooms,
      pricePerNightEur: price,
      pricePerNightMga: mga(price),
      photos: [],
      amenities: ['breakfast', 'hot_water', 'parking', 'mosquito_net'],
      descriptionFr: `Fiche de démonstration à ${town}. Remplacez-la par vos partenaires depuis l’administration.`,
      descriptionEn: `Demo listing in ${town}. Replace it with your partners from the back-office.`,
    });
    hotelByCity.set(town, saved);
  }

  /** Étapes reprises des liaisons : [départ, arrivée, nuits à l'arrivée]. */
  const stages = async (circuitId: number, list: [string, string, number][]) => {
    for (const [index, [from, to, nights]] of list.entries()) {
      const s = SEGMENTS.find(([a, b]) => (a === from && b === to) || (a === to && b === from))!;
      await dataSource.getRepository(CircuitStage).save({
        circuitId,
        position: index + 1,
        fromCityId: city(from).id,
        toCityId: city(to).id,
        distanceKm: s[2],
        durationHours: s[3],
        roadCondition: s[4],
        nights,
        accommodationId: hotelByCity.get(to)?.id ?? null,
      });
    }
  };
  await stages(south.id, [
    ['Antananarivo', 'Antsirabe', 1],
    ['Antsirabe', 'Ambositra', 0],
    ['Ambositra', 'Ranomafana', 2],
    ['Ranomafana', 'Fianarantsoa', 1],
    ['Fianarantsoa', 'Ambalavao', 0],
    ['Ambalavao', 'Ihosy', 0],
    ['Ihosy', 'Ranohira (Isalo)', 2],
    ['Ranohira (Isalo)', 'Toliara', 0],
    ['Toliara', 'Ifaty', 2],
  ]);
  await stages(west.id, [
    ['Antananarivo', 'Antsirabe', 1],
    ['Antsirabe', 'Miandrivazo', 1],
    ['Miandrivazo', 'Morondava', 2],
    ['Morondava', 'Bekopaka (Tsingy)', 2],
  ]);
  await stages(east.id, [['Antananarivo', 'Andasibe', 1]]);

  const option = (
    nameFr: string,
    nameEn: string,
    category: OptionCategory,
    pricingUnit: PricingUnit,
    priceEur: number,
  ) => ({ nameFr, nameEn, category, pricingUnit, priceEur, priceMga: mga(priceEur) });
  await dataSource.getRepository(ServiceOption).save([
    option('Guide local francophone', 'Local guide', OptionCategory.GUIDE, PricingUnit.PER_DAY, 25),
    option('Transfert aéroport', 'Airport transfer', OptionCategory.TRANSFER, PricingUnit.PER_TRIP, 20),
    option('Forfait carburant', 'Fuel package', OptionCategory.FUEL, PricingUnit.PER_DAY, 30),
    option('Siège bébé', 'Baby seat', OptionCategory.BABY_SEAT, PricingUnit.PER_TRIP, 10),
    option('Glacière de bord', 'On-board cooler', OptionCategory.VEHICLE, PricingUnit.PER_TRIP, 8),
    option('Petit-déjeuner', 'Breakfast', OptionCategory.LODGING, PricingUnit.PER_PERSON_PER_DAY, 6),
  ]);
  console.log('Données de démonstration insérées.');
}

main()
  .catch((error) => {
    console.error(error);
    process.exitCode = 1;
  })
  .finally(() => dataSource.destroy());
