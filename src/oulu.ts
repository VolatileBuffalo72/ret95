// Client for the Oulu planner function (netlify/functions/oulu.mts).

export const FI_TZ = 'Europe/Helsinki';

export interface Place {
  id: string;
  name: string;
  label: string;
  layer: string; // stop | station | venue | address | street | gps
  code: string | null; // OSL stop code for bus stops
  lat: number;
  lon: number;
}

export interface Leg {
  mode: string; // WALK | BUS | ...
  line: string | null;
  headsign: string | null;
  from: string;
  fromCode: string | null;
  to: string;
  toCode: string | null;
  scheduled: string;
  expected: string;
  arrive: string;
  realtime: boolean;
  cancelled: boolean;
  duration: number; // seconds
  distance: number; // metres
}

export interface Itinerary {
  start: string;
  end: string;
  duration: number;
  transfers: number;
  walk: number;
  legs: Leg[];
}

export interface Trip {
  id: string;
  from: Place;
  to: Place;
}

async function get<T>(path: string, signal: AbortSignal): Promise<T> {
  let res: Response;
  try {
    res = await fetch(path, { signal, cache: 'no-store' });
  } catch (e) {
    if (signal.aborted) throw e;
    throw new Error('NETWORK UNREACHABLE');
  }
  const body = (await res.json().catch(() => null)) as (T & { error?: string }) | null;
  if (!res.ok || !body) throw new Error(body?.error ?? `API ERROR ${res.status}`);
  return body;
}

export async function searchPlaces(text: string, signal: AbortSignal): Promise<Place[]> {
  const r = await get<{ places: Place[] }>(`/api/oulu/search?text=${encodeURIComponent(text)}`, signal);
  return r.places;
}

export async function planTrip(from: Place, to: Place, when: { date: string; time: string } | null,
  signal: AbortSignal): Promise<{ itineraries: Itinerary[]; notice: string | null }> {
  const q = new URLSearchParams({
    from: `${from.lat.toFixed(6)},${from.lon.toFixed(6)}`,
    to: `${to.lat.toFixed(6)},${to.lon.toFixed(6)}`,
  });
  if (when) { q.set('date', when.date); q.set('time', when.time); }
  const r = await get<{ itineraries: Itinerary[]; notice?: string | null }>(`/api/oulu/plan?${q}`, signal);
  return { itineraries: r.itineraries, notice: r.notice ?? null };
}

/** HH:MM in Finnish time (one hour ahead of the Netherlands). */
export const fiTime = (d: Date | string | number) =>
  new Date(d).toLocaleTimeString('en-GB', { timeZone: FI_TZ, hour: '2-digit', minute: '2-digit', hourCycle: 'h23' });

export const fiClock = (d: Date | number) =>
  new Date(d).toLocaleTimeString('en-GB', { timeZone: FI_TZ, hourCycle: 'h23' });

/** Date and time parts in Finnish time, for the date/time inputs and API requests. */
export function fiParts(d: Date | number): { date: string; time: string } {
  const p = new Intl.DateTimeFormat('en-CA', {
    timeZone: FI_TZ, year: 'numeric', month: '2-digit', day: '2-digit', hour: '2-digit', minute: '2-digit', hourCycle: 'h23',
  }).formatToParts(new Date(d));
  const v = (t: string) => p.find((x) => x.type === t)?.value ?? '00';
  return { date: `${v('year')}-${v('month')}-${v('day')}`, time: `${v('hour')}:${v('minute')}` };
}

// ---------- saved trips ----------
const TRIPS_KEY = 'ret95.oulu.trips.v1';
const LAST_KEY = 'ret95.oulu.last.v1';

const isPlace = (p: unknown): p is Place => {
  const x = p as Place;
  return !!x && typeof x.name === 'string' && Number.isFinite(x.lat) && Number.isFinite(x.lon);
};

export function loadTrips(): Trip[] {
  try {
    const list = JSON.parse(localStorage.getItem(TRIPS_KEY) ?? '[]') as Trip[];
    return Array.isArray(list) ? list.filter((t) => typeof t.id === 'string' && isPlace(t.from) && isPlace(t.to)) : [];
  } catch { return []; }
}

export function saveTrips(list: Trip[]): void {
  try { localStorage.setItem(TRIPS_KEY, JSON.stringify(list)); } catch { /* storage unavailable */ }
}

export function loadLast(): { from: Place | null; to: Place | null } {
  try {
    const v = JSON.parse(localStorage.getItem(LAST_KEY) ?? '{}') as { from?: unknown; to?: unknown };
    return { from: isPlace(v.from) ? v.from : null, to: isPlace(v.to) ? v.to : null };
  } catch { return { from: null, to: null }; }
}

export function saveLast(from: Place | null, to: Place | null): void {
  try { localStorage.setItem(LAST_KEY, JSON.stringify({ from, to })); } catch { /* storage unavailable */ }
}
