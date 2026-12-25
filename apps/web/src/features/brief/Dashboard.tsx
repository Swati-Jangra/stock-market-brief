'use client';
import { useEffect, useMemo, useState } from 'react';
import Link from 'next/link';
import { BriefCard } from '../../components/BriefCard';
import { getBrief } from '../../services/api';
import type { Brief } from '../../types';

export function Dashboard() {
  const [brief, setBrief] = useState<Brief>();
  const [error, setError] = useState('');
  const [search, setSearch] = useState('');
  const [filter, setFilter] = useState<'all' | 'flagged' | 'movers'>('all');
  useEffect(() => { getBrief().then(setBrief).catch((e: Error) => setError(e.message)); }, []);

  const flagged = brief?.cards.filter((card) => card.flags.length > 0).length ?? 0;
  const flat = brief?.cards.filter((card) => card.direction === 'flat').length ?? 0;
  const visibleCards = useMemo(() => (brief?.cards ?? []).filter((card) => {
    const matchesSearch = `${card.symbol} ${card.name} ${card.sector}`.toLowerCase().includes(search.trim().toLowerCase());
    const matchesFilter = filter === 'all' || (filter === 'flagged' ? card.flags.length > 0 : card.direction === 'up' || card.direction === 'down');
    return matchesSearch && matchesFilter;
  }), [brief, filter, search]);

  if (error === 'No price data for that date') return (
    <div className="dashboard-shell">
      <section className="welcome-row"><div><p className="eyebrow">DAILY MARKET BRIEF</p><h1>Market overview</h1><p className="welcome-copy">Your dashboard is ready when price history is imported.</p></div></section>
      <section className="empty-state"><span className="empty-icon">▤</span><h3>No imported price data yet</h3><p>Import your stock CSV to populate this dashboard with the symbols, prices, and daily signals from your file.</p><p className="import-hint">Place the CSV at <strong>data/raw/stocks.csv</strong>, then run the importer.</p><button className="retry-button" onClick={() => { setError(''); getBrief().then(setBrief).catch((e: Error) => setError(e.message)); }}>Check again</button></section>
    </div>
  );

  if (error) return <section className="notice notice-error" role="alert"><strong>We couldn’t load market data.</strong><span>{error}</span><button onClick={() => { setError(''); getBrief().then(setBrief).catch((e: Error) => setError(e.message)); }}>Try again</button></section>;
  if (!brief) return <section className="loading-panel" role="status"><span className="loading-dot" /> Loading your imported market data…</section>;

  const breadthTotal = brief.up + brief.down + flat;
  const upShare = breadthTotal ? (brief.up / breadthTotal) * 100 : 0;
  const downShare = breadthTotal ? (brief.down / breadthTotal) * 100 : 0;
  const filterOptions = [
    { key: 'all', label: 'All stocks', count: brief.total },
    { key: 'flagged', label: 'With signals', count: flagged },
    { key: 'movers', label: 'Moving today', count: brief.up + brief.down },
  ] as const;

  return (
    <div className="dashboard-shell">
      <section className="welcome-row">
        <div>
          <p className="eyebrow"><span className="live-dot" /> DAILY MARKET BRIEF</p>
          <h1>Market overview</h1>
          <p className="welcome-copy">A clear read on the stocks in your imported data.</p>
        </div>
        <div className="date-chip"><span className="date-chip-icon">◷</span><span><small>Latest session</small><strong>{brief.dateText}</strong></span></div>
      </section>

      <section className="metric-grid" aria-label="Market summary">
        <article className="metric-card metric-primary"><span className="metric-icon">▦</span><p>Imported stocks</p><strong>{brief.total}</strong><small>Symbols in your dataset</small></article>
        <article className="metric-card"><span className="metric-icon metric-up-icon">↗</span><p>Advancing</p><strong>{brief.up}</strong><small>Higher than previous close</small></article>
        <article className="metric-card"><span className="metric-icon metric-down-icon">↘</span><p>Declining</p><strong>{brief.down}</strong><small>Lower than previous close</small></article>
        <article className="metric-card"><span className="metric-icon metric-signal-icon">✳</span><p>Signals today</p><strong>{flagged}</strong><small>Rule-based notable activity</small></article>
      </section>

      <section className="overview-panel" aria-label="Market breadth">
        <div className="panel-heading"><div><p className="eyebrow">SESSION SNAPSHOT</p><h2>Market breadth</h2></div><span className="snapshot-date">{brief.dateText}</span></div>
        <div className="breadth-bar" aria-label={`${brief.up} advancing, ${brief.down} declining, ${flat} unchanged`}>
          <span className="breadth-up" style={{ width: `${upShare}%` }} />
          <span className="breadth-down" style={{ width: `${downShare}%` }} />
          <span className="breadth-flat" style={{ width: `${breadthTotal ? (flat / breadthTotal) * 100 : 0}%` }} />
        </div>
        <div className="breadth-legend"><span><i className="legend-dot legend-up" />Advancing <strong>{brief.up}</strong></span><span><i className="legend-dot legend-down" />Declining <strong>{brief.down}</strong></span><span><i className="legend-dot legend-flat" />Unchanged <strong>{flat}</strong></span><span className="breadth-total">{breadthTotal} with price data</span></div>
      </section>

      <section className="stocks-section">
        <div className="stocks-heading"><div><p className="eyebrow">YOUR CSV DATA</p><h2>Stock performance <span>{brief.total}</span></h2></div><Link href="/watchlist" className="manage-link">Manage watchlist <span aria-hidden="true">↗</span></Link></div>
        <div className="stock-toolbar">
          <div className="filter-tabs" role="group" aria-label="Filter stocks">
            {filterOptions.map((option) => <button key={option.key} className={filter === option.key ? 'filter-tab is-active' : 'filter-tab'} onClick={() => setFilter(option.key)} aria-pressed={filter === option.key}>{option.label}<span>{option.count}</span></button>)}
          </div>
          <label className="search-box"><span aria-hidden="true">⌕</span><span className="sr-only">Search stocks</span><input value={search} onChange={(event) => setSearch(event.target.value)} placeholder="Search stocks" /></label>
        </div>
        {brief.cards.length === 0 ? (
          <div className="empty-state"><span className="empty-icon">▤</span><h3>No imported prices yet</h3><p>Import a CSV with daily stock prices and your symbols will appear here automatically.</p></div>
        ) : visibleCards.length === 0 ? (
          <div className="empty-state compact-empty"><h3>No matching stocks</h3><p>Try another search or filter.</p></div>
        ) : (
          <div className="stock-grid">{visibleCards.map((card) => <BriefCard key={card.symbol} card={card} />)}</div>
        )}
      </section>
      <p className="data-footnote">Calculated from imported daily prices · Signals describe historical price and volume only.</p>
    </div>
  );
}
