import type { Departure, Filter } from './types';

export type Source = 'LIVE' | 'MOCK' | 'NONE';

const METRO_COLORS: Record<string, string> = {
  A: '#009A44', B: '#FFD100', C: '#E3001B', D: '#009FE3', E: '#1D2088',
};

const fmt = (d: Date) => d.toLocaleTimeString('nl-NL', { hour: '2-digit', minute: '2-digit' });

function Badge({ d }: { d: Departure }) {
  const bg = d.mode === 'METRO' ? METRO_COLORS[d.line.toUpperCase()] ?? '#808080'
    : d.mode === 'TRAM' ? '#009A44' : '#404040';
  const fg = bg === '#FFD100' ? '#000' : '#fff';
  return (
    <span className={`badge badge-${d.mode.toLowerCase()}`} style={{ background: bg, color: fg }}
      title={d.mode}>
      {d.line}
    </span>
  );
}

interface Props {
  deps: Departure[];
  filter: Filter;
  walk: number;
  now: number;
  source: Source;
  note: string;
  scanlines: boolean;
  loading: boolean;
}

export default function Board({ deps, filter, walk, now, source, note, scanlines, loading }: Props) {
  const rows = deps
    .filter((d) => filter === 'ALL' || d.mode === filter)
    .map((d) => ({ d, diff: d.expected.getTime() - now }))
    .filter((r) => r.diff > -60000)
    .slice(0, 14);

  return (
    <section className={`led${scanlines ? ' scan' : ''}`} aria-label="Departures" aria-busy={loading}>
      {source === 'MOCK' && (
        <p className="led-banner">DEMO DATA: {note || 'API UNREACHABLE'}</p>
      )}
      <div className="led-head" aria-hidden="true">
        <span>LINE</span><span>DESTINATION</span><span>IN</span>
      </div>
      {rows.length === 0 && (
        <p className="led-empty">
          {source === 'NONE' ? 'CONNECTING...' : filter === 'ALL' ? 'NO DEPARTURES REPORTED' : `NO ${filter} DEPARTURES`}
        </p>
      )}
      <ol className="led-rows">
        {rows.map(({ d, diff }) => {
          const mins = Math.floor(diff / 60000);
          const slack = diff / 60000 - walk;
          const state = d.cancelled ? 'cancel' : slack >= 3 ? 'go' : slack >= 0 ? 'leave' : 'sprint';
          const label = d.cancelled ? 'CANC' : mins < 1 ? 'DUE' : `${mins} min`;
          const hint = d.cancelled ? '' : state === 'go' ? 'OK' : state === 'leave' ? 'LEAVE NOW' : 'RUN!';
          const delay = Math.round((d.expected.getTime() - d.scheduled.getTime()) / 60000);
          return (
            <li key={d.id} className={`row ${d.cancelled ? 'is-cancel' : ''}`}>
              <Badge d={d} />
              <span className="dest">
                <span className="dest-name">{d.dest}</span>
                <span className="times">
                  SCH {fmt(d.scheduled)}{' '}
                  <span className={delay > 0 ? 'late' : ''}>EXP {fmt(d.expected)}{delay > 0 ? ` +${delay}` : ''}</span>
                </span>
              </span>
              <span className={`eta eta-${state}`}>
                <span className="eta-num">{label}</span>
                {hint && <span className="eta-hint">{hint}</span>}
              </span>
            </li>
          );
        })}
      </ol>
    </section>
  );
}
