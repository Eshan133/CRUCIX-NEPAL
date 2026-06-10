// Weather — Open-Meteo forecasts for cities + high-Himalaya points (no key)
// Tracks monsoon rainfall loads (flood/landslide precursor) and mountain
// conditions relevant to trekking/expedition season and Lukla flight ops.

import { safeFetch } from '../utils/fetch.mjs';
import { CITIES, MOUNTAIN_POINTS } from '../utils/geo-nepal.mjs';

const BASE = 'https://api.open-meteo.com/v1/forecast';

async function fetchPoint(p, mountain = false) {
  const params = new URLSearchParams({
    latitude: String(p.lat),
    longitude: String(p.lon),
    current: 'temperature_2m,precipitation,wind_speed_10m,weather_code',
    daily: 'precipitation_sum,temperature_2m_max,temperature_2m_min,wind_speed_10m_max',
    past_days: '3',
    forecast_days: '4',
    timezone: 'Asia/Kathmandu',
  });
  const data = await safeFetch(`${BASE}?${params}`, { timeout: 15000 });
  if (data?.error) return { name: p.name, error: data.error };

  const cur = data?.current || {};
  const daily = data?.daily || {};
  const rain3d = (daily.precipitation_sum || []).slice(0, 3).reduce((a, b) => a + (b || 0), 0);
  const rainNext3d = (daily.precipitation_sum || []).slice(3, 6).reduce((a, b) => a + (b || 0), 0);

  return {
    name: p.name,
    lat: p.lat, lon: p.lon,
    elev: p.elev || null,
    mountain,
    temp: cur.temperature_2m ?? null,
    wind: cur.wind_speed_10m ?? null,
    precipNow: cur.precipitation ?? null,
    rainPast3d: Math.round(rain3d * 10) / 10,
    rainNext3d: Math.round(rainNext3d * 10) / 10,
    maxWindNext: Math.max(...(daily.wind_speed_10m_max || [0]).slice(3)),
  };
}

export async function briefing() {
  const [cities, peaks] = await Promise.all([
    Promise.all(CITIES.slice(0, 6).map(c => fetchPoint(c, false))),
    Promise.all(MOUNTAIN_POINTS.map(p => fetchPoint(p, true))),
  ]);

  const ok = [...cities, ...peaks].filter(p => !p.error);
  const signals = [];

  for (const c of cities.filter(p => !p.error)) {
    if (c.rainPast3d >= 150) signals.push(`EXTREME RAINFALL: ${c.name} received ${c.rainPast3d}mm in 72h — landslide/flood risk elevated`);
    else if (c.rainPast3d >= 80) signals.push(`HEAVY RAIN: ${c.name} ${c.rainPast3d}mm/72h`);
    if (c.rainNext3d >= 120) signals.push(`RAIN FORECAST: ${c.name} expecting ${c.rainNext3d}mm over next 72h`);
  }
  for (const m of peaks.filter(p => !p.error)) {
    if (m.maxWindNext >= 70) signals.push(`MOUNTAIN WIND: ${m.name} forecast gusting ${Math.round(m.maxWindNext)} km/h — expedition window closing`);
  }

  const month = new Date().getMonth() + 1;

  return {
    source: 'Weather',
    timestamp: new Date().toISOString(),
    status: ok.length ? 'active' : 'error',
    season: month >= 6 && month <= 9 ? 'monsoon' : (month >= 3 && month <= 5 ? 'pre-monsoon (fire/trekking)' : (month >= 10 && month <= 11 ? 'post-monsoon (peak trekking)' : 'winter')),
    cities: cities.filter(c => !c.error),
    mountains: peaks.filter(p => !p.error),
    signals,
  };
}

if (process.argv[1]?.endsWith('weather.mjs')) {
  console.log(JSON.stringify(await briefing(), null, 2));
}
