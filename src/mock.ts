import type { Departure, Mode } from './types';

const T: { l: string; m: Mode; d: string }[] = [
  { l: 'A', m: 'METRO', d: 'Binnenhof' },
  { l: 'B', m: 'METRO', d: 'Nesselande' },
  { l: 'C', m: 'METRO', d: 'De Terp' },
  { l: 'D', m: 'METRO', d: 'De Akkers' },
  { l: 'E', m: 'METRO', d: 'Den Haag Centraal' },
  { l: '21', m: 'TRAM', d: 'Woudestein' },
  { l: '24', m: 'TRAM', d: 'Schiedam Woudhoek' },
  { l: '32', m: 'BUS', d: 'Station Zuid' },
  { l: '47', m: 'BUS', d: 'Noordereiland' },
  { l: 'B', m: 'METRO', d: 'Hoek van Holland Strand' },
  { l: '21', m: 'TRAM', d: 'Station Blaak' },
  { l: '32', m: 'BUS', d: 'Overschie' },
];
const OFFSETS = [0.4, 2, 3, 5, 6, 8, 10, 12, 15, 18, 22, 27];

// Deterministic per stop code, so each tab looks different but stable.
export function mockDepartures(code: string): Departure[] {
  const seed = [...code].reduce((a, c) => a + c.charCodeAt(0), 0);
  const base = Date.now();
  return OFFSETS.map((o, i) => {
    const t = T[(i + seed) % T.length];
    const scheduled = new Date(base + (o + (seed % 3) * 0.5) * 60000);
    const delay = (i + seed) % 4 === 0 ? 60000 : 0;
    return {
      id: `mock-${code}-${i}`,
      line: t.l,
      mode: t.m,
      dest: t.d,
      scheduled,
      expected: new Date(scheduled.getTime() + delay),
      cancelled: i === 7 && seed % 2 === 0,
    };
  });
}
