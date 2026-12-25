import { Controller, Get, Module } from '@nestjs/common';
import { APP_GUARD } from '@nestjs/core';
import { ThrottlerGuard, ThrottlerModule } from '@nestjs/throttler';
import { BriefController } from './brief/brief.controller';
import { DatabaseModule, PrismaService } from './database/prisma.service';
import { InstrumentsController } from './instruments/instruments.controller';
import { ImportsController } from './imports/imports.controller';
import { WatchlistController } from './watchlist/watchlist.controller';

@Controller('health')
class HealthController {
  constructor(private readonly db: PrismaService) {}

  @Get()
  async check() {
    await this.db.$queryRaw`SELECT 1`;
    return { status: 'ok' };
  }
}

@Module({
  imports: [DatabaseModule, ThrottlerModule.forRoot([{ ttl: 60_000, limit: 100 }])],
  controllers: [HealthController, InstrumentsController, ImportsController, WatchlistController, BriefController],
  providers: [{ provide: APP_GUARD, useClass: ThrottlerGuard }],
})
export class AppModule {}
