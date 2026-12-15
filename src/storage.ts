import type { Stop } from './types';

const STOPS_KEY = 'ret95.stops.v1';
const CRT_KEY = 'ret95.crt.v1';

// NOTE: verify these TimingPointCodes (open /ovapi/tpc/<code> on your deployed site).
// A wrong code shows "UNKNOWN STOP CODE" and demo data, never silent wrong data.
export const DEFAULT_STOPS: Stop[] = [
  { id: 'centraal', name: 'Rotterdam Centraal', code: '31001010', walk: 5 },
  { id: 'beurs', name: 'Beurs', code: '32001400', walk: 4 },
  { id: 'blaak', name: 'Blaak', code: '32001260', walk: 3 },
  { id: 'eendracht', name: 'Eendrachtsplein', code: '32001790', walk: 6 },
];

export const uid = () => Date.now().toString(36) + Math.random().toString(36).slice(2, 6);

export function loadStops(): Stop[] {
  try {
    const raw = localStorage.getItem(STOPS_KEY);
    if (!raw) return DEFAULT_STOPS;
    const list = JSON.parse(raw) as Stop[];
    const ok = Array.isArray(list) && list.length > 0 &&
      list.every((s) => typeof s.id === 'string' && /^\d{8}$/.test(s.code) && Number.isFinite(s.walk));
    return ok ? list : DEFAULT_STOPS;
  } catch {
    return DEFAULT_STOPS;
  }
}

export function saveStops(stops: Stop[]): void {
  try { localStorage.setItem(STOPS_KEY, JSON.stringify(stops)); } catch { /* storage unavailable */ }
}

export function loadCrt(): boolean {
  try { return localStorage.getItem(CRT_KEY) !== '0'; } catch { return true; }
}

export function saveCrt(on: boolean): void {
  try { localStorage.setItem(CRT_KEY, on ? '1' : '0'); } catch { /* storage unavailable */ }
}
