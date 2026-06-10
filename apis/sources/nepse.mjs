// NEPSE — Nepal Stock Exchange index + market summary
// NEPSE has no official public API; the exchange's own endpoints rotate
// anti-bot tokens. We try community mirrors in order and degrade gracefully.
// Override with NEPSE_API_URL (any endpoint returning NEPSE index JSON).

import '../utils/env.mjs';
import { safeFetch } from '../utils/fetch.mjs';

const MIRRORS = [
  // Community proxies of the official NOTS feed. Reliability varies — that's
  // expected; the dashboard treats NEPSE as best-effort.
  { name: 'nepalstock.onrender.com', index: 'https://nepalstock.onrender.com/nepse-index', summary: 'https://nepalstock.onrender.com/summary' },
  { name: 'the-value-crew API', index: 'https://nepse-data-api.herokuapp.com/data/todaysprice', summary: null },
];

function parseIndexPayload(data) {
  // Handles the common NOTS shapes: array of {index, currentValue, change, perChange}
  const arr = Array.isArray(data) ? data : (data?.data || data?.payload || []);
  if (!Array.isArray(arr)) return null;
  const main = arr.find(i => /^nepse/i.test(i.index || i.indexName || '')) || arr[0];
  if (!main) return null;
  const value = main.currentValue ?? main.value ?? main.closingIndex;
  if (value == null) return null;
  return {
    index: Math.round(value * 100) / 100,
    change: main.change ?? main.schange ?? null,
    changePct: main.perChange ?? main.percentChange ?? null,
    subIndices: arr.slice(0, 14).map(i => ({
      name: i.index || i.indexName,
      value: i.currentValue ?? i.value,
      changePct: i.perChange ?? i.percentChange,
    })),
  };
}

export async function briefing() {
  const custom = process.env.NEPSE_API_URL;
  const candidates = custom ? [{ name: 'custom', index: custom, summary: null }, ...MIRRORS] : MIRRORS;

  let result = null, usedMirror = null, summary = null;
  const errors = [];

  for (const m of candidates) {
    const data = await safeFetch(m.index, { timeout: 12000, retries: 0 });
    if (data?.error) { errors.push(`${m.name}: ${data.error}`); continue; }
    const parsed = parseIndexPayload(data);
    if (parsed) {
      result = parsed;
      usedMirror = m.name;
      if (m.summary) {
        const s = await safeFetch(m.summary, { timeout: 10000, retries: 0 });
        if (!s?.error && Array.isArray(s)) {
          summary = Object.fromEntries(s.map(row => [row.detail || row.name, row.value]));
        }
      }
      break;
    }
    errors.push(`${m.name}: unparseable payload`);
  }

  if (!result) {
    return {
      source: 'NEPSE',
      timestamp: new Date().toISOString(),
      status: 'unavailable',
      message: 'All NEPSE mirrors unreachable. Set NEPSE_API_URL to a working NOTS-compatible endpoint.',
      errors,
    };
  }

  const signals = [];
  if (result.changePct != null && Math.abs(result.changePct) >= 2) {
    signals.push(`NEPSE ${result.changePct > 0 ? 'RALLY' : 'SELLOFF'}: index ${result.changePct > 0 ? '+' : ''}${result.changePct}% to ${result.index}`);
  }

  return {
    source: 'NEPSE',
    timestamp: new Date().toISOString(),
    status: 'active',
    mirror: usedMirror,
    ...result,
    marketSummary: summary,
    signals,
  };
}

if (process.argv[1]?.endsWith('nepse.mjs')) {
  console.log(JSON.stringify(await briefing(), null, 2));
}
