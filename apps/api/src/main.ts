import 'reflect-metadata';
import { Logger } from '@nestjs/common';
import { NestFactory } from '@nestjs/core';
import { NestExpressApplication } from '@nestjs/platform-express';
import { AppModule } from './app.module';
import { setupApp } from './app.setup';
import { env } from './config/env';

async function bootstrap() {
  const app = setupApp(await NestFactory.create<NestExpressApplication>(AppModule));
  await app.listen(env.apiPort, '0.0.0.0');
  new Logger('Ndao Voyage').log(`API disponible sur http://localhost:${env.apiPort}/api`);
}

void bootstrap();
