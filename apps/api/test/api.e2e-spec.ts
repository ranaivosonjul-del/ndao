/**
 * Tests end-to-end sur une base dédiée (ndao_voyage_test) et le Redis du docker compose.
 * La base est recréée à chaque exécution.
 */
process.env.NODE_ENV = 'test';
process.env.DB_NAME = 'ndao_voyage_test';
// Ces tests vident la base : jamais de connexion par adresse complète (Neon, hébergeur), toujours la base locale.
process.env.DATABASE_URL = '';
process.env.DATABASE_URL_UNPOOLED = '';
process.env.UPLOAD_DIR = 'uploads/test';
process.env.OSRM_URL = '';
process.env.THROTTLE_DISABLED = '1';

import { NestExpressApplication } from '@nestjs/platform-express';
import { Test } from '@nestjs/testing';
import * as bcrypt from 'bcryptjs';
import { existsSync, rmSync } from 'node:fs';
import { join } from 'node:path';
import request from 'supertest';
import { DataSource } from 'typeorm';
import { AppModule } from '../src/app.module';
import { setupApp } from '../src/app.setup';
import { CacheService } from '../src/common/cache';
import { AdminRole } from '../src/common/enums';
import { env } from '../src/config/env';
import { Admin } from '../src/database/entities';

const PNG = Buffer.from(
  'iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNk+M9QDwADhgGAWjR9awAAAABJRU5ErkJggg==',
  'base64',
);

describe('API Ndao Voyage', () => {
  let app: NestExpressApplication;
  let token = '';

  const http = () => request(app.getHttpServer());
  const api = (method: 'get' | 'post' | 'patch' | 'put' | 'delete', url: string) =>
    http()[method](`/api${url}`).set('Authorization', `Bearer ${token}`);
  const created = async (url: string, body: object) => (await api('post', url).send(body).expect(201)).body;

  const ids: Record<string, number> = {};

  beforeAll(async () => {
    const module = await Test.createTestingModule({ imports: [AppModule] }).compile();
    app = setupApp(module.createNestApplication<NestExpressApplication>());
    await app.init();
    const db = app.get(DataSource);
    // Garde-fou : ces tests vident la base.
    if (!String(db.options.database).endsWith('_test')) throw new Error('Base de test attendue');
    await db.dropDatabase();
    await db.runMigrations();
    await db.getRepository(Admin).save({
      email: 'root@test.local',
      fullName: 'Root',
      passwordHash: await bcrypt.hash('mot-de-passe-test', 12),
      role: AdminRole.SUPER_ADMIN,
    });
    await app.get(CacheService).invalidate();
  });

  afterAll(async () => {
    rmSync(env.uploadDir, { recursive: true, force: true });
    await app.get(CacheService).invalidate();
    await app.close();
  });

  it('authentifie et protège le back-office', async () => {
    await http().get('/api/admin/vehicles').expect(401);
    await http().post('/api/auth/login').send({ email: 'root@test.local', password: 'faux' }).expect(401);
    const res = await http()
      .post('/api/auth/login')
      .send({ email: 'root@test.local', password: 'mot-de-passe-test' })
      .expect(200);
    token = res.body.token;
    expect(res.body.admin.passwordHash).toBeUndefined();
    await api('get', '/auth/me').expect(200);
  });

  it('gère les administrateurs et révoque un compte désactivé', async () => {
    const admin = await created('/admin/admins', {
      email: 'agent@test.local',
      fullName: 'Agent',
      password: 'un-mot-de-passe-long',
    });
    expect(admin.passwordHash).toBeUndefined();
    const login = await http()
      .post('/api/auth/login')
      .send({ email: 'agent@test.local', password: 'un-mot-de-passe-long' })
      .expect(200);
    const asAgent = () => http().get('/api/admin/cities').set('Authorization', `Bearer ${login.body.token}`);
    await asAgent().expect(200);
    await http().get('/api/admin/admins').set('Authorization', `Bearer ${login.body.token}`).expect(403);
    await api('patch', `/admin/admins/${admin.id}`).send({ isActive: false }).expect(200);
    await asAgent().expect(401);
    await api('delete', `/admin/admins/${admin.id}`).expect(204);
    const me = (await api('get', '/auth/me')).body;
    await api('delete', `/admin/admins/${me.id}`).expect(400);
  });

  it('gère villes et liaisons', async () => {
    ids.tana = (await created('/admin/cities', { name: 'Tana', region: 'A', lat: -18.9, lng: 47.5 })).id;
    ids.sirabe = (await created('/admin/cities', { name: 'Antsirabe', region: 'V', lat: -19.9, lng: 47 })).id;
    ids.segment = (
      await created('/admin/road-segments', {
        fromCityId: ids.tana,
        toCityId: ids.sirabe,
        distanceKm: 170,
        durationHours: 4,
      })
    ).id;
    await api('post', '/admin/road-segments')
      .send({ fromCityId: ids.sirabe, toCityId: ids.tana, distanceKm: 1, durationHours: 1 })
      .expect(409);
    const route = await http().get(`/api/public/route?from=${ids.sirabe}&to=${ids.tana}`).expect(200);
    expect(route.body.distanceKm).toBe(170);
    expect((await api('get', '/admin/cities?q=antsi')).body.total).toBe(1);
  });

  it('gère chauffeurs et véhicules, avec photos', async () => {
    ids.driver = (
      await created('/admin/drivers', { fullName: 'Hery Rakoto', phone: '+261 34 00 000 00', languages: ['FR', 'MG'] })
    ).id;
    expect((await api('get', '/admin/drivers?language=MG')).body.total).toBe(1);
    const vehicle = await created('/admin/vehicles', {
      name: 'Prado Test',
      type: '4X4',
      passengerCapacity: 4,
      dailyRateEur: 80,
      dailyRateMga: 400000,
      driverId: ids.driver,
    });
    ids.vehicle = vehicle.id;

    await api('post', `/admin/vehicles/${ids.vehicle}/photos`)
      .attach('files', Buffer.from('<svg onload=alert(1)>'), 'faux.png')
      .expect(400);
    const withPhoto = await api('post', `/admin/vehicles/${ids.vehicle}/photos`)
      .attach('files', PNG, 'photo.png')
      .expect(201);
    const url: string = withPhoto.body.photos[0];
    const file = join(env.uploadDir, url.split('/').pop()!);
    await http().get(url).expect(200);
    await api('delete', `/admin/vehicles/${ids.vehicle}/photos`).send({ url }).expect(200);
    expect(existsSync(file)).toBe(false);

    const pub = await http().get('/api/public/vehicles').expect(200);
    expect(pub.body[0].driver.firstName).toBe('Hery');
    expect(JSON.stringify(pub.body)).not.toContain('34 00 000');
  });

  it('invalide le cache public à chaque modification', async () => {
    await http().get('/api/public/vehicles/prado-test').expect(200);
    await api('patch', `/admin/vehicles/${ids.vehicle}`).send({ dailyRateEur: 90 }).expect(200);
    const after = await http().get('/api/public/vehicles/prado-test').expect(200);
    expect(after.body.dailyRateEur).toBe(90);
    await api('patch', `/admin/vehicles/${ids.vehicle}`).send({ dailyRateEur: null }).expect(400);
  });

  it('gère hébergements, circuits, étapes ordonnées et options', async () => {
    ids.hotel = (
      await created('/admin/accommodations', {
        name: 'Hôtel Test',
        type: 'HOTEL',
        cityId: ids.sirabe,
        capacity: 4,
        rooms: 2,
        pricePerNightEur: 40,
        pricePerNightMga: 200000,
      })
    ).id;
    ids.circuit = (
      await created('/admin/circuits', { nameFr: 'Boucle Test', nameEn: 'Test Loop', durationDays: 3 })
    ).id;
    await api('post', `/admin/circuits/${ids.circuit}/stages`)
      .send({
        fromCityId: ids.tana,
        toCityId: ids.sirabe,
        distanceKm: 170,
        durationHours: 4,
        nights: 2,
        accommodationId: ids.hotel,
      })
      .expect(201);
    const two = await api('post', `/admin/circuits/${ids.circuit}/stages`)
      .send({ fromCityId: ids.sirabe, toCityId: ids.tana, distanceKm: 170, durationHours: 4, nights: 0 })
      .expect(201);
    expect(two.body.distanceKm).toBe(340);
    expect(two.body.durationHours).toBe(8);
    const [first, second] = two.body.stages.map((s: { id: number }) => s.id);
    const reordered = await api('put', `/admin/circuits/${ids.circuit}/stages/order`)
      .send({ ids: [second, first] })
      .expect(200);
    expect(reordered.body.stages[0].id).toBe(second);
    await api('put', `/admin/circuits/${ids.circuit}/stages/order`).send({ ids: [first] }).expect(400);
    await api('patch', `/admin/circuits/${ids.circuit}/stages/${first}`).send({ distanceKm: 175 }).expect(200);
    const left = await api('delete', `/admin/circuits/${ids.circuit}/stages/${second}`).expect(200);
    expect(left.body.stages.map((s: { position: number }) => s.position)).toEqual([1]);

    ids.option = (
      await created('/admin/options', {
        nameFr: 'Siège bébé',
        nameEn: 'Baby seat',
        category: 'SIEGE_BEBE',
        pricingUnit: 'PAR_SEJOUR',
        priceEur: 10,
        priceMga: 50000,
      })
    ).id;
    await api('delete', `/admin/cities/${ids.sirabe}`).expect(409);
  });

  const trip = () => ({
    circuitId: ids.circuit,
    vehicleId: ids.vehicle,
    startDate: '2027-05-10',
    travelers: 2,
    options: [{ id: ids.option }],
  });
  const booking = () => ({ ...trip(), customerName: 'Claire Test', customerPhone: '+33 6 00 00 00 00' });

  it('enregistre une demande du site et génère le lien WhatsApp', async () => {
    const quote = await http().post('/api/public/quote').send(trip()).expect(200);
    // 3 jours × 90 + 2 nuits × 40 + 10
    expect(quote.body.totalEur).toBe(360);
    expect(quote.body.endDate).toBe('2027-05-12');

    await http().post('/api/reservations').send({ ...booking(), customerPhone: '0340000000' }).expect(400);
    await http().post('/api/reservations').send({ ...booking(), totalEur: 1 }).expect(400);
    const res = await http().post('/api/reservations').send(booking()).expect(201);
    expect(res.body.status).toBe('EN_ATTENTE_WHATSAPP');
    expect(res.body.whatsappUrl).toContain(`https://wa.me/${env.whatsappNumber}?text=`);
    const text = decodeURIComponent(res.body.whatsappUrl.split('text=')[1]);
    for (const part of ['Boucle Test', '10/05/2027', 'Prado Test', 'Hôtel Test', 'Siège bébé', '360 €']) {
      expect(text).toContain(part);
    }
    const list = await api('get', '/admin/reservations?status=EN_ATTENTE_WHATSAPP&q=claire').expect(200);
    ids.reservation = list.body.items[0].id;

    // Suivi sans compte : référence + numéro, sans données personnelles en retour.
    const reference = res.body.reference;
    const track = (body: object) => http().post('/api/reservations/track').send(body);
    const found = await track({ reference: reference.toLowerCase(), phone: '0033600000000' }).expect(200);
    expect(found.body).toMatchObject({ reference, status: 'EN_ATTENTE_WHATSAPP', totalEur: 360 });
    for (const secret of ['customerName', 'customerPhone', 'adminNotes', 'message', 'id']) {
      expect(found.body).not.toHaveProperty(secret);
    }
    await track({ reference, phone: '+33 6 11 11 11 11' }).expect(404);
    await track({ reference: 'NV-000000-XXXX', phone: '+33 6 00 00 00 00' }).expect(404);
    await track({ reference }).expect(400);
  });

  it('bloque les dates à la confirmation et les libère à l’annulation', async () => {
    const other = (
      await http().post('/api/reservations').send({ ...booking(), customerPhone: '+33 6 22 22 22 22' }).expect(201)
    ).body.reference;
    const otherId = (await api('get', `/admin/reservations?q=${other}`)).body.items[0].id;

    await api('post', `/admin/reservations/${ids.reservation}/confirm`).expect(200);
    const { url } = (await api('get', `/admin/reservations/${ids.reservation}/whatsapp`).expect(200)).body;
    expect(decodeURIComponent(url)).toContain('est confirmée');
    const blocks = await api('get', `/admin/vehicles/${ids.vehicle}/blocks`).expect(200);
    expect(blocks.body).toHaveLength(1);
    await api('post', `/admin/reservations/${otherId}/confirm`).expect(409);
    expect((await api('get', `/admin/reservations/${otherId}`)).body.status).toBe('EN_ATTENTE_WHATSAPP');
    // Signal de chevauchement : la demande en attente voit la réservation confirmée, qui voit la demande.
    const alerts = (await api('get', '/admin/reservations/alerts').expect(200)).body;
    expect(alerts[otherId].overlaps).toHaveLength(1);
    expect(alerts[otherId].taken).toHaveLength(1);
    expect(alerts[ids.reservation].overlaps).toContain(other);
    expect(alerts[ids.reservation].taken).toHaveLength(0);
    const quote = await http().post('/api/public/quote').send(trip()).expect(200);
    expect(quote.body.warnings).toContain('VEHICLE_UNAVAILABLE');
    const own = await api('post', `/admin/reservations/quote?exclude=${ids.reservation}`).send(trip()).expect(200);
    expect(own.body.warnings).not.toContain('VEHICLE_UNAVAILABLE');
    await api('delete', `/admin/vehicles/${ids.vehicle}`).expect(409);
    await api('delete', `/admin/accommodations/${ids.hotel}`).expect(409);

    await api('patch', `/admin/vehicles/${ids.vehicle}`).send({ status: 'MAINTENANCE' }).expect(200);
    await api('patch', `/admin/reservations/${ids.reservation}`)
      .send({ adminNotes: 'Acompte MVola', status: 'CONFIRMEE' })
      .expect(200);
    await api('patch', `/admin/vehicles/${ids.vehicle}`).send({ status: 'DISPONIBLE' }).expect(200);
    await api('post', `/admin/drivers/${ids.driver}/photos`).expect(400);

    // Un changement de dates déplace le blocage.
    await api('patch', `/admin/reservations/${ids.reservation}`).send({ startDate: '2027-06-01' }).expect(200);
    await api('post', `/admin/reservations/${otherId}/confirm`).expect(200);
    await api('patch', `/admin/reservations/${ids.reservation}`).send({ startDate: '2027-05-10' }).expect(409);

    await api('patch', `/admin/reservations/${otherId}`).send({ status: 'ANNULEE' }).expect(200);
    await api('patch', `/admin/reservations/${ids.reservation}`).send({ startDate: '2027-05-10' }).expect(200);
  });

  it('refuse une demande avec un message WhatsApp et ignore un envoi en double', async () => {
    const phone = '+33 6 33 33 33 33';
    const first = (await http().post('/api/reservations').send({ ...booking(), customerPhone: phone }).expect(201)).body;
    // Même demande renvoyée (double clic) : la même référence revient, rien n'est créé en plus.
    const again = (await http().post('/api/reservations').send({ ...booking(), customerPhone: '+33633333333' }).expect(201)).body;
    expect(again.reference).toBe(first.reference);
    const list = await api('get', `/admin/reservations?q=${first.reference}`).expect(200);
    expect(list.body.items).toHaveLength(1);
    const id = list.body.items[0].id;

    // Doublon créé à la main côté admin : signalé des deux côtés.
    const twin = await api('post', '/admin/reservations').send({ ...booking(), customerPhone: phone }).expect(201);
    const alerts = (await api('get', '/admin/reservations/alerts').expect(200)).body;
    expect(alerts[id].duplicates).toContain(twin.body.reference);
    expect(alerts[twin.body.id].duplicates).toContain(first.reference);
    await api('delete', `/admin/reservations/${twin.body.id}`).expect(204);

    const refused = await api('post', `/admin/reservations/${id}/refuse`).send({ reason: 'UNAVAILABLE' }).expect(200);
    expect(refused.body.reservation.status).toBe('ANNULEE');
    expect(refused.body.reservation.adminNotes).toContain('Refusée');
    expect(refused.body.url).toContain('https://wa.me/33633333333?text=');
    expect(decodeURIComponent(refused.body.url)).toContain('pas donner suite');
    const tracked = await http().post('/api/reservations/track').send({ reference: first.reference, phone }).expect(200);
    expect(tracked.body.status).toBe('ANNULEE');
    // Une demande refusée n'est plus considérée comme doublon : un nouvel envoi crée une nouvelle demande.
    const retry = (await http().post('/api/reservations').send({ ...booking(), customerPhone: phone }).expect(201)).body;
    expect(retry.reference).not.toBe(first.reference);
    const retryId = (await api('get', `/admin/reservations?q=${retry.reference}`)).body.items[0].id;
    await api('delete', `/admin/reservations/${retryId}`).expect(204);
    await api('post', '/admin/reservations/999999/refuse').expect(404);
    await api('delete', `/admin/reservations/${id}`).expect(204);
  });

  it('permet la saisie manuelle, le prix négocié et la suppression', async () => {
    const manual = await created('/admin/reservations', {
      vehicleId: ids.vehicle,
      departureCityId: ids.tana,
      destinationCityId: ids.sirabe,
      startDate: '2027-07-01',
      endDate: '2027-07-02',
      travelers: 2,
      customerName: 'Paul',
      customerPhone: '+261340000000',
    });
    expect(manual.totalEur).toBe(180);
    const patched = await api('patch', `/admin/reservations/${manual.id}`)
      .send({ totalEur: 150, totalMga: 750000, status: 'DEVIS_ENVOYE' })
      .expect(200);
    expect(patched.body).toMatchObject({ totalEur: 150, priceOverridden: true });
    const link = await api('get', `/admin/reservations/${manual.id}/whatsapp`).expect(200);
    expect(link.body.url).toContain('https://wa.me/261340000000');
    await api('delete', `/admin/reservations/${manual.id}`).expect(204);

    await api('delete', `/admin/reservations/${ids.reservation}`).expect(204);
    expect((await api('get', `/admin/vehicles/${ids.vehicle}/blocks`)).body).toHaveLength(0);
  });

  it('gère les indisponibilités manuelles et le tableau de bord', async () => {
    const block = await created(`/admin/vehicles/${ids.vehicle}/blocks`, {
      startDate: '2027-08-01',
      endDate: '2027-08-05',
      note: 'Révision',
    });
    await api('post', `/admin/vehicles/${ids.vehicle}/blocks`)
      .send({ startDate: '2027-08-05', endDate: '2027-08-06' })
      .expect(409);
    await api('patch', `/admin/vehicles/${ids.vehicle}/blocks/${block.id}`)
      .send({ startDate: '2027-08-02', endDate: '2027-08-06' })
      .expect(200);
    await api('delete', `/admin/vehicles/${ids.vehicle}/blocks/${block.id}`).expect(204);

    const stats = (await api('get', '/admin/dashboard').expect(200)).body;
    expect(stats).toMatchObject({ availableVehicles: 1, partnerHotels: 1 });
    expect(stats.byStatus).toEqual({ ANNULEE: 1 });
  });

  it('supprime le catalogue', async () => {
    for (const url of [
      `/admin/circuits/${ids.circuit}`,
      `/admin/vehicles/${ids.vehicle}`,
      `/admin/drivers/${ids.driver}`,
      `/admin/accommodations/${ids.hotel}`,
      `/admin/options/${ids.option}`,
      `/admin/road-segments/${ids.segment}`,
      `/admin/cities/${ids.sirabe}`,
      `/admin/cities/${ids.tana}`,
    ]) {
      await api('delete', url).expect(204);
    }
    expect((await http().get('/api/public/circuits')).body).toEqual([]);
  });
});
