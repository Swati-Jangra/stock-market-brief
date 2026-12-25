import type { Card } from '../types';

const TONES = {
  CRITICAL: 'signal-critical', CAUTION: 'signal-caution', INFO: 'signal-info',
};
const COLOURS = { up: 'price-up', down: 'price-down', flat: 'price-flat' };

export function BriefCard({ card }: { card: Card }) {
  const direction = card.direction ?? 'flat';
  const movement = direction === 'up' ? '↗' : direction === 'down' ? '↘' : '→';

  return (
    <article className={`stock-card ${card.status !== 'OK' ? 'stock-card-incomplete' : ''}`}>
      <div className="stock-card-top">
        <div className="company-mark" aria-hidden="true">{card.symbol.slice(0, 1)}</div>
        <div className="company-details"><h3>{card.name}</h3><p>{card.symbol}<span>·</span>{card.sector}</p></div>
        <span className={`direction-icon ${COLOURS[direction]}`} aria-label={direction}>{movement}</span>
      </div>
      <div className="price-row">
        <div><p className="data-label">LAST CLOSE</p><strong className="closing-price">{card.closeText ?? '—'}</strong></div>
        {card.status === 'OK' && <span className={`change-pill ${COLOURS[direction]}`}>{card.dayChangeText}</span>}
      </div>
      {card.flags.length > 0 && <ul className="signal-list" aria-label="Signals">{card.flags.map((flag) => <li key={flag.type} className={TONES[flag.level]}><span aria-hidden="true">✳</span>{flag.label}<span className="signal-level">{flag.level === 'CRITICAL' ? 'Critical' : flag.level === 'CAUTION' ? 'Caution' : 'Info'}</span></li>)}</ul>}
      {card.status === 'OK' ? (
        <div className="range-block">
          <div className="range-heading"><span>20-session close range</span><span>Volume <strong>{card.volumeRatioText ? `${card.volumeRatioText}× avg` : '—'}</strong></span></div>
          <div className="range-track"><span /></div>
          <div className="range-values"><span>Low <strong>{card.previous20LowText}</strong></span><span>High <strong>{card.previous20HighText}</strong></span></div>
        </div>
      ) : (
        <div className="history-note"><span aria-hidden="true">ⓘ</span>{card.status === 'NO_DATA_FOR_DATE' ? 'No price recorded for this session.' : 'More sessions needed for 20-day signals.'}</div>
      )}
      <p className="card-summary">{card.sentence}</p>
    </article>
  );
}
