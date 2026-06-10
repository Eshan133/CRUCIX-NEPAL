// NASA FIRMS — fire / thermal anomaly detection over Nepal
// Nepal's forest-fire season (Chaitra–Jestha, roughly March–May) regularly produces
// thousands of detections and drives Kathmandu's worst air-quality episodes.
// Province-level breakdown uses the bboxes in geo-nepal.mjs.

import '../utils/env.mjs';
import { PROVINCES, NEPAL_BBOX } from '../utils/geo-nepal.mjs';

const FIRMS_BASE = 'https://firms.modaps.eosdis.nasa.gov/api/area/csv';

function parseCSV(rawText) {
  if (!rawText || typeof rawText !== 'string') return [];
  const lines = rawText.trim().split('\n');
  if (lines.length < 2) return [];
  const headers = lines[0].split(',');
  return lines.slice(1).map(line => {
    const vals = line.split(',');
    const obj = {};
    headers.forEach((h, i) => { obj[h.trim()] = vals[i]?.trim(); });
    return obj;
  });
}

async function fetchFires(box, days = 2, source = 'VIIRS_SNPP_NRT') {
  const key = process.env.FIRMS_MAP_KEY;
  if (!key) return { error: 'No FIRMS_MAP_KEY' };
  const url = `${FIRMS_BASE}/${key}/${source}/${box.west},${box.south},${box.east},${box.north}/${days}`;
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), 25000);
  try {
    const res = await fetch(url, { signal: controller.signal, headers: { 'User-Agent': 'CrucixNepal/1.0' } });
    clearTimeout(timer);
    if (!res.ok) return { error: `HTTP ${res.status}` };
    return parseCSV(await res.text());
  } catch (e) {
    clearTimeout(timer);
    return { error: e.message };
  }
}

function inBox(f, box) {
  const lat = parseFloat(f.latitude), lon = parseFloat(f.longitude);
  return lat >= box.south && lat <= box.north && lon >= box.west && lon <= box.east;
}

export async function briefing() {
  if (!process.env.FIRMS_MAP_KEY) {
    return {
      source: 'NASA FIRMS',
      timestamp: new Date().toISOString(),
      status: 'no_key',
      message: 'Set FIRMS_MAP_KEY for satellite fire detection over Nepal. Free at https://firms.modaps.eosdis.nasa.gov/api/area/',
    };
  }

  // One national fetch, then split by province client-side (Nepal fits in one bbox)
  const fires = await fetchFires(NEPAL_BBOX, 2);
  if (fires?.error) {
    return { source: 'NASA FIRMS', timestamp: new Date().toISOString(), error: fires.error };
  }

  const byProvince = Object.values(PROVINCES).map(box => {
    const provFires = fires.filter(f => inBox(f, box));
    const night = provFires.filter(f => f.daynight === 'N');
    const highIntensity = provFires
      .filter(f => parseFloat(f.frp) > 10)
      .map(f => ({
        lat: parseFloat(f.latitude), lon: parseFloat(f.longitude),
        frp: parseFloat(f.frp), date: f.acq_date, time: f.acq_time,
        confidence: f.confidence, daynight: f.daynight,
      }))
      .sort((a, b) => b.frp - a.frp)
      .slice(0, 10);
    return {
      province: box.label,
      totalDetections: provFires.length,
      nightDetections: night.length,
      highIntensity,
    };
  });

  const total = fires.length;
  const month = new Date().getMonth() + 1; // 3–5 = fire season
  const fireSeason = month >= 3 && month <= 5;

  const signals = [];
  const worst = [...byProvince].sort((a, b) => b.totalDetections - a.totalDetections)[0];
  if (total > 300) signals.push(`FIRE EMERGENCY LEVEL: ${total} detections across Nepal in 48h — worst in ${worst.province} (${worst.totalDetections})`);
  else if (total > 100) signals.push(`ELEVATED FIRE ACTIVITY: ${total} detections in 48h, concentrated in ${worst.province}`);
  if (fireSeason && total > 50) signals.push('FIRE SEASON ACTIVE: expect degraded air quality in Kathmandu Valley and Terai cities');

  const allPoints = fires.slice(0, 400).map(f => ({
    lat: parseFloat(f.latitude), lon: parseFloat(f.longitude),
    frp: parseFloat(f.frp) || 0, daynight: f.daynight,
  }));

  return {
    source: 'NASA FIRMS',
    timestamp: new Date().toISOString(),
    status: 'active',
    windowDays: 2,
    total,
    fireSeason,
    byProvince,
    points: allPoints,
    signals,
  };
}

if (process.argv[1]?.endsWith('firms.mjs')) {
  console.log(JSON.stringify(await briefing(), null, 2));
}
