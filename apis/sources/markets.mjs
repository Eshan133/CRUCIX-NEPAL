// Markets — Yahoo Finance quotes relevant to Nepal's economy (no key)
// NPR is pegged 1.6:1 to INR, so USD/INR is the de-facto NPR driver.
// Brent sets fuel import costs (Nepal imports all petroleum via India),
// gold matters culturally and as a savings vehicle, Nifty proxies the
// dominant trade partner, and BTC/S&P give global risk tone.

import { safeFetch } from '../utils/fetch.mjs';

const BASE = 'https://query1.finance.yahoo.com/v8/finance/chart';

const SYMBOLS = {
  'USDINR=X': 'USD/INR (NPR peg driver)',
  'USDNPR=X': 'USD/NPR',
  '^NSEI':    'Nifty 50 (India)',
  'BZ=F':     'Brent Crude',
  'GC=F':     'Gold',
  'NG=F':     'Natural Gas',
  '^GSPC':    'S&P 500',
  'BTC-USD':  'Bitcoin',
  '^VIX':     'VIX',
  'ZR=F':     'Rough Rice',
};

async function fetchQuote(symbol) {
  try {
    const url = `${BASE}/${encodeURIComponent(symbol)}?range=5d&interval=1d&includePrePost=false`;
    const data = await safeFetch(url, {
      timeout: 8000,
      headers: { 'User-Agent': 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36' },
    });
    const result = data?.chart?.result?.[0];
    if (!result) return null;

    const meta = result.meta || {};
    const closes = result.indicators?.quote?.[0]?.close || [];
    const price = meta.regularMarketPrice ?? closes[closes.length - 1];
    const prevClose = meta.chartPreviousClose ?? meta.previousClose ?? closes[closes.length - 2];
    if (price == null) return null;
    const change = prevClose ? price - prevClose : 0;
    return {
      symbol,
      name: SYMBOLS[symbol] || meta.shortName || symbol,
      price: Math.round(price * 10000) / 10000,
      change: Math.round(change * 100) / 100,
      changePct: prevClose ? Math.round((change / prevClose) * 10000) / 100 : 0,
    };
  } catch { return null; }
}

export async function briefing() {
  const results = await Promise.all(Object.keys(SYMBOLS).map(fetchQuote));
  const quotes = results.filter(Boolean);

  const get = sym => quotes.find(q => q.symbol === sym);
  const brent = get('BZ=F');
  const usdinr = get('USDINR=X');
  const vix = get('^VIX');

  const signals = [];
  if (brent && Math.abs(brent.changePct) >= 3) signals.push(`FUEL: Brent ${brent.changePct > 0 ? '+' : ''}${brent.changePct}% to $${brent.price} — NOC petrol/diesel pricing pressure ${brent.changePct > 0 ? 'rising' : 'easing'}`);
  if (usdinr && Math.abs(usdinr.changePct) >= 0.7) signals.push(`PEG DRIVER: USD/INR ${usdinr.changePct > 0 ? '+' : ''}${usdinr.changePct}% — NPR follows via the 1.6 peg`);
  if (vix && vix.price >= 25) signals.push(`GLOBAL RISK-OFF: VIX at ${vix.price} — remittance source economies under stress`);

  return {
    source: 'Markets (Yahoo)',
    timestamp: new Date().toISOString(),
    status: quotes.length ? 'active' : 'error',
    quotes,
    signals,
  };
}

if (process.argv[1]?.endsWith('markets.mjs')) {
  console.log(JSON.stringify(await briefing(), null, 2));
}
