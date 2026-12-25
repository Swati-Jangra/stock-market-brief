// Invented test fixtures, not the assignment data.
import { buildBrief, buildCard, Stock } from './brief-engine';

const day = (i: number) => new Date(Date.UTC(2026, 0, i)).toISOString().slice(0, 10);
const DATE = day(21);

// 20 earlier days (closes 90..110, last one 100, volume 1000), then "today".
function stock(close: string, volume = '1000', symbol = 'TEST', earlier = 20): Stock {
  const bars = Array.from({ length: earlier }, (_, i) => ({
    date: day(21 - earlier + i), close: i === 0 ? '90' : i === 1 ? '110' : '100', volume: '1000',
  }));
  return { symbol, name: 'Test Ltd', sector: 'Testing', bars: [...bars, { date: DATE, close, volume }] };
}
const card = (close: string, volume?: string) => buildCard(DATE, stock(close, volume));
const flags = (close: string, volume?: string) => card(close, volume).flags.map((f) => f.type);

test('1 close', () => expect(card('101.5')).toMatchObject({ close: '101.50', closeText: '₹101.50', direction: 'up' }));
test('2 positive change', () => expect(card('103').dayChangePct).toBe('3'));
test('3 negative change', () => expect(card('97').dayChangePct).toBe('-3'));
test('4 zero change', () => expect(card('100').sentence).toContain('unchanged'));
test('5 volume ratio excludes today', () => expect(card('100', '2500').volumeRatio).toBe('2.5'));
test('6 previous 20-day high excludes today', () => expect(card('120').previous20High).toBe('110.00'));
test('7 previous 20-day low excludes today', () => expect(card('80').previous20Low).toBe('90.00'));
test('8 critical at +5%', () => expect(flags('105')).toEqual(['LARGE_MOVE']));
test('9 critical at -5%', () => expect(flags('95')).toEqual(['LARGE_MOVE']));
test('10 caution at +2% and -2%', () => {
  expect(flags('102')).toEqual(['NOTABLE_MOVE']);
  expect(flags('98')).toEqual(['NOTABLE_MOVE']);
  expect(flags('101.99')).toEqual([]);
});
test('11 caution just below 5%', () => expect(flags('104.99')).toEqual(['NOTABLE_MOVE']));
test('12 no notable flag at exactly 5%', () => expect(flags('105')).not.toContain('NOTABLE_MOVE'));
test('13 volume spike at exactly 2.0', () => {
  expect(flags('100', '2000')).toEqual(['VOLUME_SPIKE']);
  expect(flags('100', '1999')).toEqual([]);
  expect(card('100', '1960').sentence).toContain('1.96 times');
});
test('14 new high only when above', () => {
  expect(flags('111')).toContain('NEW_20D_HIGH');
  expect(flags('110')).not.toContain('NEW_20D_HIGH');
});
test('15 new low only when below', () => {
  expect(flags('89')).toContain('NEW_20D_LOW');
  expect(flags('90')).not.toContain('NEW_20D_LOW');
});
test('16 multiple flags', () => expect(flags('120', '3000')).toEqual(['LARGE_MOVE', 'VOLUME_SPIKE', 'NEW_20D_HIGH']));
test('17 history: 20 records is too few, 21 is enough', () => {
  const short = buildCard(DATE, stock('150', '9000', 'NEW', 19));
  expect(short).toMatchObject({ status: 'NOT_ENOUGH_HISTORY', flags: [], dayChangePct: null });
  expect(card('100').status).toBe('OK');
});
test('18 sorting by level, then size of move, then symbol', () => {
  const stocks = [
    stock('100', '1000', 'FLAT'), stock('103', '1000', 'CAUT3'), stock('94', '1000', 'CRIT6'),
    stock('108', '1000', 'CRIT8'), stock('104', '1000', 'CAUT4'), stock('100', '1000', 'ALSO'),
    stock('100', '1000', 'NEW', 3),
  ];
  expect(buildBrief(DATE, stocks).map((c) => c.symbol))
    .toEqual(['CRIT8', 'CRIT6', 'CAUT4', 'CAUT3', 'ALSO', 'FLAT', 'NEW']);
});
test('19 each stock uses its own trading dates', () => {
  const gap = stock('103');
  gap.bars[19] = { date: day(0), close: '100', volume: '1000' }; // yesterday is missing
  expect(buildCard(DATE, gap).status).toBe('OK');
  expect(buildCard(day(22), gap).status).toBe('NO_DATA_FOR_DATE');
});
test('20 factual sentence', () => {
  expect(card('103.2', '2600').sentence)
    .toBe('TEST closed at ₹103.20, up 3.20%, on 2.6 times its 20-day average volume.');
  expect(card('104.996').sentence).toContain('up 4.99%');
});
