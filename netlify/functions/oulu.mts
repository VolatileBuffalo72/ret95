// Oulu (Finland) journey planner backed by Digitransit (Waltti region, OSL buses).
// Keeps the Digitransit subscription key on the server.
//   GET /api/oulu/search?text=rotuaari                 -> place / stop suggestions
//   GET /api/oulu/plan?from=lat,lon&to=lat,lon[&date=YYYY-MM-DD&time=HH:MM] -> itineraries

const GEOCODE = 'https://api.digitransit.fi/geocoding/v1/autocomplete';
const ROUTING = 'https://api.digitransit.fi/routing/v2/waltti/gtfs/v1';
const TZ = 'Europe/Helsinki';

// Oulu region bounding box and city centre (Rotuaari).
const BOX = { minLat: 64.7, maxLat: 65.5, minLon: 24.6, maxLon: 26.6 };
const FOCUS = { lat: 65.0121, lon: 25.4651 };

const PLAN_QUERY = `query($o: PlanCoordinateInput!, $d: PlanCoordinateInput!, $t: OffsetDateTime, $w: Duration) {
  planConnection(origin: {location: {coordinate: $o}}, destination: {location: {coordinate: $d}},
                 dateTime: {earliestDeparture: $t}, searchWindow: $w, first: 6) {
    routingErrors { code }
    edges { node {
      start end duration numberOfTransfers walkDistance
      legs {
        mode realTime realtimeState headsign duration distance
        start { scheduledTime estimated { time delay } }
        end { scheduledTime estimated { time delay } }
        from { name stop { code } }
        to { name stop { code } }
        route { shortName longName }
      }
    } }
  }
}`;

// Digitransit routing error codes -> short board messages.
const NOTICES: Record<string, string> = {
  NO_TRANSIT_CONNECTION: 'NO BUS CONNECTION BETWEEN THESE PLACES',
  NO_TRANSIT_CONNECTION_IN_SEARCH_WINDOW: 'NO BUSES IN THE NEXT 12 HOURS',
  OUTSIDE_SERVICE_PERIOD: 'DATE OUTSIDE THE OSL TIMETABLE PERIOD',
  OUTSIDE_BOUNDS: 'PLACE IS OUTSIDE THE OULU AREA',
  LOCATION_NOT_FOUND: 'START OR DESTINATION NOT REACHABLE ON FOOT',
  NO_STOPS_IN_RANGE: 'NO BUS STOPS NEAR START OR DESTINATION',
  WALKING_BETTER_THAN_TRANSIT: 'CLOSE ENOUGH TO WALK',
  WIDENED: 'NO BUSES IN THE NEXT HOUR, SHOWING THE NEXT ONES',
};

interface RawLeg {
  mode: string;
  realTime: boolean;
  realtimeState: string | null;
  headsign: string | null;
  duration: number;
  distance: number;
  start: { scheduledTime: string; estimated: { time: string; delay: string } | null };
  end: { scheduledTime: string; estimated: { time: string; delay: string } | null };
  from: { name: string; stop: { code: string | null } | null };
  to: { name: string; stop: { code: string | null } | null };
  route: { shortName: string | null; longName: string | null } | null;
}
interface RawItinerary {
  start: string; end: string; duration: number; numberOfTransfers: number; walkDistance: number; legs: RawLeg[];
}

const json = (body: unknown, status = 200, maxAge = 0) =>
  new Response(JSON.stringify(body), {
    status,
    headers: {
      'Content-Type': 'application/json; charset=utf-8',
      'Cache-Control': maxAge ? `public, max-age=${maxAge}` : 'no-store',
    },
  });

const fail = (message: string, status: number) => json({ error: message }, status);

function parseCoord(v: string | null) {
  const m = v?.match(/^(-?\d+(?:\.\d+)?),(-?\d+(?:\.\d+)?)$/);
  if (!m) return null;
  const latitude = Number(m[1]);
  const longitude = Number(m[2]);
  if (latitude < BOX.minLat || latitude > BOX.maxLat || longitude < BOX.minLon || longitude > BOX.maxLon) return null;
  return { latitude, longitude };
}

/** "2026-12-16" + "08:00" in Finnish local time -> "2026-12-16T08:00:00+02:00" (handles summer time). */
function helsinkiDateTime(date: string, time: string): string | null {
  if (!/^\d{4}-\d\d-\d\d$/.test(date) || !/^\d\d:\d\d$/.test(time)) return null;
  // Read the offset at (roughly) that moment; Finland is UTC+2 in winter, UTC+3 in summer.
  const guess = new Date(`${date}T${time}:00Z`);
  if (Number.isNaN(guess.getTime())) return null;
  const name = new Intl.DateTimeFormat('en-US', { timeZone: TZ, timeZoneName: 'longOffset' })
    .formatToParts(guess).find((p) => p.type === 'timeZoneName')?.value ?? 'GMT+02:00';
  const offset = name.replace('GMT', '') || '+00:00';
  return `${date}T${time}:00${offset}`;
}

async function search(key: string, text: string) {
  const q = new URLSearchParams({
    text,
    lang: 'fi',
    size: '8',
    sources: 'oa,osm,gtfsOULU',
    layers: 'stop,station,venue,address,street',
    'focus.point.lat': String(FOCUS.lat),
    'focus.point.lon': String(FOCUS.lon),
    'boundary.rect.min_lat': String(BOX.minLat),
    'boundary.rect.max_lat': String(BOX.maxLat),
    'boundary.rect.min_lon': String(BOX.minLon),
    'boundary.rect.max_lon': String(BOX.maxLon),
  });
  const res = await fetch(`${GEOCODE}?${q}`, {
    headers: { 'digitransit-subscription-key': key },
    signal: AbortSignal.timeout(8000),
  });
  if (!res.ok) return fail(`SEARCH ERROR ${res.status}`, 502);
  const data = (await res.json()) as {
    features?: { geometry: { coordinates: [number, number] }; properties: Record<string, any> }[];
  };
  const places = (data.features ?? []).map((f) => {
    const p = f.properties;
    return {
      id: String(p.gid ?? p.id),
      name: String(p.name ?? p.label),
      label: String(p.label ?? p.name),
      layer: String(p.layer ?? ''),
      code: p.addendum?.GTFS?.code ?? null,
      lat: f.geometry.coordinates[1],
      lon: f.geometry.coordinates[0],
    };
  });
  return json({ places }, 200, 3600);
}

async function plan(key: string, url: URL) {
  const o = parseCoord(url.searchParams.get('from'));
  const d = parseCoord(url.searchParams.get('to'));
  if (!o || !d) return fail('Pick a start and destination in the Oulu area.', 400);
  const date = url.searchParams.get('date');
  const time = url.searchParams.get('time');
  // Without a time, depart now. Digitransit rejects a null departure time, so send the current moment.
  const t = date && time ? helsinkiDateTime(date, time) : new Date().toISOString().replace(/\.\d+Z$/, 'Z');
  if (!t) return fail('Invalid date or time.', 400);

  const ask = async (w: string | null) => {
    const res = await fetch(ROUTING, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', 'digitransit-subscription-key': key },
      body: JSON.stringify({ query: PLAN_QUERY, variables: { o, d, t, w } }),
      signal: AbortSignal.timeout(12000),
    });
    if (!res.ok) throw new Error(`ROUTING ERROR ${res.status}`);
    const data = (await res.json()) as {
      data?: { planConnection?: { edges?: { node: RawItinerary }[]; routingErrors?: { code: string }[] } };
      errors?: { message: string }[];
    };
    const pc = data.data?.planConnection;
    if (!pc) throw new Error('ROUTING ERROR');
    return { edges: pc.edges ?? [], codes: (pc.routingErrors ?? []).map((e) => e.code) };
  };

  let r: Awaited<ReturnType<typeof ask>>;
  try {
    // Digitransit only searches about an hour ahead by default, which finds nothing late at night
    // or on quiet routes. Widen the window to 12 hours when the first try comes back empty.
    r = await ask(null);
    if (r.edges.length === 0 && r.codes.includes('NO_TRANSIT_CONNECTION_IN_SEARCH_WINDOW')) {
      r = await ask('PT12H');
      if (r.edges.length > 0) r.codes.unshift('WIDENED');
    }
  } catch (e) {
    if (e instanceof Error && e.message.startsWith('ROUTING')) return fail(e.message, 502);
    throw e;
  }
  const notice = r.codes.map((c) => NOTICES[c] ?? '').find(Boolean) ?? null;

  const itineraries = r.edges.map(({ node: n }) => ({
    start: n.start,
    end: n.end,
    duration: n.duration,
    transfers: n.numberOfTransfers,
    walk: Math.round(n.walkDistance),
    legs: n.legs.map((l) => ({
      mode: l.mode,
      line: l.route?.shortName ?? null,
      headsign: l.headsign ?? l.route?.longName ?? null,
      from: l.from.name,
      fromCode: l.from.stop?.code ?? null,
      to: l.to.name,
      toCode: l.to.stop?.code ?? null,
      scheduled: l.start.scheduledTime,
      expected: l.start.estimated?.time ?? l.start.scheduledTime,
      arrive: l.end.estimated?.time ?? l.end.scheduledTime,
      realtime: Boolean(l.realTime),
      cancelled: l.realtimeState === 'CANCELED',
      duration: Math.round(l.duration),
      distance: Math.round(l.distance),
    })),
  }));
  itineraries.sort((a, b) => new Date(a.start).getTime() - new Date(b.start).getTime());
  return json({ itineraries, notice });
}

export default async (req: Request) => {
  const key = process.env.DIGITRANSIT_API_KEY;
  if (!key) return fail('DIGITRANSIT KEY MISSING', 500);
  const url = new URL(req.url);
  try {
    if (url.pathname.endsWith('/search')) {
      const text = (url.searchParams.get('text') ?? '').trim().slice(0, 80);
      if (text.length < 2) return json({ places: [] });
      return await search(key, text);
    }
    return await plan(key, url);
  } catch (e) {
    const timeout = e instanceof Error && (e.name === 'TimeoutError' || e.name === 'AbortError');
    return fail(timeout ? 'DIGITRANSIT TIMEOUT' : 'DIGITRANSIT UNREACHABLE', 504);
  }
};

export const config = {
  path: ['/api/oulu/search', '/api/oulu/plan'],
  method: 'GET',
};
