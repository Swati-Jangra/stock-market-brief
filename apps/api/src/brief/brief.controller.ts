import { Controller, Get, NotFoundException, Query } from '@nestjs/common';
import { IsISO8601, IsOptional, Matches } from 'class-validator';
import { PrismaService } from '../database/prisma.service';
import { buildBrief } from './engine/brief-engine';

export class BriefQuery {
  @IsOptional()
  @Matches(/^\d{4}-\d{2}-\d{2}$/, { message: 'date must be YYYY-MM-DD' })
  @IsISO8601({ strict: true }, { message: 'date must be a real date' })
  date?: string;
}

const iso = (d: Date) => d.toISOString().slice(0, 10);
type PriceRow = { date: Date; close: { toString(): string }; volume: { toString(): string } };
type InstrumentHistory = { symbol: string; name: string; sector: string; prices: PriceRow[] };

@Controller('brief')
export class BriefController {
  constructor(private readonly db: PrismaService) {}

  @Get()
  async brief(@Query() query: BriefQuery) {
    const found = await this.db.dailyPrice.findFirst({
      where: query.date ? { date: new Date(query.date) } : {}, orderBy: { date: 'desc' }, select: { date: true },
    });
    if (!found) throw new NotFoundException('No price data for that date');
    const date = iso(found.date);

    const instruments = await this.db.instrument.findMany({
      include: {
        // The brief date plus the 20 records before it is all the engine needs.
        prices: { where: { date: { lte: found.date } }, orderBy: { date: 'desc' }, take: 21 },
      },
    });
    const cards = buildBrief(date, instruments.map((i: InstrumentHistory) => ({
      symbol: i.symbol, name: i.name, sector: i.sector,
      bars: i.prices.map((p: PriceRow) => ({ date: iso(p.date), close: p.close.toString(), volume: p.volume.toString() })),
    })));
    return {
      date,
      dateText: found.date.toLocaleDateString('en-GB', { day: 'numeric', month: 'short', year: 'numeric', timeZone: 'UTC' }),
      total: cards.length,
      up: cards.filter((c) => c.direction === 'up').length,
      down: cards.filter((c) => c.direction === 'down').length,
      cards,
    };
  }
}
