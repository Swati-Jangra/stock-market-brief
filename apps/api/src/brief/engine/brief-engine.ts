// Pure functions: no database or HTTP. Decimal avoids floating point errors.
import Base from 'decimal.js';

const Decimal = Base.clone({ precision: 40 });
type Dec = InstanceType<typeof Decimal>;

export type Bar = { date: string; close: string; volume: string }; // date: YYYY-MM-DD
export type Stock = { symbol: string; name: string; sector: string; bars: Bar[] };
export type Level = 'CRITICAL' | 'CAUTION' | 'INFO';
export type Flag = { type: 'LARGE_MOVE' | 'NOTABLE_MOVE' | 'VOLUME_SPIKE' | 'NEW_20D_HIGH' | 'NEW_20D_LOW'; level: Level; label: string };
export type Card = {
  symbol: string; name: string; sector: string;
  status: 'OK' | 'NOT_ENOUGH_HISTORY' | 'NO_DATA_FOR_DATE';
  close: string | null; dayChangePct: string | null; volumeRatio: string | null;
  previous20High: string | null; previous20Low: string | null;
  flags: Flag[]; sentence: string; volumeRatioText: string | null; dayChangeText: string | null;
  direction: 'up' | 'down' | 'flat' | null;
  closeText: string | null; previous20HighText: string | null; previous20LowText: string | null;
};

const rupees = (v: Dec) =>
  '₹' + new Intl.NumberFormat('en-IN', { minimumFractionDigits: 2, maximumFractionDigits: 2 }).format(Number(v.toFixed(2)));

// Rounds for display, but never up onto a threshold the real value has not reached.
function show(value: Dec, places: number, thresholds: number[]): string {
  const rounded = value.toFixed(places);
  const crosses = thresholds.some((t) => value.lt(t) && Number(rounded) >= t);
  return crosses ? value.toFixed(2, Decimal.ROUND_DOWN) : rounded;
}

function movement(pct: Dec): string {
  if (pct.isZero()) return 'unchanged from the previous trading day';
  const word = pct.gt(0) ? 'up' : 'down';
  const size = pct.abs();
  return size.lt('0.005') ? `${word} less than 0.01%` : `${word} ${show(size, 2, [2, 5])}%`;
}

export function buildCard(briefDate: string, stock: Stock): Card {
  const { symbol, name, sector } = stock;
  const card: Card = {
    symbol, name, sector, status: 'NO_DATA_FOR_DATE', close: null, dayChangePct: null,
    volumeRatio: null, previous20High: null, previous20Low: null, flags: [], volumeRatioText: null, dayChangeText: null,
    direction: null, closeText: null, previous20HighText: null, previous20LowText: null,
    sentence: `${symbol} has no data for ${briefDate}.`,
  };
  // This stock's own records up to the brief date, oldest first.
  const history = stock.bars.filter((b) => b.date <= briefDate).sort((a, b) => a.date.localeCompare(b.date));
  const today = history[history.length - 1];
  if (!today || today.date !== briefDate) return card;

  const close = new Decimal(today.close);
  card.close = close.toFixed(2);
  card.closeText = rupees(close);
  if (history.length < 21) {
    card.status = 'NOT_ENOUGH_HISTORY';
    card.sentence = `${symbol} closed at ${rupees(close)}. Not enough history.`;
    return card;
  }

  const previous = history.slice(-21, -1); // the 20 records before the brief date
  const prevClose = new Decimal(previous[19].close);
  const closes = previous.map((b) => new Decimal(b.close));
  const high = Decimal.max(...closes);
  const low = Decimal.min(...closes);
  const volume = new Decimal(today.volume);
  const volumeSum = previous.reduce((sum, b) => sum.plus(b.volume), new Decimal(0));
  const change = close.minus(prevClose);
  const pct = change.times(100).div(prevClose);
  const ratio = volumeSum.isZero() ? null : volume.times(20).div(volumeSum);

  // Thresholds are compared by multiplying, so no division can blur a boundary.
  const scaledMove = change.abs().times(100);
  if (scaledMove.gte(prevClose.times(5))) card.flags.push({ type: 'LARGE_MOVE', level: 'CRITICAL', label: 'Large move' });
  else if (scaledMove.gte(prevClose.times(2))) card.flags.push({ type: 'NOTABLE_MOVE', level: 'CAUTION', label: 'Notable move' });
  if (!volumeSum.isZero() && volume.times(20).gte(volumeSum.times(2)))
    card.flags.push({ type: 'VOLUME_SPIKE', level: 'CAUTION', label: 'Volume spike' });
  if (close.gt(high)) card.flags.push({ type: 'NEW_20D_HIGH', level: 'INFO', label: 'New 20-day high' });
  if (close.lt(low)) card.flags.push({ type: 'NEW_20D_LOW', level: 'INFO', label: 'New 20-day low' });

  const volumeText = ratio ? `, on ${show(ratio, 1, [2])} times its 20-day average volume` : '';
  return {
    ...card, status: 'OK', dayChangePct: pct.toString(), volumeRatio: ratio?.toString() ?? null,
    volumeRatioText: ratio ? show(ratio, 1, [2]) : null,
    dayChangeText: (pct.gt(0) ? '+' : pct.lt(0) ? '-' : '') + (pct.abs().gt(0) && pct.abs().lt('0.005') ? '<0.01' : show(pct.abs(), 2, [2, 5])) + '%',
    previous20High: high.toFixed(2), previous20Low: low.toFixed(2),
    previous20HighText: rupees(high), previous20LowText: rupees(low),
    direction: pct.gt(0) ? 'up' : pct.lt(0) ? 'down' : 'flat',
    sentence: `${symbol} closed at ${rupees(close)}, ${movement(pct)}${volumeText}.`,
  };
}

// Order: critical, caution, info, no flags, then cards without a calculation.
const rank = (c: Card) =>
  c.status !== 'OK' ? 4 : c.flags.some((f) => f.level === 'CRITICAL') ? 0
  : c.flags.some((f) => f.level === 'CAUTION') ? 1 : c.flags.length ? 2 : 3;
const size = (c: Card) => new Decimal(c.dayChangePct ?? 0).abs();

export function buildBrief(briefDate: string, stocks: Stock[]): Card[] {
  return stocks
    .map((s) => buildCard(briefDate, s))
    .sort((a, b) => rank(a) - rank(b) || size(b).comparedTo(size(a)) || a.symbol.localeCompare(b.symbol));
}
