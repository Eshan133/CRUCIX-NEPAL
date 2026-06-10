// NRB Forex — official Nepal Rastra Bank daily exchange rates (no key)
// API: https://www.nrb.org.np/api/forex/v1/rates
// NPR is pegged to INR at 1.6; the USD/NPR rate is the one that moves remittances,
// imports and fuel prices, so we track its 7-day drift.

import { safeFetch, daysAgo } from '../utils/fetch.mjs';

const BASE = 'https://www.nrb.org.np/api/forex/v1/rates';
const TRACK = ['USD', 'INR', 'EUR', 'GBP', 'AUD', 'CNY', 'JPY', 'KRW', 'AED', 'QAR', 'MYR', 'SAR'];

export async function getRates(from, to) {
  const params = new URLSearchParams({ page: '1', per_page: '20', from, to });
  return safeFetch(`${BASE}?${params}`, { timeout: 15000 });
}

function pickRates(payload) {
  // payload.data.payload = [{ date, published_on, rates: [{currency:{iso3,...}, buy, sell}] }]
  const days = payload?.data?.payload || [];
  return days
    .filter(d => Array.isArray(d.rates) && d.rates.length)
    .map(d => ({
      date: d.date,
      rates: Object.fromEntries(
        d.rates
          .filter(r => TRACK.includes(r.currency?.iso3))
          .map(r => [r.currency.iso3, {
            unit: r.currency.unit || 1,
            buy: parseFloat(r.buy),
            sell: parseFloat(r.sell),
          }])
      ),
    }));
}

export async function briefing() {
  const data = await getRates(daysAgo(10), daysAgo(0));
  if (data?.error) {
    return { source: 'NRB Forex', timestamp: new Date().toISOString(), error: data.error };
  }

  const days = pickRates(data);
  if (!days.length) {
    return { source: 'NRB Forex', timestamp: new Date().toISOString(), error: 'No rate data in NRB response' };
  }

  const latest = days[days.length - 1];
  const weekAgo = days[0];

  const summary = {};
  for (const ccy of TRACK) {
    const now = latest.rates[ccy];
    const prev = weekAgo.rates[ccy];
    if (!now) continue;
    const perUnitNow = now.sell / (now.unit || 1);
    const perUnitPrev = prev ? prev.sell / (prev.unit || 1) : null;
    summary[ccy] = {
      buy: now.buy, sell: now.sell, unit: now.unit,
      change7d: perUnitPrev ? Math.round((perUnitNow - perUnitPrev) * 100) / 100 : null,
      changePct7d: perUnitPrev ? Math.round(((perUnitNow - perUnitPrev) / perUnitPrev) * 10000) / 100 : null,
    };
  }

  const usd = summary.USD;
  const signals = [];
  if (usd?.changePct7d != null && Math.abs(usd.changePct7d) >= 1) {
    signals.push(`FOREX: USD/NPR moved ${usd.changePct7d > 0 ? '+' : ''}${usd.changePct7d}% in 7 days (now ${usd.sell}) — remittance value and import costs shifting`);
  }

  return {
    source: 'NRB Forex',
    timestamp: new Date().toISOString(),
    status: 'active',
    asOf: latest.date,
    usdNpr: usd ? usd.sell : null,
    rates: summary,
    signals,
  };
}

if (process.argv[1]?.endsWith('nrb.mjs')) {
  console.log(JSON.stringify(await briefing(), null, 2));
}
