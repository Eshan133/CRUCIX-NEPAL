// Reddit — r/Nepal + r/NepalStock social pulse (public JSON, best-effort)
// Uses the unauthenticated .json endpoints. Reddit throttles these by UA/IP,
// so the module degrades gracefully and the dashboard treats it as optional.

const SUBS = [
  { sub: 'Nepal', limit: 20 },
  { sub: 'NepalStock', limit: 12 },
];

async function fetchSub({ sub, limit }) {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), 12000);
  try {
    const res = await fetch(`https://www.reddit.com/r/${sub}/hot.json?limit=${limit}`, {
      signal: controller.signal,
      headers: { 'User-Agent': 'crucix-nepal:v1.0 (osint dashboard)' },
    });
    clearTimeout(timer);
    if (!res.ok) return { sub, error: `HTTP ${res.status}` };
    const data = await res.json();
    const posts = (data?.data?.children || []).map(c => ({
      title: c.data?.title,
      score: c.data?.score,
      comments: c.data?.num_comments,
      url: `https://reddit.com${c.data?.permalink}`,
      created: c.data?.created_utc ? new Date(c.data.created_utc * 1000).toISOString() : null,
      flair: c.data?.link_flair_text || null,
    }));
    return { sub, posts };
  } catch (e) {
    clearTimeout(timer);
    return { sub, error: e.message };
  }
}

export async function briefing() {
  const results = await Promise.all(SUBS.map(fetchSub));
  const ok = results.filter(r => !r.error);

  if (!ok.length) {
    return {
      source: 'Reddit',
      timestamp: new Date().toISOString(),
      status: 'unavailable',
      errors: results.map(r => `${r.sub}: ${r.error}`),
    };
  }

  const allPosts = ok.flatMap(r => r.posts.map(p => ({ ...p, sub: r.sub })));
  const hot = allPosts.filter(p => p.score >= 100).sort((a, b) => b.score - a.score);

  return {
    source: 'Reddit',
    timestamp: new Date().toISOString(),
    status: 'active',
    subs: ok.map(r => r.sub),
    totalPosts: allPosts.length,
    hot: hot.slice(0, 10),
    posts: allPosts.slice(0, 25),
    signals: hot.slice(0, 2).map(p => `SOCIAL: r/${p.sub} surging — "${p.title}" (${p.score} upvotes)`),
  };
}

if (process.argv[1]?.endsWith('reddit.mjs')) {
  console.log(JSON.stringify(await briefing(), null, 2));
}
