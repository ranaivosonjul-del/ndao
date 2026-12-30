import 'reflect-metadata';
import { join } from 'node:path';
import { DataSource, DataSourceOptions } from 'typeorm';
import { env } from '../config/env';
import { entities } from './entities';

export const dataSourceOptions = (): DataSourceOptions => ({
  type: 'postgres',
  host: env.db.host,
  port: env.db.port,
  database: env.db.database,
  username: env.db.username,
  password: env.db.password,
  // DB_SSL=1 : connexion chiffrée (comme sslmode=require), exigée par la plupart des bases hébergées.
  ...(env.db.ssl ? { ssl: { rejectUnauthorized: false } } : {}),
  entities,
  migrations: [join(__dirname, 'migrations', '*.{ts,js}')],
  synchronize: false,
});

export default new DataSource(dataSourceOptions());
