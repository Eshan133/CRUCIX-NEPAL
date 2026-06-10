// ReliefWeb — UN OCHA humanitarian reports + disasters filtered to Nepal (no key)

import { safeFetch } from '../utils/fetch.mjs';

const REPORTS = 'https://api.reliefweb.int/v1/reports';
const DISASTERS = 'https://api.reliefweb.int/v1/disasters';
const APP = 'appname=crucix-nepal';

export async function briefing() {
  const reportParams = `?${APP}&filter[field]=primary_country.iso3&filter[value]=npl&sort[]=date:desc&limit=15&fields[include][]=title&fields[include][]=date.created&fields[include][]=source.shortname&fields[include][]=url&fields[include][]=format.name`;
  const disasterParams = `?${APP}&filter[field]=primary_country.iso3&filter[value]=npl&sort[]=date:desc&limit=8&fields[include][]=name&fields[include][]=status&fields[include][]=date.created&fields[include][]=type.name&fields[include][]=url`;

  const [reports, disasters] = await Promise.all([
    safeFetch(REPORTS + reportParams, { timeout: 15000 }),
    safeFetch(DISASTERS + disasterParams, { timeout: 15000 }),
  ]);

  if (reports?.error && disasters?.error) {
    return { source: 'ReliefWeb', timestamp: new Date().toISOString(), error: reports.error };
  }

  const reportItems = (reports?.data || []).map(d => ({
    title: d.fields?.title,
    date: d.fields?.date?.created,
    org: d.fields?.source?.[0]?.shortname,
    format: d.fields?.format?.[0]?.name,
    url: d.fields?.url,
  }));

  const disasterItems = (disasters?.data || []).map(d => ({
    name: d.fields?.name,
    status: d.fields?.status,
    type: d.fields?.type?.map(t => t.name).join(', '),
    date: d.fields?.date?.created,
    url: d.fields?.url,
  }));

  const activeDisasters = disasterItems.filter(d => /alert|ongoing|current/i.test(d.status || ''));
  const signals = activeDisasters.map(d => `HUMANITARIAN: ${d.type || 'Disaster'} "${d.name}" status ${d.status}`);

  return {
    source: 'ReliefWeb',
    timestamp: new Date().toISOString(),
    status: 'active',
    reports: reportItems,
    disasters: disasterItems,
    activeDisasters: activeDisasters.length,
    signals,
  };
}

if (process.argv[1]?.endsWith('reliefweb.mjs')) {
  console.log(JSON.stringify(await briefing(), null, 2));
}
