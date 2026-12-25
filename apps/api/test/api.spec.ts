// Uses TEST_DATABASE_URL only and EMPTIES its tables. All rows are invented fixtures.
import { Test } from '@nestjs/testing';
import { INestApplication } from '@nestjs/common';
import request from 'supertest';
import { AppModule } from '../src/app.module';
import { setup } from '../src/common/setup';
import { PrismaService } from '../src/database/prisma.service';

const url = process.env.TEST_DATABASE_URL;

(url ? describe : describe.skip)('API', () => {
  let app: INestApplication;
  const http = () => request(app.getHttpServer());

  beforeAll(async () => {
    process.env.DATABASE_URL = url;
    const module = await Test.createTestingModule({ imports: [AppModule] }).compile();
    app = module.createNestApplication();
    setup(app);
    await app.init();
    const db = app.get(PrismaService);
    await db.watchlist.deleteMany();
    await db.dailyPrice.deleteMany();
    await db.instrument.deleteMany();
    const prices = Array.from({ length: 21 }, (_, i) => ({
      date: new Date(Date.UTC(2026, 0, i + 1)), open: 100, high: 110, low: 90,
      close: i === 20 ? 103 : 100, volume: 1000,
    }));
    await db.instrument.create({ data: { symbol: 'TEST', name: 'Test Ltd', sector: 'Testing', prices: { create: prices } } });
  });
  afterAll(() => app.close());

  it('health and instruments', async () => {
    await http().get('/health').expect(200);
    const res = await http().get('/instruments').expect(200);
    expect(res.body).toEqual([{ symbol: 'TEST', name: 'Test Ltd', sector: 'Testing' }]);
  });
  it('brief includes imported instruments even when the watchlist is empty', async () => {
    expect((await http().get('/watchlist').expect(200)).body).toEqual([]);
    expect((await http().get('/brief').expect(200)).body).toMatchObject({ date: '2026-01-21', total: 1, cards: [{ symbol: 'TEST' }] });
  });
  it('add, duplicate, unknown and invalid', async () => {
    await http().post('/watchlist').send({ symbol: 'test' }).expect(201);
    await http().post('/watchlist').send({ symbol: 'TEST' }).expect(409);
    await http().post('/watchlist').send({ symbol: 'NOPE' }).expect(404);
    await http().post('/watchlist').send({ symbol: 5 }).expect(400);
    await http().post('/watchlist').send({ symbol: 'TEST', extra: 1 }).expect(400);
  });
  it('brief uses database records', async () => {
    const res = await http().get('/brief?date=2026-01-21').expect(200);
    expect(res.body).toMatchObject({ total: 1, up: 1, down: 0, dateText: '21 Jan 2026' });
    expect(res.body.cards[0]).toMatchObject({
      status: 'OK', close: '103.00', closeText: '₹103.00',
      dayChangePct: '3', dayChangeText: '+3.00%',
      volumeRatio: '1', volumeRatioText: '1.0',
      previous20High: '100.00', previous20HighText: '₹100.00',
      previous20Low: '100.00', previous20LowText: '₹100.00',
    });
    expect(res.body.cards[0].flags).toEqual([{ type: 'NOTABLE_MOVE', level: 'CAUTION', label: 'Notable move' }]);
    const early = await http().get('/brief?date=2026-01-05').expect(200);
    expect(early.body.cards[0].status).toBe('NOT_ENOUGH_HISTORY');
  });
  it('brief date errors', async () => {
    await http().get('/brief?date=21-01-2026').expect(400);
    await http().get('/brief?date=2026-02-30').expect(400);
    const res = await http().get('/brief?date=2025-01-01').expect(404);
    expect(res.body).toEqual({ statusCode: 404, message: 'No price data for that date' });
  });
  it('remove, then remove again', async () => {
    await http().delete('/watchlist/TEST').expect(200);
    await http().delete('/watchlist/TEST').expect(404);
    await http().delete('/watchlist/NOPE').expect(404);
  });
});
