import { Module } from '@nestjs/common';
import { PrismaModule } from '../../prisma/prisma.module';
import { AuthModule } from '../auth/auth.module';
import { StocksController } from './stocks.controller';
import { StocksService } from './stocks.service';
import { StockObservationService } from './stock-observation.service';
import { BaleNotificationService } from './bale-notification.service';

@Module({ imports: [PrismaModule, AuthModule], controllers: [StocksController], providers: [StocksService, StockObservationService, BaleNotificationService] })
export class StocksModule {}
