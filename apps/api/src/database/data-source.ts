import 'reflect-metadata';
import { join } from 'node:path';
import { DataSource, DataSourceOptions } from 'typeorm';
import { env } from '../config/env';
import { entities } from './entities';

export const dataSourceOptions = (): DataSourceOptions => ({
  type: 'mysql',
  host: env.db.host,
  port: env.db.port,
  database: env.db.database,
  username: env.db.username,
  password: env.db.password,
  charset: 'utf8mb4_unicode_ci',
  timezone: 'Z',
  // Sans TLS, l'échange de clé MySQL 8 n'est toléré que sur la boucle locale.
  ...(env.db.ssl ? { ssl: {} } : {}),
  extra: { allowPublicKeyRetrieval: ['127.0.0.1', 'localhost'].includes(env.db.host) },
  entities,
  migrations: [join(__dirname, 'migrations', '*.{ts,js}')],
  synchronize: false,
});

export default new DataSource(dataSourceOptions());
