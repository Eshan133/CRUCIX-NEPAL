// Air Quality — PM2.5 / US AQI for major Nepali cities (Open-Meteo, no key)
// Kathmandu regularly ranks among the world's most polluted capitals during the
// dry/fire season; Terai cities inherit Indo-Gangetic Plain haze in winter.

import { safeFetch } from '../utils/fetch.mjs';
import { CITIES } from '../utils/geo-nepal.mjs';

const BASE = 'https://air-quality-api.open-meteo.com/v1/air-quality';

function aqiCategory(aqi) {
  if (aqi == null) return 'unknown';
  if (aqi <= 50) return 'good';
  if (aqi <= 100) return 'moderate';
  if (aqi <= 150) return 'unhealthy-sensitive';
  if (aqi <= 200) return 'unhealthy';
  if (aqi <= 300) return 'very-unhealthy';
  return 'hazardous';
}

async function fetchCity(c) {
  const params = new URLSearchParams({
    latitude: String(c.lat),
    longitude: String(c.lon),
    current: 'pm2_5,pm10,us_aqi,carbon_monoxide,ozone',
    hourly: 'pm2_5',
    past_days: '1',
    forecast_days: '1',
  });
  const data = await safeFetch(`${BASE}?${params}`, { timeout: 15000 });
  if (data?.error) return { city: c.name, error: data.error };

  const cur = data?.current || {};
  const hourlyPm = (data?.hourly?.pm2_5 || []).filter(v => v != null);
  const avg24h = hourlyPm.length
    ? Math.round(hourlyPm.slice(0, 24).reduce((a, b) => a + b, 0) / Math.min(24, hourlyPm.length))
    : null;

  return {
    city: c.name,
    lat: c.lat, lon: c.lon,
    pm25: cur.pm2_5 ?? null,
    pm10: cur.pm10 ?? null,
    aqi: cur.us_aqi ?? null,
    co: cur.carbon_monoxide ?? null,
    ozone: cur.ozone ?? null,
    pm25Avg24h: avg24h,
    category: aqiCategory(cur.us_aqi),
  };
}

export async function briefing() {
  const cities = await Promise.all(CITIES.map(fetchCity));
  const ok = cities.filter(c => !c.error && c.aqi != null);

  const worst = [...ok].sort((a, b) => (b.aqi || 0) - (a.aqi || 0))[0] || null;
  const ktm = ok.find(c => c.city === 'Kathmandu') || null;

  const signals = [];
  for (const c of ok) {
    if (c.aqi >= 300) signals.push(`AIR HAZARDOUS: ${c.city} AQI ${c.aqi} (PM2.5 ${c.pm25} µg/m³) — avoid outdoor activity`);
    else if (c.aqi >= 200) signals.push(`AIR VERY UNHEALTHY: ${c.city} AQI ${c.aqi}`);
  }
  if (ktm && ktm.aqi >= 150) signals.push(`KATHMANDU VALLEY AQI ${ktm.aqi} (${ktm.category}) — masks advised, flight visibility may degrade`);

  return {
    source: 'Air Quality',
    timestamp: new Date().toISOString(),
    status: ok.length ? 'active' : 'error',
    cities,
    worst: worst ? { city: worst.city, aqi: worst.aqi } : null,
    kathmandu: ktm,
    signals,
  };
}

if (process.argv[1]?.endsWith('airquality.mjs')) {
  console.log(JSON.stringify(await briefing(), null, 2));
}
