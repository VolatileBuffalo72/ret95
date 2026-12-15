import { useCallback, useEffect, useRef, useState, type ReactNode } from 'react';
import PlaceInput from './PlaceInput';
import { fiClock, fiParts, fiTime, loadLast, loadTrips, planTrip, saveLast, saveTrips,
  type Itinerary, type Leg, type Place, type Trip } from './oulu';
import { uid } from './storage';

const REFRESH_MS = 60000;

interface Props {
  switcher: ReactNode;
  crt: boolean;
  onToggleCrt: () => void;
}

const mins = (s: number) => Math.max(1, Math.round(s / 60));
const same = (a: Place | null, b: Place | null) => !!a && !!b && a.lat === b.lat && a.lon === b.lon;
const tripName = (t: Trip) => `${t.from.name} > ${t.to.name}`;

function firstRide(it: Itinerary): Leg | undefined {
  return it.legs.find((l) => l.mode !== 'WALK');
}

function LegLine({ l }: { l: Leg }) {
  if (l.mode === 'WALK') {
    return (
      <li className="leg leg-walk">
        <span className="leg-time">{fiTime(l.expected)}</span>
        <span className="leg-badge walk">WALK</span>
        <span className="leg-text">{mins(l.duration)} min, {l.distance} m to {l.to === 'Destination' ? 'destination' : l.to}</span>
      </li>
    );
  }
  const late = Math.round((new Date(l.expected).getTime() - new Date(l.scheduled).getTime()) / 60000);
  return (
    <li className={`leg${l.cancelled ? ' is-cancel' : ''}`}>
      <span className="leg-time">{fiTime(l.expected)}</span>
      <span className="leg-badge">{l.line ?? l.mode}</span>
      <span className="leg-text">
        {l.from}{l.fromCode ? ` (${l.fromCode})` : ''} &gt; {l.to}{l.toCode ? ` (${l.toCode})` : ''}
        <span className="leg-sub">
          {l.headsign ? `to ${l.headsign}, ` : ''}arr {fiTime(l.arrive)}
          {l.cancelled ? ' CANCELLED' : l.realtime ? (late > 0 ? ` LIVE +${late}` : ' LIVE') : ''}
        </span>
      </span>
    </li>
  );
}

export default function Oulu({ switcher, crt, onToggleCrt }: Props) {
  const last = useRef(loadLast()).current;
  const [from, setFrom] = useState<Place | null>(last.from);
  const [to, setTo] = useState<Place | null>(last.to);
  const [trips, setTrips] = useState<Trip[]>(loadTrips);
  const [mode, setMode] = useState<'now' | 'at'>('now');
  const [when, setWhen] = useState(() => fiParts(Date.now()));
  const [list, setList] = useState<Itinerary[]>([]);
  const [query, setQuery] = useState<{ from: Place; to: Place; at: { date: string; time: string } | null } | null>(null);
  const [loading, setLoading] = useState(false);
  const [err, setErr] = useState('');
  const [notice, setNotice] = useState<string | null>(null);
  const [synced, setSynced] = useState<Date | null>(null);
  const [open, setOpen] = useState<string | null>(null);
  const [now, setNow] = useState(Date.now());
  const ctl = useRef<AbortController | null>(null);

  useEffect(() => { saveLast(from, to); }, [from, to]);
  useEffect(() => {
    const t = setInterval(() => setNow(Date.now()), 1000);
    return () => clearInterval(t);
  }, []);

  // kind: 'new' search, 'refresh' (silent, keeps results on error) or 'more' (append later buses)
  const run = useCallback(async (q: NonNullable<typeof query>, kind: 'new' | 'refresh' | 'more' = 'new') => {
    const append = kind === 'more';
    ctl.current?.abort();
    const c = new AbortController();
    ctl.current = c;
    setLoading(true); setErr('');
    try {
      const { itineraries: res, notice: why } = await planTrip(q.from, q.to, q.at, c.signal);
      if (c.signal.aborted) return;
      if (!append) setNotice(why);
      setList((prev) => {
        if (!append) return res;
        const seen = new Set(prev.map((i) => i.start + i.legs.map((l) => l.line).join()));
        return [...prev, ...res.filter((i) => !seen.has(i.start + i.legs.map((l) => l.line).join()))];
      });
      if (kind === 'new') setOpen(null);
      setSynced(new Date());
    } catch (e) {
      if (c.signal.aborted) return;
      if (kind === 'new') setList([]);
      setErr(e instanceof Error ? e.message : 'ROUTING FAILED');
    } finally {
      if (ctl.current === c) setLoading(false);
    }
  }, []);

  // Keep "leave now" results fresh so live delays show up.
  useEffect(() => {
    if (!query || query.at) return;
    const t = setInterval(() => run(query, 'refresh'), REFRESH_MS);
    return () => clearInterval(t);
  }, [query, run]);
  useEffect(() => () => ctl.current?.abort(), []);

  const find = () => {
    const f = from, t = to;
    if (!f || !t) { setErr('PICK A START AND A DESTINATION'); return; }
    if (same(f, t)) { setErr('START AND DESTINATION ARE THE SAME'); return; }
    const q = { from: f, to: t, at: mode === 'at' ? when : null };
    setQuery(q);
    run(q);
  };

  const later = () => {
    if (!query || list.length === 0) return;
    const lastStart = new Date(list[list.length - 1].start).getTime() + 60000;
    run({ ...query, at: fiParts(lastStart) }, 'more');
  };

  const swap = () => { setFrom(to); setTo(from); };

  const saveTrip = () => {
    if (!from || !to || same(from, to)) { setErr('PICK A START AND A DESTINATION TO SAVE'); return; }
    if (trips.some((t) => same(t.from, from) && same(t.to, to))) { setErr('TRIP ALREADY SAVED'); return; }
    const next = [...trips, { id: uid(), from, to }];
    setTrips(next); saveTrips(next);
  };

  const removeTrip = (id: string) => {
    const next = trips.filter((t) => t.id !== id);
    setTrips(next); saveTrips(next);
  };

  const openTrip = (t: Trip) => {
    setFrom(t.from); setTo(t.to); setMode('now');
    const q = { from: t.from, to: t.to, at: null };
    setQuery(q); run(q);
  };

  const activeTrip = trips.find((t) => same(t.from, from) && same(t.to, to));
  const anyLive = list.some((i) => i.legs.some((l) => l.realtime));
  const nlTime = new Date(now).toLocaleTimeString('nl-NL', { timeZone: 'Europe/Amsterdam', hour: '2-digit', minute: '2-digit' });

  return (
    <div className="win app">
      <div className="titlebar">
        <span>OSL Planner 95</span>
        <span className="clock" title="Finnish time (Oulu)">{fiClock(now)} <small>FI</small></span>
      </div>

      <div className="toolbar">
        {switcher}
        <label className="check">
          <input type="checkbox" checked={crt} onChange={onToggleCrt} />
          <span>CRT</span>
        </label>
      </div>

      {trips.length > 0 && (
        <div className="tabs" role="tablist" aria-label="Saved trips">
          {trips.map((t) => (
            <button key={t.id} role="tab" aria-selected={t.id === activeTrip?.id}
              className={`tab${t.id === activeTrip?.id ? ' on' : ''}`} onClick={() => openTrip(t)}>
              {tripName(t)}
            </button>
          ))}
        </div>
      )}

      <div className="panel">
        <form className="plan inset" onSubmit={(e) => { e.preventDefault(); find(); }}>
          <PlaceInput label="From" value={from} onChange={setFrom} placeholder="Stop, address or place" gps />
          <div className="swap-row">
            <button type="button" className="btn" onClick={swap} aria-label="Swap start and destination">SWAP ^v</button>
          </div>
          <PlaceInput label="To" value={to} onChange={setTo} placeholder="e.g. Yliopisto, Rotuaari" />

          <fieldset className="when">
            <legend>Depart (Finnish time)</legend>
            <label className="radio"><input type="radio" name="when" checked={mode === 'now'}
              onChange={() => setMode('now')} /> Now</label>
            <label className="radio"><input type="radio" name="when" checked={mode === 'at'}
              onChange={() => { setMode('at'); setWhen(fiParts(Date.now())); }} /> At</label>
            {mode === 'at' && (
              <>
                <input type="date" aria-label="Date" value={when.date} required
                  onChange={(e) => setWhen((w) => ({ ...w, date: e.target.value }))} />
                <input type="time" aria-label="Time" value={when.time} required
                  onChange={(e) => setWhen((w) => ({ ...w, time: e.target.value }))} />
              </>
            )}
          </fieldset>

          <div className="plan-actions">
            <button type="submit" className="btn primary" disabled={loading}>{loading ? 'Searching...' : 'FIND BUSES'}</button>
            {activeTrip
              ? <button type="button" className="btn" onClick={() => removeTrip(activeTrip.id)}>Unsave trip</button>
              : <button type="button" className="btn" onClick={saveTrip}>Save trip</button>}
          </div>
        </form>

        <div className={`progress inset${loading ? ' busy' : ''}`} role="progressbar"
          aria-label="Search progress" aria-hidden={!loading}>
          <div className="progress-fill" />
        </div>

        <section className={`led${crt ? ' scan' : ''}`} aria-label="Bus connections" aria-busy={loading}>
          {err && <p className="led-banner">{err}</p>}
          {!err && notice && list.length > 0 && <p className="led-note">{notice}</p>}
          <div className="led-head trip-head" aria-hidden="true">
            <span>LEAVE</span><span>BUS / ROUTE</span><span>IN</span>
          </div>
          {list.length === 0 && !loading && (
            <p className="led-empty">{query ? (err ? 'NO RESULTS' : notice ?? 'NO CONNECTIONS FOUND') : 'PICK FROM + TO'}</p>
          )}
          <ol className="led-rows">
            {list.filter((it) => new Date(it.end).getTime() > now).map((it) => {
              const ride = firstRide(it);
              const diff = new Date(it.start).getTime() - now;
              const m = Math.floor(diff / 60000);
              const state = ride?.cancelled ? 'cancel' : m >= 3 ? 'go' : m >= 0 ? 'leave' : 'sprint';
              const label = ride?.cancelled ? 'CANC' : diff < -60000 ? 'GONE' : m < 1 ? 'NOW' : m >= 100 ? `${Math.floor(m / 60)}h` : `${m} min`;
              const lines = it.legs.filter((l) => l.mode !== 'WALK');
              const k = it.start + lines.map((l) => l.line).join();
              const isOpen = open === k;
              return (
                <li key={k} className={`trip${ride?.cancelled ? ' is-cancel' : ''}`}>
                  <button type="button" className="trip-row" aria-expanded={isOpen} onClick={() => setOpen(isOpen ? null : k)}>
                    <span className="trip-leave">{fiTime(it.start)}</span>
                    <span className="dest">
                      <span className="trip-lines">
                        {lines.length === 0 ? <span className="leg-badge walk">WALK</span>
                          : lines.map((l, j) => <span key={j} className="leg-badge">{l.line ?? l.mode}</span>)}
                        {ride?.realtime && <span className="live-dot" title="Live position data">LIVE</span>}
                      </span>
                      <span className="times">
                        {ride ? `${fiTime(ride.expected)} at ${ride.from}` : 'Walk only'} | arr {fiTime(it.end)} | {mins(it.duration)} min
                        {it.transfers > 0 ? ` | ${it.transfers} change${it.transfers > 1 ? 's' : ''}` : ''}
                      </span>
                    </span>
                    <span className={`eta eta-${state}`}><span className="eta-num">{label}</span></span>
                  </button>
                  {isOpen && <ol className="legs">{it.legs.map((l, k) => <LegLine key={k} l={l} />)}</ol>}
                </li>
              );
            })}
          </ol>
          {list.length > 0 && (
            <button type="button" className="btn later" onClick={later} disabled={loading}>LATER &gt;&gt;</button>
          )}
        </section>
      </div>

      <div className="statusbar">
        <span className="cell inset">{list.length ? (anyLive ? 'LIVE' : 'TIMETABLE') : '...'}</span>
        <span className="cell inset grow">{synced ? `Synced ${fiTime(synced)} FI` : 'Digitransit / OSL'}</span>
        <span className="cell inset" title="Finland is one hour ahead of the Netherlands">FI = NL {nlTime} +1h</span>
      </div>
    </div>
  );
}
