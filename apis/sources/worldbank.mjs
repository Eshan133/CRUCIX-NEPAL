// World Bank — Nepal macro indicators (no key)
// Remittances are ~25% of GDP — the single most important number in Nepal's
// economy. Annual series, but the latest readings anchor every other signal.

import { safeFetch } from '../utils/fetch.mjs';

const BASE = 'https://api.worldbank.org/v2/country/NPL/indicator';

const INDICATORS = {
  'BX.TRF.PWKR.DT.GD.ZS': { key: 'remittancesPctGdp', label: 'Remittances (% of GDP)' },
  'NY.GDP.MKTP.KD.ZG':    { key: 'gdpGrowth',         label: 'GDP growth (annual %)' },
  'FP.CPI.TOTL.ZG':       { key: 'inflation',          label: 'Inflation, CPI (annual %)' },
  'ST.INT.ARVL':          { key: 'touristArrivals',    label: 'International tourist arrivals' },
  'SL.UEM.TOTL.ZS':       { key: 'unemployment',       label: 'Unemployment (% labor force)' },
  'NE.IMP.GNFS.ZS':       { key: 'importsPctGdp',      label: 'Imports (% of GDP)' },
};

async function fetchIndicator(code) {
  const data = await safeFetch(`${BASE}/${code}?format=json&per_page=8`, { timeout: 15000 });
  if (data?.error || !Array.isArray(data) || !Array.isArray(data[1])) return null;
  const series = data[1].filter(d => d.value != null);
  if (!series.length) return null;
  const latest = series[0];
  const prev = series[1];
  return {
    ...INDICATORS[code],
    value: Math.round(latest.value * 100) / 100,
    year: latest.date,
    previous: prev ? Math.round(prev.value * 100) / 100 : null,
    prevYear: prev?.date || null,
  };
}

export async function briefing() {
  const results = await Promise.all(Object.keys(INDICATORS).map(fetchIndicator));
  const indicators = results.filter(Boolean);

  if (!indicators.length) {
    return { source: 'World Bank', timestamp: new Date().toISOString(), error: 'No indicator data returned' };
  }

  const rem = indicators.find(i => i.key === 'remittancesPctGdp');
  const infl = indicators.find(i => i.key === 'inflation');
  const signals = [];
  if (rem && rem.previous != null && rem.value - rem.previous <= -2) {
    signals.push(`MACRO: Remittances fell ${Math.round((rem.previous - rem.value) * 10) / 10}pp of GDP year-over-year — household consumption headwind`);
  }
  if (infl && infl.value >= 7) signals.push(`MACRO: Inflation at ${infl.value}% (${infl.year}) — above NRB comfort band`);

  return {
    source: 'World Bank',
    timestamp: new Date().toISOString(),
    status: 'active',
    indicators,
    signals,
  };
}

if (process.argv[1]?.endsWith('worldbank.mjs')) {
  console.log(JSON.stringify(await briefing(), null, 2));
}
