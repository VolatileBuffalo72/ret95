import type { Departure, Mode } from './types';

// Proxied by netlify.toml (production) and vite.config.ts (dev) to http://v0.ovapi.nl
const BASE = '/ovapi';
const TIMEOUT_MS = 8000;

interface RawPass {
  LinePublicNumber?: string;
  DestinationName50?: string;
  TargetDepartureTime?: string;
  ExpectedDepartureTime?: string;
  TransportType?: string;
  TripStopStatus?: string;
}
interface RawStop { Passes?: Record<string, RawPass> }

// OVapi sends local Dutch time without a zone suffix, so read it as device-local time.
function parseLocal(s?: string): Date | null {
  const m = s?.match(/^(\d{4})-(\d\d)-(\d\d)T(\d\d):(\d\d):(\d\d)/);
  return m ? new Date(+m[1], +m[2] - 1, +m[3], +m[4], +m[5], +m[6]) : null;
}

function toMode(t?: string): Mode {
  const u = (t ?? '').toUpperCase();
  return u === 'METRO' ? 'METRO' : u === 'TRAM' ? 'TRAM' : 'BUS';
}

export async function fetchDepartures(code: string, outer: AbortSignal): Promise<Departure[]> {
  const inner = new AbortController();
  const onAbort = () => inner.abort();
  outer.addEventListener('abort', onAbort);
  let timedOut = false;
  const timer = setTimeout(() => { timedOut = true; inner.abort(); }, TIMEOUT_MS);
  try {
    const res = await fetch(`${BASE}/tpc/${code}`, { signal: inner.signal, cache: 'no-store' });
    // OVapi answers 404 with [] when none of the requested codes exist.
    if (res.status === 404) throw new Error('UNKNOWN STOP CODE');
    if (!res.ok) throw new Error(`API ERROR ${res.status}`);
    const json = (await res.json()) as Record<string, RawStop>;
    const entries = Object.values(json ?? {});
    if (entries.length === 0) throw new Error('UNKNOWN STOP CODE');
    const out: Departure[] = [];
    const seen = new Set<string>();
    // A stop can list several codes (one per platform/direction); merge their passes.
    for (const [id, p] of entries.flatMap((e) => Object.entries(e.Passes ?? {}))) {
      if (seen.has(id)) continue;
      seen.add(id);
      if (p.TripStopStatus === 'PASSED') continue;
      const scheduled = parseLocal(p.TargetDepartureTime);
      const expected = parseLocal(p.ExpectedDepartureTime) ?? scheduled;
      if (!scheduled || !expected) continue;
      out.push({
        id,
        line: p.LinePublicNumber ?? '?',
        mode: toMode(p.TransportType),
        dest: p.DestinationName50 ?? 'UNKNOWN',
        scheduled,
        expected,
        cancelled: p.TripStopStatus === 'CANCEL',
      });
    }
    return out.sort((a, b) => a.expected.getTime() - b.expected.getTime());
  } catch (e) {
    if (outer.aborted) throw e;
    if (timedOut) throw new Error('TIMEOUT AFTER 8s');
    if (e instanceof TypeError) throw new Error('NETWORK UNREACHABLE');
    throw e;
  } finally {
    clearTimeout(timer);
    outer.removeEventListener('abort', onAbort);
  }
}
