import { ValidationPipe } from '@nestjs/common';
import { NestExpressApplication } from '@nestjs/platform-express';
import helmet from 'helmet';
import type { NextFunction, Request, Response } from 'express';
import { existsSync, mkdirSync } from 'node:fs';
import { extname, join } from 'node:path';
import { DatabaseErrorFilter } from './common/filters';
import { env } from './config/env';

/** Configuration partagée entre le serveur et les tests end-to-end. */
export function setupApp(app: NestExpressApplication) {
  app.setGlobalPrefix('api');
  if (env.trustProxy) app.set('trust proxy', env.trustProxy);
  app.use(
    helmet({
      crossOriginResourcePolicy: { policy: 'cross-origin' },
      // OpenStreetMap refuse les tuiles (403) si le navigateur n'envoie aucun « Referer ».
      referrerPolicy: { policy: 'strict-origin-when-cross-origin' },
      contentSecurityPolicy: {
        directives: {
          // Le site n'embarque que ses propres fichiers, plus les tuiles de la carte OpenStreetMap.
          'img-src': ["'self'", 'data:', 'blob:', 'https://tile.openstreetmap.org', 'https://*.tile.openstreetmap.org'],
          'style-src': ["'self'", "'unsafe-inline'"],
          'upgrade-insecure-requests': null,
        },
      },
    }),
  );
  app.enableCors({ origin: env.corsOrigins });
  app.useGlobalPipes(new ValidationPipe({ whitelist: true, forbidNonWhitelisted: true, transform: true }));
  app.useGlobalFilters(new DatabaseErrorFilter());
  mkdirSync(env.uploadDir, { recursive: true });
  app.useStaticAssets(env.uploadDir, { prefix: '/uploads/', maxAge: '7d' });
  serveWebsite(app);
  app.enableShutdownHooks();
  return app;
}

/**
 * Sert le site compilé (apps/web/dist) depuis l'API, pour les hébergeurs qui n'exécutent qu'un seul
 * processus. Sans dossier dist, rien ne change (le site est alors servi à part, par Vite ou Nginx).
 */
function serveWebsite(app: NestExpressApplication) {
  const index = join(env.webDist, 'index.html');
  if (!existsSync(index)) return;
  app.useStaticAssets(env.webDist, {
    setHeaders: (res, path) => {
      if (path.endsWith('index.html')) res.setHeader('Cache-Control', 'no-cache');
      else if (/[\\/]assets[\\/]/.test(path)) res.setHeader('Cache-Control', 'public, max-age=31536000, immutable');
    },
  });
  // Pages du site (/circuits, /suivi, /admin…) : on renvoie index.html, le routeur du site fait le reste.
  app.use((req: Request, res: Response, next: NextFunction) => {
    const isPage = (req.method === 'GET' || req.method === 'HEAD') && !extname(req.path);
    if (!isPage || req.path.startsWith('/api') || req.path.startsWith('/uploads')) return next();
    res.setHeader('Cache-Control', 'no-cache');
    res.sendFile(index);
  });
}
