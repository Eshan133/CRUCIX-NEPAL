#!/usr/bin/env node
// Crucix Nepal — dashboard data synthesizer
// Turns a raw sweep (apis/briefing.mjs output) into the payload the HUD renders,
// computes cross-source signals, a composite risk index, and watch ideas.
// Exports synthesize() and generateIdeas() for server.mjs.

import { existsSync, readFileSync } from 'fs';
import { dirname, join } from 'path';
import { fileURLToPath } from 'url';

const __dirname = dirname(fileURLToPath(import.meta.url));
const ROOT = join(__dirname, '..');

// ── Cross-source signal correlation ────────────────────────────────────────
function crossSignals(S) {
  const out = [];
  const fires = S.FIRMS, aqi = S.AirQuality, rivers = S.Rivers, wx = S.Weather;
  const quakes = S.Quakes, markets = S.Markets, nrb = S.NRB, acled = S.ACLED, news = S.News;

  // Fire activity + bad Kathmandu air = correlated smoke episode
  if (fires?.total > 100 && aqi?.kathmandu?.aqi >= 150) {
    out.push({
      severity: 'high',
      domains: ['fire', 'air'],
      text: `CORRELATED: ${fires.total} fire detections nationwide while Kathmandu AQI sits at ${aqi.kathmandu.aqi} — smoke transport into the Valley confirmed by two independent sensors`,
    });
  }

  // Heavy rain + elevated river discharge = flood escalation
  const wetCities = (wx?.cities || []).filter(c => c.rainPast3d >= 80);
  const hotGauges = (rivers?.gauges || []).filter(g => ['high', 'severe'].includes(g.level));
  if (wetCities.length && hotGauges.length) {
    out.push({
      severity: 'high',
      domains: ['weather', 'rivers'],
      text: `CORRELATED: ${wetCities.map(c => c.name).join(', ')} logged 80mm+ rain in 72h and ${hotGauges.map(g => g.river).join(', ')} ${hotGauges.length > 1 ? 'are' : 'is'} above 2× seasonal discharge — flood escalation in progress`,
    });
  }

  // Significant quake + news/humanitarian echo
  const bigQuake = (quakes?.significant || [])[0];
  if (bigQuake && (news?.urgentCount > 0 || S.ReliefWeb?.activeDisasters > 0)) {
    out.push({
      severity: 'medium',
      domains: ['seismic', 'news'],
      text: `SEISMIC FOLLOW-ON: M${bigQuake.mag} near ${bigQuake.near || bigQuake.place} with urgent news/humanitarian channels active — watch for damage reports`,
    });
  }

  // Brent up + NPR weakening = imported inflation squeeze
  const brent = markets?.quotes?.find(q => q.symbol === 'BZ=F');
  const usd = nrb?.rates?.USD;
  if (brent?.changePct >= 2 && usd?.changePct7d >= 0.5) {
    out.push({
      severity: 'medium',
      domains: ['markets', 'forex'],
      text: `IMPORTED INFLATION: Brent +${brent.changePct}% while NPR weakened ${usd.changePct7d}% in a week — fuel and import prices compress household budgets`,
    });
  }

  // Unrest + market move
  if (acled?.last7d >= 10 && S.NEPSE?.changePct <= -1.5) {
    out.push({
      severity: 'medium',
      domains: ['unrest', 'markets'],
      text: `UNREST PRESSURE: ${acled.last7d} protest/violence events in 7 days alongside NEPSE ${S.NEPSE.changePct}% — political risk pricing in`,
    });
  }

  return out;
}

// ── Composite Nepal risk index (0–100) ──────────────────────────────────────
function riskIndex(S) {
  let score = 0;
  const parts = [];
  const add = (pts, label) => { if (pts > 0) { score += pts; parts.push({ label, pts }); } };

  const maxMag = S.Quakes?.maxMag || 0;
  if (maxMag >= 6) add(30, `M${maxMag} quake in 30d window`);
  else if (maxMag >= 5) add(18, `M${maxMag} quake in 30d window`);
  else if (maxMag >= 4.5) add(10, `M${maxMag} quake in 30d window`);

  const severe = (S.Rivers?.gauges || []).filter(g => g.level === 'severe').length;
  const high = (S.Rivers?.gauges || []).filter(g => g.level === 'high').length;
  add(severe * 15 + high * 8, severe + high ? `${severe + high} rivers above flood thresholds` : '');

  const fires = S.FIRMS?.total || 0;
  if (fires > 300) add(15, `${fires} fire detections / 48h`);
  else if (fires > 100) add(8, `${fires} fire detections / 48h`);

  const ktmAqi = S.AirQuality?.kathmandu?.aqi || 0;
  if (ktmAqi >= 300) add(12, `Kathmandu AQI ${ktmAqi}`);
  else if (ktmAqi >= 200) add(8, `Kathmandu AQI ${ktmAqi}`);
  else if (ktmAqi >= 150) add(4, `Kathmandu AQI ${ktmAqi}`);

  const unrest7d = S.ACLED?.last7d || 0;
  if (unrest7d >= 20) add(12, `${unrest7d} unrest events / 7d`);
  else if (unrest7d >= 10) add(6, `${unrest7d} unrest events / 7d`);
  if ((S.ACLED?.totalFatalities || 0) > 0) add(8, `${S.ACLED.totalFatalities} unrest fatalities / 30d`);

  if ((S.WHO?.nepal || []).length) add(6, 'Active WHO outbreak item naming Nepal');
  if (S.ReliefWeb?.activeDisasters > 0) add(8, `${S.ReliefWeb.activeDisasters} active ReliefWeb disasters`);

  const vix = S.Markets?.quotes?.find(q => q.symbol === '^VIX');
  if (vix?.price >= 30) add(6, `Global VIX ${vix.price}`);
  else if (vix?.price >= 25) add(3, `Global VIX ${vix.price}`);

  score = Math.min(100, score);
  const level = score >= 60 ? 'SEVERE' : score >= 40 ? 'HIGH' : score >= 20 ? 'ELEVATED' : 'GUARDED';
  return { score, level, drivers: parts.sort((a, b) => b.pts - a.pts).slice(0, 6) };
}

// ── Rule-based watch ideas (LLM replaces these when configured) ─────────────
export function generateIdeas(V) {
  const ideas = [];
  const S = V._raw || {};

  const brent = S.Markets?.quotes?.find(q => q.symbol === 'BZ=F');
  if (brent && Math.abs(brent.changePct) >= 2) {
    ideas.push({
      title: brent.changePct > 0 ? 'Fuel price pass-through watch' : 'Fuel relief window',
      thesis: `Brent ${brent.changePct > 0 ? '+' : ''}${brent.changePct}% — Nepal Oil Corporation adjusts pump prices on import cost; transport/logistics margins and CPI follow with a 2–4 week lag.`,
      watch: 'NOC fortnightly price revision, transport fare announcements',
      confidence: 'medium',
      basis: ['Markets'],
    });
  }

  const usd = S.NRB?.rates?.USD;
  if (usd?.changePct7d != null && Math.abs(usd.changePct7d) >= 0.5) {
    ideas.push({
      title: usd.changePct7d > 0 ? 'Remittance NPR-value tailwind' : 'Remittance NPR-value headwind',
      thesis: `USD/NPR ${usd.changePct7d > 0 ? '+' : ''}${usd.changePct7d}% in 7 days (now ${usd.sell}). A weaker NPR raises the rupee value of inbound remittances (~25% of GDP) but inflates import costs.`,
      watch: 'NRB weekly forex reserves, INR direction (peg driver)',
      confidence: 'medium',
      basis: ['NRB', 'WorldBank'],
    });
  }

  const hotGauges = (S.Rivers?.gauges || []).filter(g => ['high', 'severe'].includes(g.level));
  if (hotGauges.length) {
    ideas.push({
      title: 'Flood exposure — hydropower & insurance',
      thesis: `${hotGauges.map(g => g.river).join(', ')} running ${hotGauges[0].ratio}× seasonal mean. Run-of-river hydropower output rises short-term but sediment/damage risk follows; Terai agriculture and insurers carry the downside.`,
      watch: 'DHM flood bulletins, NEA generation data, NEPSE hydropower sub-index',
      confidence: 'medium',
      basis: ['Rivers', 'Weather'],
    });
  }

  if ((S.FIRMS?.total || 0) > 100) {
    ideas.push({
      title: 'Fire season disruption chain',
      thesis: `${S.FIRMS.total} fire detections in 48h. Historical pattern: Valley AQI spikes → flight visibility holds at TIA → tourism friction during trekking season.`,
      watch: 'Kathmandu AQI trend, TIA delay reports, FIRMS daily counts',
      confidence: 'high',
      basis: ['FIRMS', 'AirQuality'],
    });
  }

  if ((S.ACLED?.last7d || 0) >= 10) {
    ideas.push({
      title: 'Political risk premium',
      thesis: `${S.ACLED.last7d} protest/violence events in 7 days. Sustained street pressure historically precedes banda (shutdown) calls that hit retail, transport and NEPSE sentiment.`,
      watch: 'Banda announcements, parliament schedule, NEPSE turnover',
      confidence: 'low',
      basis: ['ACLED', 'News'],
    });
  }

  if (!ideas.length) {
    ideas.push({
      title: 'Baseline watch',
      thesis: 'No source crossed its signal threshold this sweep. Maintain baseline monitoring of seismic, monsoon and forex channels.',
      watch: 'Next sweep delta',
      confidence: 'high',
      basis: [],
    });
  }
  return ideas.slice(0, 6);
}

// ── LLM-enhanced ideas (optional) ───────────────────────────────────────────
export async function generateLLMNepalIdeas(provider, V) {
  const sys = `You are the analyst behind a Nepal-focused open-source intelligence terminal.
Given cross-domain sweep data (seismic, flood, fire, air quality, forex, NEPSE, unrest, news),
produce 4-6 concise "watch ideas": concrete, falsifiable things a Nepal-based reader
(journalist, NGO, trader, policymaker) should monitor in the next 1-4 weeks.
Cite the specific numbers from the data. Respond ONLY with a JSON array of objects:
{"title","thesis","watch","confidence":"low|medium|high","basis":[source names]}. No markdown.`;

  const compact = {
    riskIndex: V.risk,
    quakes: { maxMag: V._raw.Quakes?.maxMag, last72h: V._raw.Quakes?.last72h, significant: V._raw.Quakes?.significant?.slice(0, 3) },
    rivers: (V._raw.Rivers?.gauges || []).map(g => ({ river: g.river, ratio: g.ratio, level: g.level })),
    fires: { total: V._raw.FIRMS?.total, season: V._raw.FIRMS?.fireSeason },
    air: V._raw.AirQuality?.cities?.map(c => ({ city: c.city, aqi: c.aqi })),
    forex: V._raw.NRB?.rates,
    nepse: { index: V._raw.NEPSE?.index, changePct: V._raw.NEPSE?.changePct },
    markets: V._raw.Markets?.quotes,
    unrest: { last7d: V._raw.ACLED?.last7d, fatalities30d: V._raw.ACLED?.totalFatalities, byType: V._raw.ACLED?.byType },
    macro: V._raw.WorldBank?.indicators,
    urgentNews: (V._raw.News?.headlines || []).filter(h => h.urgent).slice(0, 8).map(h => h.title),
    signals: V.signals.slice(0, 12),
  };

  try {
    const res = await provider.complete(sys, JSON.stringify(compact), { maxTokens: 2000 });
    const text = (res?.text || '').replace(/```json|```/g, '').trim();
    const parsed = JSON.parse(text);
    if (Array.isArray(parsed) && parsed.length) return parsed.slice(0, 6);
  } catch (e) {
    console.error('[CrucixNP] LLM ideas failed, using rule-based:', e.message);
  }
  return null;
}

// ── Main synthesis ──────────────────────────────────────────────────────────
export async function synthesize(raw) {
  const S = raw?.sources || {};

  // Collect every per-source signal
  const signals = [];
  for (const [name, src] of Object.entries(S)) {
    for (const sig of src?.signals || []) signals.push({ source: name, text: sig });
  }
  const cross = crossSignals(S);
  for (const c of cross) signals.unshift({ source: 'CROSS', text: c.text, severity: c.severity });

  // Map markers
  const markers = {
    quakes: (S.Quakes?.recent || []).map(q => ({ lat: q.lat, lon: q.lon, mag: q.mag, place: q.near || q.place, time: q.time })),
    fires: (S.FIRMS?.points || []).slice(0, 300),
    rivers: (S.Rivers?.gauges || []).filter(g => !g.error).map(g => ({ lat: g.lat, lon: g.lon, name: g.name, river: g.river, level: g.level, ratio: g.ratio, current: g.current })),
    aqi: (S.AirQuality?.cities || []).filter(c => !c.error).map(c => ({ lat: c.lat, lon: c.lon, city: c.city, aqi: c.aqi, category: c.category })),
    flights: (S.OpenSky?.flights || []).map(f => ({ lat: f.lat, lon: f.lon, callsign: f.callsign, altitude: f.altitude, heading: f.heading })),
    news: (S.News?.geoTagged || []).map(h => ({ lat: h.geo.lat, lon: h.geo.lon, title: h.title, place: h.geo.place, urgent: h.urgent })),
    unrest: (S.ACLED?.recentEvents || []).filter(e => e.lat).map(e => ({ lat: e.lat, lon: e.lon, type: e.type, location: e.location, date: e.date, fatalities: e.fatalities })),
  };

  // News ticker: urgent first, then GDELT + RSS merged
  const ticker = [
    ...(S.News?.headlines || []).filter(h => h.urgent).map(h => ({ t: h.title, s: h.sourceName, urgent: true })),
    ...(S.News?.headlines || []).filter(h => !h.urgent).slice(0, 25).map(h => ({ t: h.title, s: h.sourceName })),
    ...(S.GDELT?.allArticles || []).slice(0, 15).map(a => ({ t: a.title, s: a.domain })),
  ].slice(0, 50);

  const V = {
    meta: {
      generatedAt: new Date().toISOString(),
      sweepAt: raw?.crucixNepal?.timestamp || null,
      sourcesQueried: raw?.crucixNepal?.sourcesQueried || 0,
      sourcesOk: raw?.crucixNepal?.sourcesOk || 0,
      sourcesFailed: raw?.crucixNepal?.sourcesFailed || 0,
      sweepMs: raw?.crucixNepal?.totalDurationMs || 0,
    },
    risk: riskIndex(S),
    signals: signals.slice(0, 25),
    cross,
    markers,
    seismic: {
      total30d: S.Quakes?.total ?? null,
      last72h: S.Quakes?.last72h ?? null,
      maxMag: S.Quakes?.maxMag ?? null,
      significant: S.Quakes?.significant || [],
      recent: (S.Quakes?.recent || []).slice(0, 12),
    },
    rivers: {
      monsoon: S.Rivers?.monsoonSeason ?? null,
      gauges: (S.Rivers?.gauges || []).filter(g => !g.error),
    },
    air: {
      cities: (S.AirQuality?.cities || []).filter(c => !c.error),
      worst: S.AirQuality?.worst || null,
    },
    fires: {
      total: S.FIRMS?.total ?? null,
      status: S.FIRMS?.status || 'unknown',
      season: S.FIRMS?.fireSeason ?? null,
      byProvince: S.FIRMS?.byProvince || [],
    },
    weather: {
      season: S.Weather?.season || null,
      cities: S.Weather?.cities || [],
      mountains: S.Weather?.mountains || [],
    },
    economy: {
      nepse: S.NEPSE?.status === 'active' ? { index: S.NEPSE.index, change: S.NEPSE.change, changePct: S.NEPSE.changePct, subIndices: S.NEPSE.subIndices?.slice(0, 8) } : null,
      forex: S.NRB?.rates || null,
      forexAsOf: S.NRB?.asOf || null,
      quotes: S.Markets?.quotes || [],
      macro: S.WorldBank?.indicators || [],
    },
    unrest: {
      total30d: S.ACLED?.totalEvents ?? null,
      last7d: S.ACLED?.last7d ?? null,
      fatalities30d: S.ACLED?.totalFatalities ?? null,
      byType: S.ACLED?.byType || null,
      recent: (S.ACLED?.recentEvents || []).slice(0, 10),
      status: S.ACLED?.status || (S.ACLED?.error ? 'error' : 'active'),
    },
    health: {
      nepal: S.WHO?.nepal || [],
      regional: S.WHO?.regional || [],
    },
    humanitarian: {
      reports: (S.ReliefWeb?.reports || []).slice(0, 8),
      disasters: S.ReliefWeb?.disasters || [],
    },
    airspace: {
      airborne: S.OpenSky?.airborne ?? null,
      lowAltitude: S.OpenSky?.lowAltitude ?? null,
      status: S.OpenSky?.status || 'unknown',
    },
    social: {
      hot: S.Reddit?.hot || [],
      status: S.Reddit?.status || 'unknown',
    },
    ticker,
    integrity: Object.entries(raw?.timing || {}).map(([name, t]) => ({ name, status: t.status, ms: t.ms })),
    errors: raw?.errors || [],
    _raw: S, // kept server-side for idea generation; stripped before send
  };

  V.ideas = generateIdeas(V);
  return V;
}

// Standalone: synthesize runs/latest.json and print
if (process.argv[1]?.endsWith('inject.mjs')) {
  const latest = join(ROOT, 'runs', 'latest.json');
  if (!existsSync(latest)) {
    console.error('No runs/latest.json — run `npm run sweep` first.');
    process.exit(1);
  }
  const raw = JSON.parse(readFileSync(latest, 'utf8'));
  const V = await synthesize(raw);
  delete V._raw;
  console.log(JSON.stringify(V, null, 2));
}
