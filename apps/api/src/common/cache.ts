import {
  CallHandler,
  ExecutionContext,
  Global,
  Injectable,
  Logger,
  Module,
  NestInterceptor,
  OnModuleDestroy,
} from '@nestjs/common';
import Redis from 'ioredis';
import { mergeMap, Observable } from 'rxjs';
import { env } from '../config/env';

const VERSION_KEY = 'nv:public:version';

/**
 * Cache des fiches publiques. Les clés sont préfixées par un numéro de version :
 * l'invalidation est un simple INCR, atomique et sans course avec les lectures en cours.
 * Si Redis est indisponible, l'API continue de répondre depuis PostgreSQL.
 */
@Injectable()
export class CacheService implements OnModuleDestroy {
  private readonly logger = new Logger(CacheService.name);
  private readonly redis = new Redis({
    ...env.redis,
    maxRetriesPerRequest: 1,
    enableOfflineQueue: false,
    retryStrategy: (times) => Math.min(times * 500, 10_000),
  });
  private lastErrorLog = 0;

  constructor() {
    this.redis.on('error', (error) => this.warn(error));
  }

  async wrap<T>(key: string, load: () => Promise<T>): Promise<T> {
    let fullKey: string | null = null;
    try {
      const version = (await this.redis.get(VERSION_KEY)) ?? '0';
      fullKey = `nv:public:v${version}:${key}`;
      const hit = await this.redis.get(fullKey);
      if (hit) return JSON.parse(hit) as T;
    } catch (error) {
      this.warn(error);
    }
    const value = await load();
    if (fullKey) {
      await this.redis.set(fullKey, JSON.stringify(value), 'EX', env.cacheTtl).catch((e) => this.warn(e));
    }
    return value;
  }

  async invalidate() {
    await this.redis.incr(VERSION_KEY).catch((e) => this.warn(e));
  }

  async onModuleDestroy() {
    await this.redis.quit().catch(() => this.redis.disconnect());
  }

  private warn(error: unknown) {
    if (Date.now() - this.lastErrorLog < 30_000) return;
    this.lastErrorLog = Date.now();
    this.logger.warn(`Redis indisponible : ${(error as Error).message}`);
  }
}

/** Toute écriture réussie dans /api/admin invalide le cache public, sans risque d'oubli. */
@Injectable()
export class CacheInvalidationInterceptor implements NestInterceptor {
  constructor(private readonly cache: CacheService) {}

  intercept(context: ExecutionContext, next: CallHandler): Observable<unknown> {
    const req = context.switchToHttp().getRequest();
    const isAdminWrite = req.method !== 'GET' && req.path.startsWith('/api/admin');
    if (!isAdminWrite) return next.handle();
    return next.handle().pipe(
      mergeMap(async (value) => {
        await this.cache.invalidate();
        return value;
      }),
    );
  }
}

@Global()
@Module({ providers: [CacheService], exports: [CacheService] })
export class CacheModule {}
