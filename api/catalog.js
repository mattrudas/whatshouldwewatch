// Daily catalog for the home page, built from TMDB.
// GET /api/catalog -> popular movies and shows on each service (US), movies now in theaters,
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

async function discover(ty, provider, token) {
  const q = new URLSearchParams({
    watch_region: 'US', with_watch_providers: String(provider), with_watch_monetization_types: 'flatrate',
    sort_by: 'popularity.desc', include_adult: 'false', language: 'en-US', page: '1',
  });
  const p2 = new URLSearchParams(q); p2.set('page', '2');
  const [a, b] = await Promise.all([tmdb(`/discover/${ty}?${q}`, token), tmdb(`/discover/${ty}?${p2}`, token).catch(() => ({ results: [] }))]);
  return [...(a.results || []), ...(b.results || [])].filter(keep).map(x => item(x, ty));
}

export default async function handler(req, res) {
  const token = process.env.TMDB_TOKEN;
  if (!token) { res.status(500).json({ error: 'TMDB_TOKEN is not set' }); return }

  try {
    const { ids } = await providerIds(token);
    const keys = Object.keys(SERVICES);

    const [lists, nowPlaying, trendM, trendT] = await Promise.all([
      Promise.all(keys.flatMap(k => ['movie', 'tv'].map(ty => discover(ty, ids[k], token).then(xs => [k, ty, xs]).catch(() => [k, ty, []])))),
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
      services[k][ty] = xs.slice(0, 40).map(x => ({ ...x, on: onMap.get(x.id) || [k] }));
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
