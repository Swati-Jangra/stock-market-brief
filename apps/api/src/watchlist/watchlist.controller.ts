import { Body, ConflictException, Controller, Delete, Get, NotFoundException, Param, Post } from '@nestjs/common';
import { Transform } from 'class-transformer';
import { IsString, Matches } from 'class-validator';
import { PrismaService } from '../database/prisma.service';

export class SymbolDto {
  @Transform(({ value }) => (typeof value === 'string' ? value.trim().toUpperCase() : value))
  @IsString()
  @Matches(/^[A-Z0-9]{1,20}$/, { message: 'symbol must be 1-20 letters or digits' })
  symbol!: string;
}

const fields = { symbol: true, name: true, sector: true } as const;
type WatchlistItem = { instrument: { symbol: string; name: string; sector: string } };

@Controller('watchlist')
export class WatchlistController {
  constructor(private readonly db: PrismaService) {}

  @Get()
  async list() {
    const items = await this.db.watchlist.findMany({
      include: { instrument: { select: fields } }, orderBy: { instrument: { symbol: 'asc' } },
    });
    return items.map((item: WatchlistItem) => item.instrument);
  }

  @Post()
  async add(@Body() { symbol }: SymbolDto) {
    const { id, ...instrument } = await this.find(symbol);
    try {
      await this.db.watchlist.create({ data: { instrumentId: id } });
    } catch (error) {
      // P2002 = unique constraint. Checked by the database, so two clicks cannot both win.
      if ((error as { code?: string }).code === 'P2002')
        throw new ConflictException(`${symbol} is already on the watchlist`);
      throw error;
    }
    return instrument;
  }

  @Delete(':symbol')
  async remove(@Param() { symbol }: SymbolDto) {
    const { id } = await this.find(symbol);
    const { count } = await this.db.watchlist.deleteMany({ where: { instrumentId: id } });
    if (!count) throw new NotFoundException(`${symbol} is not on the watchlist`);
    return { message: `${symbol} removed` };
  }

  private async find(symbol: string) {
    const found = await this.db.instrument.findUnique({ where: { symbol }, select: { id: true, ...fields } });
    if (!found) throw new NotFoundException(`Unknown symbol ${symbol}`);
    return found;
  }
}
