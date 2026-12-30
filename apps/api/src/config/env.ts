import { config } from 'dotenv';
import { resolve } from 'node:path';

// Les scripts npm s'exécutent dans apps/api ; le .env est à la racine du monorepo.
config({ path: resolve(process.cwd(), '.env'), quiet: true });
config({ path: resolve(process.cwd(), '../../.env'), quiet: true });

// Certains hébergeurs créent une variable vide pour chaque ligne de .env.example : une valeur vide
// équivaut à « non définie » (sinon API_PORT="" donnerait le port 0, DB_PORT="" aussi).
for (const [name, value] of Object.entries(process.env)) {
  if (value?.trim() === '') delete process.env[name];
}

function required(name: string): string {
  const value = process.env[name];
  if (!value) throw new Error(`Variable d'environnement manquante : ${name}`);
  return value;
}

export const env = {
  get isProduction() {
    return process.env.NODE_ENV === 'production';
  },
  get apiPort() {
    // PORT : variable imposée par les hébergeurs de type PaaS.
    // PORT est prioritaire : l'hébergeur y met le port réellement routé vers l'application.
    return Number(process.env.PORT ?? process.env.API_PORT ?? 3000);
  },
  /** Dossier du site compilé (apps/web/dist) : l'API le sert s'il existe. */
  get webDist() {
    return process.env.WEB_DIST ? resolve(process.cwd(), process.env.WEB_DIST) : resolve(__dirname, '../../../web/dist');
  },
  get corsOrigins() {
    return (process.env.CORS_ORIGIN ?? 'http://localhost:5173').split(',').map((s) => s.trim());
  },
  get trustProxy() {
    return Number(process.env.TRUST_PROXY ?? 0);
  },
  get db() {
    return {
      // Neon (ou tout hébergeur) fournit une adresse de connexion complète :
      // DATABASE_URL (poolée, pour l'application) et DATABASE_URL_UNPOOLED (directe, pour les migrations).
      url: process.env.DATABASE_URL,
      directUrl: process.env.DATABASE_URL_UNPOOLED ?? process.env.DATABASE_URL,
      host: process.env.DB_HOST ?? '127.0.0.1',
      port: Number(process.env.DB_PORT ?? 5434),
      database: process.env.DB_NAME ?? 'ndao_voyage',
      username: process.env.DB_USER ?? 'ndao',
      // Le mot de passe n'est exigé que sans adresse de connexion complète.
      password: process.env.DATABASE_URL ? (process.env.DB_PASSWORD ?? '') : required('DB_PASSWORD'),
      ssl: process.env.DB_SSL === '1',
    };
  },
  get redis() {
    return {
      host: process.env.REDIS_HOST ?? '127.0.0.1',
      port: Number(process.env.REDIS_PORT ?? 6381),
    };
  },
  get cacheTtl() {
    return Number(process.env.CACHE_TTL_SECONDS ?? 600);
  },
  get jwtSecret() {
    const secret = required('JWT_SECRET');
    if (secret.length < 32) throw new Error('JWT_SECRET doit contenir au moins 32 caractères');
    return secret;
  },
  get jwtExpiresIn() {
    return process.env.JWT_EXPIRES_IN ?? '8h';
  },
  /** Adresse publique du site, pour le lien de suivi envoyé au client (facultatif). */
  get siteUrl() {
    return (process.env.SITE_URL ?? '').replace(/\/$/, '');
  },
  get whatsappNumber() {
    return required('WHATSAPP_BUSINESS_NUMBER').replace(/\D/g, '');
  },
  get uploadDir() {
    return resolve(process.cwd(), process.env.UPLOAD_DIR ?? 'uploads');
  },
  get osrmUrl() {
    return (process.env.OSRM_URL ?? '').replace(/\/$/, '');
  },
  get throttleDisabled() {
    return process.env.THROTTLE_DISABLED === '1';
  },
};
