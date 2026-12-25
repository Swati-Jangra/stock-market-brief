import { Controller, Get } from '@nestjs/common';
import { PrismaService } from '../database/prisma.service';

@Controller('instruments')
export class InstrumentsController {
  constructor(private readonly db: PrismaService) {}

  @Get()
  list() {
    return this.db.instrument.findMany({
      select: { symbol: true, name: true, sector: true }, orderBy: { symbol: 'asc' },
    });
  }
}
