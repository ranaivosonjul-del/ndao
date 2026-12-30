# Ndao Voyage

Plateforme touristique pour Madagascar : circuits, hébergements, véhicules avec chauffeur,
distances entre villes, et réservation via WhatsApp (sans paiement en ligne).

| Partie | Technologies |
| --- | --- |
| `apps/api` | NestJS 11, TypeORM 0.3, PostgreSQL 16, Redis 7, JWT |
| `apps/web` | Vue 3, vue-router, vue-i18n (FR/EN), Leaflet + OpenStreetMap |

## Démarrer

Prérequis : Node 20 ou plus, Docker Desktop.

```bash
npm install
cp .env.example .env      # puis remplacer les valeurs « change-me »
npm run setup             # conteneurs PostgreSQL + Redis, migrations, données de démonstration
npm run dev               # API sur :3000, site sur :5173
```

- Depuis un téléphone du même Wi-Fi : `npm run dev:phone`, puis ouvrir l’adresse « Network » affichée par Vite
- Site touriste : <http://localhost:5173>
- Back-office : <http://localhost:5173/admin> (identifiants `ADMIN_EMAIL` / `ADMIN_PASSWORD` du `.env`)

PostgreSQL écoute sur le port **5434** et Redis sur le **6381**, pour ne pas gêner d'autres projets.

## Commandes

| Commande | Effet |
| --- | --- |
| `npm test` | Tests unitaires (prix, dates, disponibilités, itinéraires) |
| `npm run test:e2e` | Tests end-to-end sur la base `ndao_voyage_test` |
| `npm run build` | Compile l'API (`apps/api/dist`) et le site (`apps/web/dist`) |
| `npm run db:down` | Arrête les conteneurs (les données sont conservées) |

Après une modification des entités :
`npm run migration:generate -w apps/api -- src/database/migrations/NomDuChangement`

## Règles métier

**Prix** (calculé côté serveur, en EUR et en MGA, à partir des deux tarifs saisis : aucun taux de change) :

- véhicule : tarif journalier × nombre de jours (départ et retour inclus) ;
- kilomètres hors forfait : distance au-delà de `forfait km/jour × jours` × indemnité ;
- hébergement : nuits × chambres × tarif (chambres déduites de la capacité) ;
- options : selon l'unité (séjour, jour, nuit, personne, personne et par jour).

La distance facturée est celle du trajet ou des étapes, **sans le retour à vide** du véhicule.
Un devis négocié peut remplacer le prix calculé depuis le back-office.

**Circuits** : la distance et la durée sont la somme des étapes. Chaque étape indique le nombre de
nuits à l'arrivée et l'hôtel associé. Le prix « à partir de » correspond à 2 voyageurs avec le
véhicule le moins cher adapté.

**Disponibilités** : seules les réservations `CONFIRMEE` (et les périodes saisies à la main) bloquent
les dates. Une double réservation est refusée. Annuler, supprimer ou changer le statut libère les dates.

**Distances** : les valeurs viennent du module « Distances » (saisies par vos soins) ; le plus court
chemin est calculé sur ce réseau. OSRM ne sert qu'à dessiner le tracé sur la carte.

**Cache** : les fiches publiques sont mises en cache dans Redis. Toute écriture dans le back-office
invalide ce cache. Si Redis est arrêté, le site continue de fonctionner depuis PostgreSQL.

**Administrateurs** : seul un `SUPER_ADMIN` gère les comptes.

## API

- Public : `GET /api/public/{cities,options,circuits,accommodations,vehicles}[/:slug]`,
  `GET /api/public/route?from=&to=`, `POST /api/public/quote`, `POST /api/reservations`
- Authentification : `POST /api/auth/login`, `GET /api/auth/me`
- Back-office (jeton Bearer) : `/api/admin/{dashboard,reservations,vehicles,drivers,accommodations,circuits,options,cities,road-segments,admins}`

## Avant la mise en production

1. **Remplacer les données de démonstration.** Les hôtels et chauffeurs marqués « (démo) », les tarifs
   et les véhicules sont fictifs ; les distances et durées sont indicatives et à vérifier.
2. Ajouter les photos réelles depuis le back-office.
3. Base de données : renseigner `DATABASE_URL` (et `DATABASE_URL_UNPOOLED`), par exemple celles de Neon.
   Définir `NODE_ENV=production`, `CORS_ORIGIN`, `TRUST_PROXY=1` et des secrets propres au serveur.
4. Servir `apps/web/dist` par un serveur web (Nginx, Caddy…) en HTTPS qui renvoie `index.html` pour les
   routes inconnues et relaie `/api` et `/uploads` vers l'API (`npm run start -w apps/api`).
5. Sauvegarder la base PostgreSQL et le dossier `apps/api/uploads`.
6. Les tuiles `tile.openstreetmap.org` et le serveur OSRM public sont soumis à des règles d'usage
   modéré : en cas de trafic important, passer à un fournisseur de tuiles ou à une instance dédiée.
7. Prévoir une page de confidentialité : les demandes contiennent le nom et le numéro des clients.
