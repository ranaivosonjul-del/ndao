import { Module } from '@nestjs/common';
import { TypeOrmModule } from '@nestjs/typeorm';
import { entities } from '../database/entities';
import { AvailabilityService } from './availability.service';
import { CircuitsSummaryService } from './circuit-summary.service';
import { QuoteService } from './quote.service';
import { ReservationsService } from './reservations.service';
import { RouteService } from './route.service';

@Module({
  imports: [TypeOrmModule.forFeature(entities)],
  providers: [AvailabilityService, CircuitsSummaryService, RouteService, QuoteService, ReservationsService],
  exports: [
    AvailabilityService,
    CircuitsSummaryService,
    RouteService,
    QuoteService,
    ReservationsService,
    TypeOrmModule,
  ],
})
export class BookingModule {}
