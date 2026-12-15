import { useCallback, useEffect, useRef, useState, type ReactNode } from 'react';
import type { Departure, Filter, Stop } from './types';
import { fetchDepartures } from './api';
import { mockDepartures } from './mock';
import { loadStops, saveStops } from './storage';
import Board, { type Source } from './Board';
import Settings from './Settings';

const REFRESH_MS = 30000;
const FILTERS: Filter[] = ['ALL', 'METRO', 'TRAM', 'BUS'];

interface Props {
  switcher: ReactNode;
  crt: boolean;
  onToggleCrt: () => void;
}

export default function Rotterdam({ switcher, crt, onToggleCrt }: Props) {
  const [stops, setStops] = useState<Stop[]>(loadStops);
  const [activeId, setActiveId] = useState(() => loadStops()[0].id);
  const [filter, setFilter] = useState<Filter>('ALL');
  const [deps, setDeps] = useState<Departure[]>([]);
  const [source, setSource] = useState<Source>('NONE');
  const [loading, setLoading] = useState(false);
  const [note, setNote] = useState('');
  const [last, setLast] = useState<Date | null>(null);
  const [now, setNow] = useState(Date.now());
  const [editing, setEditing] = useState(false);
  const ctl = useRef<AbortController | null>(null);

  const active = stops.find((s) => s.id === activeId) ?? stops[0];
  const code = active.code;

  const sync = useCallback(async () => {
    ctl.current?.abort();
    const c = new AbortController();
    ctl.current = c;
    setLoading(true);
    try {
      const [list] = await Promise.all([
        fetchDepartures(code, c.signal),
        new Promise((r) => setTimeout(r, 700)), // keep the progress bar visible
      ]);
      if (c.signal.aborted) return;
      setDeps(list); setSource('LIVE'); setNote('');
    } catch (e) {
      if (c.signal.aborted) return;
      setDeps(mockDepartures(code)); setSource('MOCK');
      setNote(e instanceof Error ? e.message : 'API UNREACHABLE');
    } finally {
      if (ctl.current === c) { setLoading(false); setLast(new Date()); }
    }
  }, [code]);

  useEffect(() => {
    sync();
    const t = setInterval(sync, REFRESH_MS);
    const vis = () => { if (document.visibilityState === 'visible') sync(); };
    document.addEventListener('visibilitychange', vis);
    return () => { clearInterval(t); document.removeEventListener('visibilitychange', vis); ctl.current?.abort(); };
  }, [sync]);

  useEffect(() => {
    const t = setInterval(() => setNow(Date.now()), 1000);
    return () => clearInterval(t);
  }, []);

  const pick = (id: string) => {
    if (id === active.id) return;
    setActiveId(id); setDeps([]); setSource('NONE'); setNote('');
  };

  const onSave = (list: Stop[]) => {
    setStops(list); saveStops(list);
    if (!list.some((s) => s.id === activeId)) { setActiveId(list[0].id); setDeps([]); setSource('NONE'); }
    setEditing(false);
  };

  const clock = new Date(now).toLocaleTimeString('nl-NL');

  return (
    <div className="win app">
      <div className="titlebar">
        <span>RET Monitor 95</span>
        <span className="clock">{clock}</span>
      </div>

      <div className="toolbar">
        {switcher}
        <button className="btn" onClick={sync} disabled={loading}>{loading ? 'Syncing...' : 'SYNC NOW'}</button>
        <button className="btn" onClick={() => setEditing(true)}>Edit Stops</button>
        <label className="check">
          <input type="checkbox" checked={crt} onChange={onToggleCrt} />
          <span>CRT</span>
        </label>
      </div>

      <div className="tabs" role="tablist" aria-label="Stops">
        {stops.map((s) => (
          <button key={s.id} role="tab" aria-selected={s.id === active.id}
            className={`tab${s.id === active.id ? ' on' : ''}`} onClick={() => pick(s.id)}>
            {s.name}
          </button>
        ))}
      </div>

      <div className="panel">
        <div className="modes" role="group" aria-label="Filter by mode">
          {FILTERS.map((f) => (
            <button key={f} className={`btn mode${filter === f ? ' pressed' : ''}`}
              aria-pressed={filter === f} onClick={() => setFilter(f)}>{f}</button>
          ))}
        </div>

        <div className={`progress inset${loading ? ' busy' : ''}`} role="progressbar"
          aria-label="Sync progress" aria-hidden={!loading}>
          <div className="progress-fill" />
        </div>

        <Board deps={deps} filter={filter} walk={active.walk} now={now}
          source={source} note={note} scanlines={crt} loading={loading} />
      </div>

      <div className="statusbar">
        <span className="cell inset">{source === 'LIVE' ? 'LIVE' : source === 'MOCK' ? 'DEMO' : '...'}</span>
        <span className="cell inset grow">{last ? `Synced ${last.toLocaleTimeString('nl-NL')}` : 'Not synced'}</span>
        <span className="cell inset">Walk {active.walk} min</span>
      </div>

      {editing && <Settings stops={stops} onSave={onSave} onClose={() => setEditing(false)} />}
    </div>
  );
}
