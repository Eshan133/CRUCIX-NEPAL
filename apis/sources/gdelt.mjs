// GDELT — global news machine, filtered to Nepal
// Two passes (rate limit: 1 req / 5s): articles mentioning Nepal across all
// languages, then geolocated event points clipped to the Nepal bbox.

import { safeFetch } from '../utils/fetch.mjs';
import { inNepal } from '../utils/geo-nepal.mjs';

const BASE = 'https://api.gdeltproject.org/api/v2';
const delay = ms => new Promise(r => setTimeout(r, ms));

export async function searchNepal(opts = {}) {
  const { maxRecords = 60, timespan = '48h' } = opts;
  const params = new URLSearchParams({
    query: '"Nepal" OR "Kathmandu" OR sourcecountry:nepal',
    mode: 'ArtList',
    maxrecords: String(maxRecords),
    timespan,
    format: 'json',
    sort: 'DateDesc',
  });
  return safeFetch(`${BASE}/doc/doc?${params}`);
}

export async function geoNepal() {
  const params = new URLSearchParams({
    query: 'Nepal',
    mode: 'PointData',
    timespan: '72h',
    format: 'GeoJSON',
    maxpoints: '100',
  });
  return safeFetch(`${BASE}/geo/geo?${params}`);
}

export async function briefing() {
  const all = await searchNepal({ maxRecords: 60, timespan: '48h' });

  const articles = (all?.articles || []).map(a => ({
    title: a.title,
    url: a.url,
    date: a.seendate,
    domain: a.domain,
    language: a.language,
    country: a.sourcecountry,
  }));

  const categorize = keywords => articles.filter(a =>
    keywords.some(k => a.title?.toLowerCase().includes(k))
  );

  await delay(5500);
  let geoPoints = [];
  try {
    const geo = await geoNepal();
    geoPoints = (geo?.features || [])
      .filter(f => f.geometry?.coordinates)
      .map(f => ({
        lat: f.geometry.coordinates[1],
        lon: f.geometry.coordinates[0],
        name: f.properties?.name || '',
        count: f.properties?.count || 1,
      }))
      .filter(p => inNepal(p.lat, p.lon, 0.5));
  } catch { /* geo optional */ }

  return {
    source: 'GDELT Nepal',
    timestamp: new Date().toISOString(),
    totalArticles: articles.length,
    allArticles: articles,
    geoPoints,
    politics: categorize(['government', 'parliament', 'minister', 'election', 'coalition', 'protest', 'pm ', 'prime minister']),
    disaster: categorize(['flood', 'landslide', 'earthquake', 'quake', 'fire', 'avalanche', 'monsoon', 'glacier']),
    economy: categorize(['economy', 'remittance', 'nepse', 'trade', 'inflation', 'tourism', 'budget', 'investment']),
    international: categorize(['india', 'china', 'border', 'bri', 'mcc', 'treaty', 'visit']),
  };
}

if (process.argv[1]?.endsWith('gdelt.mjs')) {
  console.log(JSON.stringify(await briefing(), null, 2));
}
