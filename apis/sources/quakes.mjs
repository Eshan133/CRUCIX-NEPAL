// USGS Earthquakes — Himalayan arc seismic watch
// Nepal sits on the Main Himalayan Thrust (2015 Gorkha M7.8, 2023 Jajarkot M5.7).
// USGS FDSN event API: no auth, global coverage, updates within minutes.

import { safeFetch } from '../utils/fetch.mjs';
import { SEISMIC_BBOX, nearestPlace, inNepal } from '../utils/geo-nepal.mjs';

const BASE = 'https://earthquake.usgs.gov/fdsnws/event/1/query';

export async function getQuakes(opts = {}) {
  const { days = 30, minMag = 2.5 } = opts;
  const start = new Date(Date.now() - days * 86400000).toISOString();
  const params = new URLSearchParams({
    format: 'geojson',
    starttime: start,
    minmagnitude: String(minMag),
    minlatitude: String(SEISMIC_BBOX.south),
    maxlatitude: String(SEISMIC_BBOX.north),
    minlongitude: String(SEISMIC_BBOX.west),
    maxlongitude: String(SEISMIC_BBOX.east),
    orderby: 'time',
  });
  return safeFetch(`${BASE}?${params}`, { timeout: 20000 });
}

export async function briefing() {
  const data = await getQuakes({ days: 30, minMag: 2.5 });
  if (data?.error) {
    return { source: 'USGS Quakes', timestamp: new Date().toISOString(), error: data.error };
  }

  const quakes = (data?.features || []).map(f => {
    const [lon, lat, depth] = f.geometry?.coordinates || [null, null, null];
    return {
      mag: f.properties?.mag,
      place: f.properties?.place,
      near: lat != null ? nearestPlace(lat, lon) : null,
      time: f.properties?.time ? new Date(f.properties.time).toISOString() : null,
      lat, lon, depth,
      insideNepal: lat != null && inNepal(lat, lon),
      felt: f.properties?.felt || 0,
      url: f.properties?.url,
    };
  });

  const last72h = quakes.filter(q => q.time && Date.now() - Date.parse(q.time) < 72 * 3600000);
  const significant = quakes.filter(q => q.mag >= 4.5);
  const maxMag = quakes.reduce((m, q) => Math.max(m, q.mag || 0), 0);

  const signals = [];
  for (const q of significant.slice(0, 5)) {
    const ageHrs = (Date.now() - Date.parse(q.time)) / 3600000;
    if (ageHrs < 48) {
      signals.push(`SEISMIC: M${q.mag} ${q.insideNepal ? 'inside Nepal' : 'near border'} — ${q.place} (${Math.round(ageHrs)}h ago)`);
    }
  }
  if (last72h.length >= 8) {
    signals.push(`SEISMIC SWARM: ${last72h.length} events M2.5+ in 72h across the Himalayan arc`);
  }

  return {
    source: 'USGS Quakes',
    timestamp: new Date().toISOString(),
    status: 'active',
    windowDays: 30,
    total: quakes.length,
    last72h: last72h.length,
    insideNepal: quakes.filter(q => q.insideNepal).length,
    maxMag,
    significant: significant.slice(0, 10),
    recent: quakes.slice(0, 40),
    signals,
  };
}

if (process.argv[1]?.endsWith('quakes.mjs')) {
  console.log(JSON.stringify(await briefing(), null, 2));
}
