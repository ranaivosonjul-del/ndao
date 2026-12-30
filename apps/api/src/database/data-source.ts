import 'reflect-metadata';
import { join } from 'node:path';
import { DataSource, DataSourceOptions } from 'typeorm';
import { env } from '../config/env';
import { entities } from './entities';

/**
 * Connexion PostgreSQL.
 * - Avec DATABASE_URL (Neon, hébergeur) : l'application utilise l'adresse poolée ; les migrations et le seed
 *   (`direct = true`) utilisent l'adresse directe DATABASE_URL_UNPOOLED, comme le recommande Neon.
 * - Sans DATABASE_URL : variables DB_HOST, DB_PORT, DB_NAME, DB_USER, DB_PASSWORD (base locale du docker compose).
 */
export const dataSourceOptions = (direct = false): DataSourceOptions => {
  // sslmode=require vérifie déjà le certificat avec pg 8 ; on l'écrit explicitement pour que ça reste vrai avec pg 9.
  const url = (direct ? env.db.directUrl : env.db.url)?.replace(/sslmode=require/, 'sslmode=verify-full');
  const connection = url
    ? { url }
    : {
        host: env.db.host,
        port: env.db.port,
        database: env.db.database,
        username: env.db.username,
        password: env.db.password,
        // DB_SSL=1 : connexion chiffrée (comme sslmode=require), exigée par la plupart des bases hébergées.
        ...(env.db.ssl ? { ssl: { rejectUnauthorized: false } } : {}),
      };
  // Aide au diagnostic (sans mot de passe) : quel hôte est réellement utilisé ?
  if (direct && process.env.NODE_ENV === 'production') {
    let host = env.db.host;
    if (url) {
      try {
        host = new URL(url).hostname;
      } catch {
        host = '(adresse DATABASE_URL invalide)';
      }
    }
    console.log(`Base de données : ${url ? 'adresse DATABASE_URL' : 'variables DB_*'} → hôte « ${host} »`);
  }
  return {
    type: 'postgres',
    ...connection,
    // Une base Neon au repos met quelques secondes à se réveiller à la première connexion.
    connectTimeoutMS: 20_000,
    entities,
    migrations: [join(__dirname, 'migrations', '*.{ts,js}')],
    synchronize: false,
  };
};

// Migrations et seed : connexion directe.
export default new DataSource(dataSourceOptions(true));
