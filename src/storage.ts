import type { Stop } from './types';

const STOPS_KEY = 'ret95.stops.v1';
const CRT_KEY = 'ret95.crt.v1';

// TimingPointCodes verified against OVapi. Each platform/direction has its own code,
// so a station lists several. A wrong code shows "UNKNOWN STOP CODE" and demo data.
export const DEFAULT_STOPS: Stop[] = [
  // Metro D/E (both directions) + tram platforms B and C
  { id: 'centraal', name: 'Rotterdam Centraal', code: '31008000,31008001,31008700,31001016,31001039', walk: 5 },
  // Metro A/B/C and D/E (both directions) + tram
  { id: 'beurs', name: 'Beurs', code: '31008004,31008005,31008138,31008139,31001162,31001197', walk: 4 },
  { id: 'blaak', name: 'Blaak', code: '31008134,31008137', walk: 3 },
  { id: 'eendracht', name: 'Eendrachtsplein', code: '31008140,31008141', walk: 6 },
];

// Codes shipped in an earlier version that never existed in OVapi.
const LEGACY_CODES: Record<string, string> = {
  '31001010': DEFAULT_STOPS[0].code,
  '32001400': DEFAULT_STOPS[1].code,
  '32001260': DEFAULT_STOPS[2].code,
  '32001790': DEFAULT_STOPS[3].code,
};

export const CODES_RE = /^\d{8}(,\d{8})*$/;

/** Normalise user input like "31008000, 31008001" into "31008000,31008001". */
export function cleanCodes(input: string): string {
  return input.split(/[,;\s]+/).map((c) => c.replace(/\D/g, '')).filter(Boolean).join(',');
}

export const uid = () => Date.now().toString(36) + Math.random().toString(36).slice(2, 6);

export function loadStops(): Stop[] {
  try {
    const raw = localStorage.getItem(STOPS_KEY);
    if (!raw) return DEFAULT_STOPS;
    const list = JSON.parse(raw) as Stop[];
    const ok = Array.isArray(list) && list.length > 0 &&
      list.every((s) => typeof s.id === 'string' && typeof s.code === 'string' && CODES_RE.test(s.code) && Number.isFinite(s.walk));
    if (!ok) return DEFAULT_STOPS;
    return list.map((s) => (LEGACY_CODES[s.code] ? { ...s, code: LEGACY_CODES[s.code] } : s));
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
