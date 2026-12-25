import type { Brief, ImportSummary, Instrument } from '../types';

const BASE = process.env.NEXT_PUBLIC_API_URL ?? 'http://localhost:3001';

async function call<T>(path: string, init?: RequestInit): Promise<T> {
  let response: Response;
  try {
    const headers = new Headers(init?.headers);
    if (!(init?.body instanceof FormData) && !headers.has('Content-Type')) headers.set('Content-Type', 'application/json');
    response = await fetch(BASE + path, { cache: 'no-store', ...init, headers });
  } catch {
    throw new Error('Cannot reach the server. Check that the API is running, then reload.');
  }
  const body = await response.json().catch(() => null);
  if (!response.ok) throw new Error([body?.message ?? 'Request failed'].flat().join(', '));
  return body as T;
}

export const getBrief = () => call<Brief>('/brief');
export const uploadPrices = (file: File) => {
  const form = new FormData();
  form.append('file', file);
  return call<ImportSummary>('/imports', { method: 'POST', body: form });
};
export const getInstruments = () => call<Instrument[]>('/instruments');
export const getWatchlist = () => call<Instrument[]>('/watchlist');
export const addStock = (symbol: string) => call('/watchlist', { method: 'POST', body: JSON.stringify({ symbol }) });
export const removeStock = (symbol: string) => call(`/watchlist/${encodeURIComponent(symbol)}`, { method: 'DELETE' });
