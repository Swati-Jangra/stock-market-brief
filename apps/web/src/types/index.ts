export type Instrument = { symbol: string; name: string; sector: string };
export type Flag = { type: string; level: 'CRITICAL' | 'CAUTION' | 'INFO'; label: string };
export type Card = Instrument & {
  status: 'OK' | 'NOT_ENOUGH_HISTORY' | 'NO_DATA_FOR_DATE';
  direction: 'up' | 'down' | 'flat' | null; dayChangeText: string | null; volumeRatioText: string | null;
  closeText: string | null; previous20HighText: string | null; previous20LowText: string | null;
  flags: Flag[]; sentence: string;
};
export type Brief = { date: string; dateText: string; total: number; up: number; down: number; cards: Card[] };
export type ImportSummary = {
  total_rows: number;
  imported: number;
  already_present: number;
  duplicates_skipped: number;
  invalid_skipped: number;
  conflicts_skipped: number;
};
