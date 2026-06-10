#!/usr/bin/env node
// Crucix Nepal — Himal Terminal server
// Serves the HUD, runs the sweep cycle, pushes live updates via SSE,
// evaluates rule-based alerts (Telegram/Discord), answers bot commands.

import express from 'express';
import { readFileSync, writeFileSync, mkdirSync, existsSync } from 'fs';
import { dirname, join } from 'path';
import { fileURLToPath } from 'url';
import config from './crucix-nepal.config.mjs';
import { fullBriefing } from './apis/briefing.mjs';
import { synthesize, generateLLMNepalIdeas } from './dashboard/inject.mjs';
import { createLLMProvider } from './lib/llm/index.mjs';
import { TelegramAlerter } from './lib/alerts/telegram.mjs';
import { DiscordAlerter } from './lib/alerts/discord.mjs';

const __dirname = dirname(fileURLToPath(import.meta.url));
const RUNS_DIR = join(__dirname, 'runs');
if (!existsSync(RUNS_DIR)) mkdirSync(RUNS_DIR, { recursive: true });

// === State ===
let currentData = null;      // synthesized payload (without _raw)
let lastSweepTime = null;
let sweepInProgress = false;
const startTime = Date.now();
const sseClients = new Set();
const sentAlerts = new Set(); // dedup keys

// === LLM + Alerts ===
const llmProvider = createLLMProvider(config.llm);
const telegram = new TelegramAlerter(config.telegram);
const discord = new DiscordAlerter(config.discord || {});
if (llmProvider) console.log(`[CrucixNP] LLM enabled: ${llmProvider.name} (${llmProvider.model})`);
if (telegram.isConfigured) console.log('[CrucixNP] Telegram alerts enabled');

// ── Rule-based alert evaluation ─────────────────────────────────────────────
function evaluateAlerts(V) {
  const A = config.alerts;
  const alerts = [];
  const push = (tier, key, text) => {
    if (sentAlerts.has(key)) return;
    sentAlerts.add(key);
    alerts.push({ tier, text });
  };

  for (const q of V.seismic.significant || []) {
    const fresh = q.time && Date.now() - Date.parse(q.time) < 6 * 3600000;
    if (!fresh) continue;
    const key = `quake:${q.time}:${q.mag}`;
    if (q.mag >= A.quakeMagFlash) push('FLASH', key, `🔴 M${q.mag} EARTHQUAKE — ${q.place} (${q.time})`);
    else if (q.mag >= A.quakeMagPriority) push('PRIORITY', key, `🟡 M${q.mag} earthquake — ${q.place}`);
  }

  for (const c of V.air.cities || []) {
    const key = `aqi:${c.city}:${new Date().toISOString().slice(0, 10)}`;
    if (c.aqi >= A.aqiFlash) push('FLASH', key, `🔴 HAZARDOUS AIR — ${c.city} AQI ${c.aqi} (PM2.5 ${c.pm25})`);
    else if (c.aqi >= A.aqiPriority) push('PRIORITY', key, `🟡 Very unhealthy air — ${c.city} AQI ${c.aqi}`);
  }

  for (const g of V.rivers.gauges || []) {
    const key = `flood:${g.name}:${new Date().toISOString().slice(0, 10)}`;
    if (g.ratio >= A.floodRatioFlash) push('FLASH', key, `🔴 FLOOD — ${g.river} at ${g.ratio}× seasonal mean (${g.current} m³/s, ${g.name})`);
    else if (g.ratio >= A.floodRatioPriority) push('PRIORITY', key, `🟡 Flood watch — ${g.river} ${g.ratio}× mean`);
  }

  if (V.fires.total >= A.fireCountPriority) {
    push('PRIORITY', `fires:${new Date().toISOString().slice(0, 10)}`, `🟡 ${V.fires.total} fire detections nationwide in 48h`);
  }

  for (const c of V.cross || []) {
    push(c.severity === 'high' ? 'PRIORITY' : 'ROUTINE', `cross:${c.text.slice(0, 50)}`, `🔗 ${c.text}`);
  }

  // Keep dedup memory bounded
  if (sentAlerts.size > 2000) sentAlerts.clear();
  return alerts;
}

async function dispatchAlerts(alerts) {
  if (!alerts.length) return;
  const header = `🏔 *CRUCIX NEPAL — HIMAL TERMINAL*\n${new Date().toISOString().slice(0, 16).replace('T', ' ')} UTC\n\n`;
  const body = alerts.map(a => `[${a.tier}] ${a.text}`).join('\n');
  if (telegram.isConfigured) await telegram.sendAlert(header + body).catch(e => console.error('[CrucixNP] Telegram send failed:', e.message));
  if (discord.isConfigured || config.discord.webhookUrl) {
    await discord.sendAlert?.(header.replace(/\*/g, '**') + body).catch(e => console.error('[CrucixNP] Discord send failed:', e.message));
  }
}

// ── Sweep cycle ─────────────────────────────────────────────────────────────
async function runSweepCycle() {
  if (sweepInProgress) return;
  sweepInProgress = true;
  broadcast({ type: 'sweep-start' });
  try {
    const raw = await fullBriefing();
    writeFileSync(join(RUNS_DIR, 'latest.json'), JSON.stringify(raw));

    const V = await synthesize(raw);

    // LLM-enhanced ideas if configured
    if (llmProvider?.isConfigured) {
      const llmIdeas = await generateLLMNepalIdeas(llmProvider, V);
      if (llmIdeas) V.ideas = llmIdeas;
    }

    const alerts = evaluateAlerts(V);
    delete V._raw;
    currentData = V;
    lastSweepTime = new Date().toISOString();

    writeFileSync(join(RUNS_DIR, 'dashboard.json'), JSON.stringify(V));
    broadcast({ type: 'update', data: V });
    await dispatchAlerts(alerts);
    console.log(`[CrucixNP] Sweep done: ${V.meta.sourcesOk}/${V.meta.sourcesQueried} sources, ${alerts.length} alerts, risk ${V.risk.score} (${V.risk.level})`);
  } catch (e) {
    console.error('[CrucixNP] Sweep failed:', e);
    broadcast({ type: 'sweep-error', error: e.message });
  } finally {
    sweepInProgress = false;
  }
}

// ── SSE ─────────────────────────────────────────────────────────────────────
function broadcast(msg) {
  const payload = `data: ${JSON.stringify(msg)}\n\n`;
  for (const res of sseClients) {
    try { res.write(payload); } catch { sseClients.delete(res); }
  }
}

// ── Telegram bot commands ───────────────────────────────────────────────────
if (telegram.isConfigured && telegram.onCommand) {
  telegram.onCommand('/status', async () => {
    const up = Math.floor((Date.now() - startTime) / 1000);
    return [
      `🏔 *HIMAL TERMINAL STATUS*`,
      `Uptime: ${Math.floor(up / 3600)}h ${Math.floor((up % 3600) / 60)}m`,
      `Last sweep: ${lastSweepTime || 'never'}`,
      `Sources: ${currentData?.meta?.sourcesOk || 0}/${currentData?.meta?.sourcesQueried || 0} OK`,
      `Risk index: ${currentData?.risk?.score ?? '--'} (${currentData?.risk?.level ?? '--'})`,
      `LLM: ${llmProvider?.isConfigured ? llmProvider.name : 'disabled'}`,
    ].join('\n');
  });
  telegram.onCommand('/sweep', async () => {
    if (sweepInProgress) return '🔄 Sweep already in progress.';
    runSweepCycle().catch(() => {});
    return '🚀 Manual sweep triggered.';
  });
  telegram.onCommand('/brief', async () => {
    if (!currentData) return '⏳ No data yet — first sweep still running.';
    const V = currentData;
    const usd = V.economy.forex?.USD;
    const lines = [
      `📋 *NEPAL BRIEF* — risk ${V.risk.score}/100 (${V.risk.level})`,
      ``,
      `🌍 Quakes 72h: ${V.seismic.last72h ?? '--'} | max M${V.seismic.maxMag ?? '--'} (30d)`,
      `🌊 Rivers above norm: ${(V.rivers.gauges || []).filter(g => ['elevated','high','severe'].includes(g.level)).length}/${(V.rivers.gauges || []).length}`,
      `🔥 Fires 48h: ${V.fires.total ?? '--'} | 💨 KTM AQI: ${V.air.cities.find(c => c.city === 'Kathmandu')?.aqi ?? '--'}`,
      `💱 USD/NPR: ${usd?.sell ?? '--'} | NEPSE: ${V.economy.nepse?.index ?? '--'} (${V.economy.nepse?.changePct ?? '--'}%)`,
      ``,
      ...V.signals.slice(0, 5).map(s => `• ${s.text}`),
    ];
    return lines.join('\n');
  });
}

// ── HTTP ────────────────────────────────────────────────────────────────────
const app = express();
app.use(express.static(join(__dirname, 'dashboard', 'public'), { index: false, maxAge: '1h' }));

app.get('/', (req, res) => {
  res.type('html').send(readFileSync(join(__dirname, 'dashboard', 'public', 'himal.html'), 'utf8'));
});

app.get('/api/data', (req, res) => {
  if (!currentData) return res.status(202).json({ status: 'sweeping', message: 'First sweep in progress' });
  res.json(currentData);
});

app.get('/api/health', (req, res) => {
  res.json({
    status: 'ok',
    uptimeSec: Math.floor((Date.now() - startTime) / 1000),
    lastSweep: lastSweepTime,
    sweepInProgress,
    sourcesOk: currentData?.meta?.sourcesOk ?? null,
    risk: currentData?.risk ?? null,
    llm: llmProvider?.isConfigured ? llmProvider.name : null,
    sseClients: sseClients.size,
  });
});

app.get('/events', (req, res) => {
  res.set({ 'Content-Type': 'text/event-stream', 'Cache-Control': 'no-cache', Connection: 'keep-alive' });
  res.flushHeaders();
  sseClients.add(res);
  if (currentData) res.write(`data: ${JSON.stringify({ type: 'update', data: currentData })}\n\n`);
  req.on('close', () => sseClients.delete(res));
});

app.post('/api/sweep', (req, res) => {
  if (sweepInProgress) return res.status(409).json({ status: 'busy' });
  runSweepCycle().catch(() => {});
  res.json({ status: 'started' });
});

app.listen(config.port, () => {
  console.log(`[CrucixNP] हिमाल टर्मिनल — Himal Terminal at http://localhost:${config.port}`);
  console.log(`[CrucixNP] Sweep every ${config.refreshIntervalMinutes} min — first sweep starting now...`);
  // Warm start from cached dashboard if present
  const cached = join(RUNS_DIR, 'dashboard.json');
  if (existsSync(cached)) {
    try { currentData = JSON.parse(readFileSync(cached, 'utf8')); lastSweepTime = currentData?.meta?.generatedAt || null; } catch {}
  }
  runSweepCycle();
  setInterval(runSweepCycle, config.refreshIntervalMinutes * 60000);
});
