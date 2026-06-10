// River Watch — GloFAS river discharge via Open-Meteo Flood API (no key)
// Monsoon flooding on the Koshi, Narayani, Karnali, Bagmati and Terai rivers is
// Nepal's most lethal recurring hazard. GloFAS gives modelled daily discharge plus
// a multi-decade mean, so we can flag anomalies, not just absolute values.

import { safeFetch } from '../utils/fetch.mjs';
import { RIVER_GAUGES } from '../utils/geo-nepal.mjs';

const BASE = 'https://flood-api.open-meteo.com/v1/flood';

async function fetchGauge(g) {
  const params = new URLSearchParams({
    latitude: String(g.lat),
    longitude: String(g.lon),
    daily: 'river_discharge,river_discharge_mean,river_discharge_max',
    past_days: '7',
    forecast_days: '7',
  });
  const data = await safeFetch(`${BASE}?${params}`, { timeout: 15000 });
  if (data?.error) return { ...g, error: data.error };

  const days = data?.daily?.time || [];
  const q = data?.daily?.river_discharge || [];
  const qMean = data?.daily?.river_discharge_mean || [];
  const todayIdx = days.findIndex(d => d === new Date().toISOString().split('T')[0]);
  const idx = todayIdx >= 0 ? todayIdx : Math.min(7, q.length - 1);

  const current = q[idx] ?? null;
  const mean = qMean[idx] ?? null;
  const weekAgo = q[Math.max(0, idx - 7)] ?? null;
  const peak7d = Math.max(...q.slice(idx, idx + 7).filter(v => v != null), 0);
  const ratio = current != null && mean ? current / mean : null;
  const forecastRatio = mean ? peak7d / mean : null;

  let level = 'normal';
  if (ratio != null) {
    if (ratio >= 3) level = 'severe';
    else if (ratio >= 2) level = 'high';
    else if (ratio >= 1.3) level = 'elevated';
    else if (ratio <= 0.5) level = 'low';
  }

  return {
    ...g,
    current: current != null ? Math.round(current) : null,
    mean: mean != null ? Math.round(mean) : null,
    weekAgo: weekAgo != null ? Math.round(weekAgo) : null,
    forecastPeak7d: Math.round(peak7d),
    ratio: ratio != null ? Math.round(ratio * 100) / 100 : null,
    forecastRatio: forecastRatio != null ? Math.round(forecastRatio * 100) / 100 : null,
    level,
    series: days.map((d, i) => ({ date: d, q: q[i] != null ? Math.round(q[i]) : null })),
  };
}

export async function briefing() {
  const gauges = await Promise.all(RIVER_GAUGES.map(fetchGauge));

  const ok = gauges.filter(g => !g.error);
  const signals = [];
  for (const g of ok) {
    if (g.level === 'severe') signals.push(`FLOOD SEVERE: ${g.river} at ${Math.round(g.ratio * 100)}% above seasonal norm (${g.current} m³/s at ${g.name})`);
    else if (g.level === 'high') signals.push(`FLOOD WATCH: ${g.river} running ${g.ratio}× seasonal mean (${g.current} m³/s)`);
    if (g.forecastRatio >= 2.5 && g.level !== 'severe') signals.push(`FLOOD FORECAST: GloFAS projects ${g.river} peaking at ${g.forecastRatio}× mean within 7 days`);
  }

  const month = new Date().getMonth() + 1;
  const monsoon = month >= 6 && month <= 9;

  return {
    source: 'River Watch (GloFAS)',
    timestamp: new Date().toISOString(),
    status: ok.length ? 'active' : 'error',
    monsoonSeason: monsoon,
    gauges,
    highest: ok.sort((a, b) => (b.ratio || 0) - (a.ratio || 0))[0]?.name || null,
    signals,
  };
}

if (process.argv[1]?.endsWith('rivers.mjs')) {
  console.log(JSON.stringify(await briefing(), null, 2));
}
