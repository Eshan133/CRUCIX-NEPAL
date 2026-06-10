#!/usr/bin/env node

// Crucix Nepal — master orchestrator. Runs all 16 Nepal intelligence sources
// in parallel and emits one structured JSON sweep.

import './utils/env.mjs';
import { pathToFileURL } from 'node:url';

// === Hazards ===
import { briefing as quakes } from './sources/quakes.mjs';
import { briefing as firms } from './sources/firms.mjs';
import { briefing as rivers } from './sources/rivers.mjs';
import { briefing as airquality } from './sources/airquality.mjs';
import { briefing as weather } from './sources/weather.mjs';

// === Economy & Markets ===
import { briefing as nrb } from './sources/nrb.mjs';
import { briefing as nepse } from './sources/nepse.mjs';
import { briefing as markets } from './sources/markets.mjs';
import { briefing as worldbank } from './sources/worldbank.mjs';

// === News, Politics & Society ===
import { briefing as gdelt } from './sources/gdelt.mjs';
import { briefing as news } from './sources/news.mjs';
import { briefing as acled } from './sources/acled.mjs';
import { briefing as reddit } from './sources/reddit.mjs';

// === Humanitarian & Health ===
import { briefing as reliefweb } from './sources/reliefweb.mjs';
import { briefing as who } from './sources/who.mjs';

// === Airspace ===
import { briefing as opensky } from './sources/opensky.mjs';

const SOURCE_TIMEOUT_MS = 30_000;

export async function runSource(name, fn, ...args) {
  const start = Date.now();
  let timer;
  try {
    const dataPromise = fn(...args);
    const timeoutPromise = new Promise((_, reject) => {
      timer = setTimeout(() => reject(new Error(`Source ${name} timed out after ${SOURCE_TIMEOUT_MS / 1000}s`)), SOURCE_TIMEOUT_MS);
    });
    const data = await Promise.race([dataPromise, timeoutPromise]);
    return { name, status: 'ok', durationMs: Date.now() - start, data };
  } catch (e) {
    return { name, status: 'error', durationMs: Date.now() - start, error: e.message };
  } finally {
    clearTimeout(timer);
  }
}

export async function fullBriefing() {
  console.error('[CrucixNP] Starting Nepal intelligence sweep — 16 sources...');
  const start = Date.now();

  const allPromises = [
    // Hazards
    runSource('Quakes', quakes),
    runSource('FIRMS', firms),
    runSource('Rivers', rivers),
    runSource('AirQuality', airquality),
    runSource('Weather', weather),
    // Economy
    runSource('NRB', nrb),
    runSource('NEPSE', nepse),
    runSource('Markets', markets),
    runSource('WorldBank', worldbank),
    // News & society
    runSource('GDELT', gdelt),
    runSource('News', news),
    runSource('ACLED', acled),
    runSource('Reddit', reddit),
    // Humanitarian & health
    runSource('ReliefWeb', reliefweb),
    runSource('WHO', who),
    // Airspace
    runSource('OpenSky', opensky),
  ];

  const results = await Promise.allSettled(allPromises);
  const sources = results.map(r => r.status === 'fulfilled' ? r.value : { status: 'failed', error: r.reason?.message });
  const totalMs = Date.now() - start;

  const output = {
    crucixNepal: {
      version: '1.0.0',
      timestamp: new Date().toISOString(),
      totalDurationMs: totalMs,
      sourcesQueried: sources.length,
      sourcesOk: sources.filter(s => s.status === 'ok').length,
      sourcesFailed: sources.filter(s => s.status !== 'ok').length,
    },
    sources: Object.fromEntries(
      sources.filter(s => s.status === 'ok').map(s => [s.name, s.data])
    ),
    errors: sources.filter(s => s.status !== 'ok').map(s => ({ name: s.name, error: s.error })),
    timing: Object.fromEntries(
      sources.map(s => [s.name, { status: s.status, ms: s.durationMs }])
    ),
  };

  console.error(`[CrucixNP] Sweep complete in ${totalMs}ms — ${output.crucixNepal.sourcesOk}/${sources.length} sources returned data`);
  return output;
}

const entryHref = process.argv[1] ? pathToFileURL(process.argv[1]).href : null;
if (entryHref && import.meta.url === entryHref) {
  const data = await fullBriefing();
  console.log(JSON.stringify(data, null, 2));
}
