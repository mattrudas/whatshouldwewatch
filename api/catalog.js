// Daily catalog for the home page, built from TMDB.
// GET /api/catalog -> the 500 most popular movies and shows on each service (US), movies now in theaters,
// this week's trending titles, and every tracked service each title streams on.
// Cached at the edge for 24 hours, so the first visitor each day triggers a fresh pull.

import { SERVICES, genresOf, tmdb, providerIds } from './_shared.js';

function item(x, ty) {
  const date = x.release_date || x.first_air_date || '';
  return {
    id: `${ty}/${x.id}`,
    t: x.title || x.name,
    ty,
    y: date.slice(0, 4) || null,
    g: genresOf(x),
    poster: x.poster_path || null,
    backdrop: x.backdrop_path || null,
    pop: Math.round(x.popularity || 0),
    on: [],
  };
}

// Skip obscure entries and anything without artwork or an English-friendly title.
const keep = x => (x.poster_path || x.backdrop_path) && (x.vote_count || 0) >= 20 && !x.adult;

const PAGES = 25; // 20 per page -> up to 500 titles per service and type

// Run async jobs with a cap on how many are in flight, to stay inside TMDB's rate limit.
async function pool(jobs, limit) {
  const out = new Array(jobs.length); let i = 0;
  await Promise.all(Array.from({ length: limit }, async () => {
    while (i < jobs.length) { const n = i++; out[n] = await jobs[n](); }
  }));
  return out;
}

async function page(path, token, tries = 3) {
  for (let t = 0; t < tries; t++) {
    try { return await tmdb(path, token) } catch (e) {
      if (t === tries - 1) return { results: [] };
      await new Promise(r => setTimeout(r, 400 * (t + 1)));
    }
  }
}

function discoverJobs(ty, provider, token) {
  return Array.from({ length: PAGES }, (_, n) => () => {
    const q = new URLSearchParams({
      watch_region: 'US', with_watch_providers: String(provider), with_watch_monetization_types: 'flatrate',
      sort_by: 'popularity.desc', include_adult: 'false', language: 'en-US', page: String(n + 1),
    });
    return page(`/discover/${ty}?${q}`, token);
  });
}

export default async function handler(req, res) {
  const token = process.env.TMDB_TOKEN;
  if (!token) { res.status(500).json({ error: 'TMDB_TOKEN is not set' }); return }

  try {
    const { ids } = await providerIds(token);
    const keys = Object.keys(SERVICES);

    const [lists, nowPlaying, trendM, trendT] = await Promise.all([
      (async () => {
        const combos = keys.flatMap(k => ['movie', 'tv'].map(ty => [k, ty]));
        const jobs = combos.flatMap(([k, ty]) => discoverJobs(ty, ids[k], token));
        const pages = await pool(jobs, 12);
        return combos.map(([k, ty], c) => {
          const seen = new Set();
          const xs = pages.slice(c * PAGES, (c + 1) * PAGES).flatMap(p => p.results || [])
            .filter(keep).filter(x => !seen.has(x.id) && seen.add(x.id)).map(x => item(x, ty));
          return [k, ty, xs];
        });
      })(),
      tmdb('/movie/now_playing?region=US&language=en-US&page=1', token).catch(() => ({ results: [] })),
      tmdb('/trending/movie/week?language=en-US', token).catch(() => ({ results: [] })),
      tmdb('/trending/tv/week?language=en-US', token).catch(() => ({ results: [] })),
    ]);

    // Which tracked services carry each title, from the lists themselves.
    const onMap = new Map();
    for (const [k, , xs] of lists) for (const x of xs) {
      const s = onMap.get(x.id) || []; if (!s.includes(k)) s.push(k); onMap.set(x.id, s);
    }

    const services = {};
    for (const [k, ty, xs] of lists) {
      services[k] = services[k] || { movie: [], tv: [] };
      // Backdrops are only shown for the first few in each list; drop the rest to keep the payload small.
      services[k][ty] = xs.slice(0, 500).map((x, i) => ({ ...x, backdrop: i < 40 ? x.backdrop : null, on: onMap.get(x.id) || [k] }));
    }

    const streamingIds = new Set(onMap.keys());
    const theaters = (nowPlaying.results || []).filter(keep)
      .filter(x => !streamingIds.has(`movie/${x.id}`))
      .sort((a, b) => (b.popularity || 0) - (a.popularity || 0))
      .slice(0, 12).map(x => item(x, 'movie'));

    // Trending this week, limited to titles streaming on a tracked service.
    const trend = (r, ty) => (r.results || []).map(x => `${ty}/${x.id}`).filter(id => streamingIds.has(id));
    const trending = { movie: trend(trendM, 'movie'), tv: trend(trendT, 'tv') };

    res.setHeader('Cache-Control', 'public, s-maxage=86400, stale-while-revalidate=86400');
    res.status(200).json({ updated: new Date().toISOString(), services, theaters, trending });
  } catch (e) {
    res.setHeader('Cache-Control', 'no-store');
    res.status(502).json({ error: 'Catalog refresh failed' });
  }
}
