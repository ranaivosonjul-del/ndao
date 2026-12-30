import { Module } from '@nestjs/common';
import { APP_GUARD, APP_INTERCEPTOR } from '@nestjs/core';
import { ThrottlerGuard, ThrottlerModule } from '@nestjs/throttler';
import { TypeOrmModule } from '@nestjs/typeorm';
import { AdminsController } from './admin/admins.controller';
import {
  AccommodationsController,
  CitiesController,
  OptionsController,
  SegmentsController,
} from './admin/catalog.controllers';
import { CalendarController } from './admin/calendar.controller';
import { CircuitsController } from './admin/circuits.controller';
import { DriversController, VehiclesController } from './admin/fleet.controllers';
import { DashboardController, ReservationsController } from './admin/reservations.controller';
import { ReviewsController } from './admin/reviews.controller';
import { SettingsController } from './admin/settings.controller';
import { AuthModule } from './auth/auth';
import { BookingModule } from './booking/booking.module';
import { CacheInvalidationInterceptor, CacheModule } from './common/cache';
import { env } from './config/env';
import { dataSourceOptions } from './database/data-source';
import { BookingController, PublicController } from './public/public.controller';

@Module({
  imports: [
    TypeOrmModule.forRootAsync({ useFactory: () => dataSourceOptions() }),
    ThrottlerModule.forRoot({
      throttlers: [{ limit: 300, ttl: 60_000 }],
      skipIf: () => env.throttleDisabled,
    }),
    CacheModule,
    AuthModule,
    BookingModule,
  ],
  controllers: [
    PublicController,
    BookingController,
    AdminsController,
    DriversController,
    VehiclesController,
    AccommodationsController,
    CircuitsController,
    CitiesController,
    SegmentsController,
    OptionsController,
    ReservationsController,
    DashboardController,
    CalendarController,
    ReviewsController,
    SettingsController,
  ],
  providers: [
    { provide: APP_GUARD, useClass: ThrottlerGuard },
    { provide: APP_INTERCEPTOR, useClass: CacheInvalidationInterceptor },
  ],
})
export class AppModule {}
