'use client';
import { type ReactNode, useEffect, useState } from 'react';
import { addStock, getInstruments, getWatchlist, removeStock } from '../../services/api';
import type { Instrument } from '../../types';

const button = 'shrink-0 rounded border border-neutral-400 px-3 py-1 disabled:opacity-50';

export function WatchlistManager() {
  const [all, setAll] = useState<Instrument[]>([]);
  const [watched, setWatched] = useState<Instrument[]>([]);
  const [search, setSearch] = useState('');
  const [busy, setBusy] = useState(true);
  const [message, setMessage] = useState('');

  useEffect(() => {
    Promise.all([getInstruments(), getWatchlist()])
      .then(([i, w]) => { setAll(i); setWatched(w); })
      .catch((e: Error) => setMessage(e.message))
      .finally(() => setBusy(false));
  }, []);

  async function change(action: () => Promise<unknown>, done: string) {
    setBusy(true);
    try {
      await action();
      setWatched(await getWatchlist()); // the server is the source of truth
      setMessage(done);
    } catch (e) {
      setMessage((e as Error).message);
    }
    setBusy(false);
  }

  const onList = new Set(watched.map((w) => w.symbol));
  const matches = all.filter((i) => `${i.symbol} ${i.name}`.toLowerCase().includes(search.trim().toLowerCase()));
  const row = (i: Instrument, control: ReactNode) => (
    <li key={i.symbol} className="flex items-center justify-between gap-3 border-b border-neutral-200 py-2">
      <span className="min-w-0 break-words">{i.name} <span className="text-sm text-neutral-600">{i.symbol}</span></span>
      {control}
    </li>
  );
  return (
    <div className="grid gap-8 md:grid-cols-2">
      <p role="status" className="md:col-span-2">{busy ? 'Working…' : message}</p>
      <section>
        <h2 className="font-semibold">Add stocks</h2>
        <label className="block text-sm">Search by name or symbol
          <input value={search} onChange={(e) => setSearch(e.target.value)}
            className="mt-1 w-full rounded border border-neutral-400 bg-white p-2 text-base" />
        </label>
        <ul>{matches.map((i) => row(i,
          <button className={button} disabled={busy || onList.has(i.symbol)} aria-label={`Add ${i.symbol}`}
            onClick={() => change(() => addStock(i.symbol), `${i.symbol} added`)}>
            {onList.has(i.symbol) ? 'Added' : 'Add'}
          </button>))}</ul>
      </section>
      <section>
        <h2 className="font-semibold">Your watchlist</h2>
        {!busy && watched.length === 0 && <p>No stocks yet.</p>}
        <ul>{watched.map((i) => row(i,
          <button className={button} disabled={busy} aria-label={`Remove ${i.symbol}`}
            onClick={() => change(() => removeStock(i.symbol), `${i.symbol} removed`)}>Remove</button>))}</ul>
      </section>
    </div>
  );
}
