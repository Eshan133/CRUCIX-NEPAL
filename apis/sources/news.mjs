// Nepali News — RSS aggregation from major English-language Nepali outlets
// Lightweight regex RSS parser (no dependencies), geotags headlines using the
// district/place keyword map so stories land on the map.

import { GEO_KEYWORDS } from '../utils/geo-nepal.mjs';

const FEEDS = [
  { name: 'The Kathmandu Post', url: 'https://kathmandupost.com/rss' },
  { name: 'OnlineKhabar EN',    url: 'https://english.onlinekhabar.com/feed' },
  { name: 'The Himalayan Times', url: 'https://thehimalayantimes.com/feed' },
  { name: 'Nepali Times',       url: 'https://nepalitimes.com/feed' },
  { name: 'Ratopati EN',        url: 'https://english.ratopati.com/feed' },
  { name: 'myRepublica',        url: 'https://myrepublica.nagariknetwork.com/rss' },
  { name: 'Khabarhub',          url: 'https://english.khabarhub.com/feed' },
];

function decode(s = '') {
  return s
    .replace(/<!\[CDATA\[(.*?)\]\]>/gs, '$1')
    .replace(/&amp;/g, '&').replace(/&lt;/g, '<').replace(/&gt;/g, '>')
    .replace(/&quot;/g, '"').replace(/&#0?39;/g, "'").replace(/&nbsp;/g, ' ')
    .replace(/<[^>]+>/g, '')
    .trim();
}

function parseRSS(xml, sourceName) {
  const items = [];
  const itemBlocks = xml.match(/<item[\s>][\s\S]*?<\/item>/g) || xml.match(/<entry[\s>][\s\S]*?<\/entry>/g) || [];
  for (const block of itemBlocks.slice(0, 15)) {
    const title = decode((block.match(/<title[^>]*>([\s\S]*?)<\/title>/) || [])[1] || '');
    const link = decode((block.match(/<link[^>]*>([\s\S]*?)<\/link>/) || [])[1] || '') ||
                 ((block.match(/<link[^>]*href="([^"]+)"/) || [])[1] || '');
    const pubDate = decode((block.match(/<(?:pubDate|published|dc:date)[^>]*>([\s\S]*?)<\/(?:pubDate|published|dc:date)>/) || [])[1] || '');
    if (title) items.push({ title, link, pubDate, sourceName });
  }
  return items;
}

async function fetchFeed(feed) {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), 12000);
  try {
    const res = await fetch(feed.url, {
      signal: controller.signal,
      headers: { 'User-Agent': 'Mozilla/5.0 (compatible; CrucixNepal/1.0)' },
    });
    clearTimeout(timer);
    if (!res.ok) return { feed: feed.name, error: `HTTP ${res.status}`, items: [] };
    const xml = await res.text();
    return { feed: feed.name, items: parseRSS(xml, feed.name) };
  } catch (e) {
    clearTimeout(timer);
    return { feed: feed.name, error: e.message, items: [] };
  }
}

function geotag(title) {
  for (const [kw, [lat, lon]] of Object.entries(GEO_KEYWORDS)) {
    if (title.includes(kw)) return { lat, lon, place: kw };
  }
  return null;
}

const URGENT = ['earthquake', 'flood', 'landslide', 'killed', 'dead', 'crash', 'fire', 'avalanche',
  'missing', 'rescue', 'emergency', 'strike', 'shutdown', 'banda', 'curfew', 'protest', 'blockade'];

export async function briefing() {
  const results = await Promise.all(FEEDS.map(fetchFeed));

  const headlines = results.flatMap(r => r.items).map(h => {
    const geo = geotag(h.title);
    const urgent = URGENT.some(k => h.title.toLowerCase().includes(k));
    return { ...h, geo, urgent };
  });

  // De-dup near-identical titles across outlets
  const seen = new Set();
  const deduped = headlines.filter(h => {
    const key = h.title.toLowerCase().replace(/[^a-z0-9]/g, '').slice(0, 60);
    if (seen.has(key)) return false;
    seen.add(key);
    return true;
  });

  const urgent = deduped.filter(h => h.urgent);
  const signals = urgent.slice(0, 4).map(h => `NEWS URGENT: ${h.title} (${h.sourceName})`);

  return {
    source: 'Nepali News',
    timestamp: new Date().toISOString(),
    status: deduped.length ? 'active' : 'error',
    feedsOk: results.filter(r => !r.error).length,
    feedsTotal: FEEDS.length,
    feedErrors: results.filter(r => r.error).map(r => ({ feed: r.feed, error: r.error })),
    total: deduped.length,
    urgentCount: urgent.length,
    headlines: deduped.slice(0, 60),
    geoTagged: deduped.filter(h => h.geo).slice(0, 30),
    signals,
  };
}

if (process.argv[1]?.endsWith('news.mjs')) {
  console.log(JSON.stringify(await briefing(), null, 2));
}
