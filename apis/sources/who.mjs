// WHO — Disease Outbreak News, filtered to Nepal + neighbours (no key)
// Dengue is now endemic-epidemic in Nepal (record seasons 2022/2023);
// cholera and measles clusters recur. Regional items (India, Bangladesh)
// are kept because outbreaks cross the open border.

import { safeFetch } from '../utils/fetch.mjs';

const DON = 'https://www.who.int/api/news/diseaseoutbreaknews?sf_provider=dynamicProvider372&sf_culture=en&$orderby=PublicationDateAndTime%20desc&$select=Title,PublicationDateAndTime,ItemDefaultUrl&$format=json&$top=40';

const NEPAL_TERMS = ['nepal'];
const REGIONAL_TERMS = ['india', 'bangladesh', 'south-east asia', 'south east asia', 'pakistan', 'bhutan'];
const WATCH_DISEASES = ['dengue', 'cholera', 'measles', 'influenza', 'avian', 'h5n1', 'nipah', 'covid', 'polio', 'japanese encephalitis'];

export async function briefing() {
  const data = await safeFetch(DON, { timeout: 20000 });
  if (data?.error) {
    return { source: 'WHO', timestamp: new Date().toISOString(), error: data.error };
  }

  const items = (data?.value || []).map(i => ({
    title: i.Title,
    date: i.PublicationDateAndTime,
    url: i.ItemDefaultUrl ? `https://www.who.int/emergencies/disease-outbreak-news/item/${i.ItemDefaultUrl.replace(/^\//, '')}` : null,
  }));

  const lc = t => (t || '').toLowerCase();
  const nepal = items.filter(i => NEPAL_TERMS.some(k => lc(i.title).includes(k)));
  const regional = items.filter(i => REGIONAL_TERMS.some(k => lc(i.title).includes(k)) && !nepal.includes(i));
  const watched = items.filter(i => WATCH_DISEASES.some(k => lc(i.title).includes(k)));

  const signals = [];
  for (const i of nepal.slice(0, 3)) signals.push(`HEALTH (NEPAL): ${i.title}`);
  for (const i of regional.slice(0, 2)) signals.push(`HEALTH (REGIONAL): ${i.title} — open-border transmission risk`);

  return {
    source: 'WHO',
    timestamp: new Date().toISOString(),
    status: 'active',
    totalRecent: items.length,
    nepal,
    regional: regional.slice(0, 8),
    watchedDiseases: watched.slice(0, 10),
    signals,
  };
}

if (process.argv[1]?.endsWith('who.mjs')) {
  console.log(JSON.stringify(await briefing(), null, 2));
}
