// OpenSky — live ADS-B flights over Nepali airspace (no key; rate-limited)
// Nepal's aviation picture matters: TIA congestion, Lukla/mountain-strip ops,
// and the abrupt traffic drop that follows weather or AQI/visibility events.

import { safeFetch } from '../utils/fetch.mjs';
import { NEPAL_BBOX, AIRPORTS } from '../utils/geo-nepal.mjs';

const BASE = 'https://opensky-network.org/api/states/all';

export async function briefing() {
  const params = new URLSearchParams({
    lamin: String(NEPAL_BBOX.south),
    lomin: String(NEPAL_BBOX.west),
    lamax: String(NEPAL_BBOX.north),
    lomax: String(NEPAL_BBOX.east),
  });
  const data = await safeFetch(`${BASE}?${params}`, { timeout: 20000, retries: 0 });
  if (data?.error) {
    const throttled = /429/.test(data.error);
    return {
      source: 'OpenSky',
      timestamp: new Date().toISOString(),
      status: throttled ? 'throttled' : 'error',
      error: data.error,
    };
  }

  const states = (data?.states || []).map(s => ({
    icao24: s[0],
    callsign: (s[1] || '').trim(),
    country: s[2],
    lon: s[5], lat: s[6],
    altitude: s[7],
    onGround: s[8],
    velocity: s[9],
    heading: s[10],
  })).filter(s => s.lat != null && s.lon != null);

  const airborne = states.filter(s => !s.onGround);
  const low = airborne.filter(s => s.altitude != null && s.altitude < 4000); // approach/departure band

  // Nearest-airport attribution for low traffic
  const nearAirport = low.map(s => {
    let best = null, bestD = Infinity;
    for (const a of AIRPORTS) {
      const d = (a.lat - s.lat) ** 2 + (a.lon - s.lon) ** 2;
      if (d < bestD) { bestD = d; best = a.name; }
    }
    return { ...s, nearest: bestD < 0.25 ? best : null };
  });

  const byCountry = {};
  for (const s of airborne) byCountry[s.country] = (byCountry[s.country] || 0) + 1;

  return {
    source: 'OpenSky',
    timestamp: new Date().toISOString(),
    status: 'active',
    total: states.length,
    airborne: airborne.length,
    lowAltitude: low.length,
    byCountry,
    flights: nearAirport.slice(0, 60),
    signals: [],
  };
}

if (process.argv[1]?.endsWith('opensky.mjs')) {
  console.log(JSON.stringify(await briefing(), null, 2));
}
