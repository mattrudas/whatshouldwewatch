// "Something like X": find the title someone mentions, then TMDB's recommendations for it,
// with the tracked US streaming services each recommendation is on.
// GET /api/similar?q=Magnolia[&type=movie|tv]   or   /api/similar?id=movie/123 (exact title)

import { SERVICES, genresOf, tmdb, providerIds } from './_shared.js';

const norm = s => String(s || '').toLowerCase().replace(/&/g, 'and').replace(/[^a-z0-9]+/g, ' ').trim();

async function findTitle(q, type, token) {
  const r = await tmdb(`/search/multi?${new URLSearchParams({ query: q, include_adult: 'false', language: 'en-US' })}`, token);
  let xs = (r.results || []).filter(x => (x.media_type === 'movie' || x.media_type === 'tv') && (x.poster_path || x.backdrop_path));
  if (type) xs = xs.filter(x => x.media_type === type).concat(xs.filter(x => x.media_type !== type));
  const want = norm(q);
  const exact = xs.filter(x => norm(x.title || x.name) === want);
  const pool = exact.length ? exact : xs;
  // Among equal names, prefer the one people know (most votes).
  return pool.sort((a, b) => (exact.length ? (b.vote_count || 0) - (a.vote_count || 0) : 0))[0] || null;
}

export default async function handler(req, res) {
  const token = process.env.TMDB_TOKEN;
  if (!token) { res.status(500).json({ error: 'TMDB_TOKEN is not set' }); return }
  const u = new URL(req.url, 'http://localhost');
  const q = (u.searchParams.get('q') || '').trim().slice(0, 100);
  const type = ['movie', 'tv'].includes(u.searchParams.get('type')) ? u.searchParams.get('type') : '';
  const idm = /^(movie|tv)\/(\d{1,9})$/.exec(u.searchParams.get('id') || '');

  // ?find=1: plain title lookup for search ("fight club"), with where the best match streams.
  if (u.searchParams.get('find') && q.length >= 2) {
    try {
      const r = await tmdb(`/search/multi?${new URLSearchParams({ query: q, include_adult: 'false', language: 'en-US' })}`, token);
      const want = norm(q);
      let xs = (r.results || []).filter(x => (x.media_type === 'movie' || x.media_type === 'tv') && (x.poster_path || x.backdrop_path) && !x.adult);
      // Exact names first (most-voted first among them), then TMDB's own order.
      xs = xs.map((x, i) => ({ x, i, ex: norm(x.title || x.name) === want })).sort((a, b) => (b.ex - a.ex) || (a.ex && b.ex ? (b.x.vote_count || 0) - (a.x.vote_count || 0) : a.i - b.i)).slice(0, 4);
      const { ids } = await providerIds(token);
      const byProvider = Object.fromEntries(Object.entries(ids).map(([k, id]) => [id, k]));
      const matches = await Promise.all(xs.map(async ({ x, ex }) => {
        const ty = x.media_type;
        const wp = await tmdb(`/${ty}/${x.id}/watch/providers`, token).catch(() => ({ results: {} }));
        const us = (wp.results && wp.results.US) || {};
        const on = [...new Set([...(us.flatrate || []), ...(us.ads || [])].map(p => byProvider[p.provider_id]).filter(Boolean))];
        return { id: `${ty}/${x.id}`, t: x.title || x.name, ty, y: (x.release_date || x.first_air_date || '').slice(0, 4) || null, exact: ex,
          g: genresOf(x), poster: x.poster_path || null, backdrop: x.backdrop_path || null, on, rent: !on.length && !!((us.rent || []).length || (us.buy || []).length) };
      }));
      res.setHeader('Cache-Control', 'public, s-maxage=86400, stale-while-revalidate=86400');
      res.status(200).json({ matches });
    } catch (e) {
      res.setHeader('Cache-Control', 'no-store');
      res.status(502).json({ error: 'Lookup failed' });
    }
    return;
  }
  if (!idm && q.length < 2) { res.status(400).json({ error: 'q or id is required' }); return }

  try {
    const src = idm
      ? await tmdb(`/${idm[1]}/${idm[2]}?language=en-US`, token).then(x => ({ ...x, media_type: idm[1] })).catch(() => null)
      : await findTitle(q, type, token);
    if (!src) {
      res.setHeader('Cache-Control', 'public, s-maxage=86400');
      res.status(200).json({ source: null, recs: [] });
      return;
    }
    const ty = src.media_type;
    const [{ ids }, recA, simA] = await Promise.all([
      providerIds(token),
      tmdb(`/${ty}/${src.id}/recommendations?language=en-US&page=1`, token).catch(() => ({ results: [] })),
      tmdb(`/${ty}/${src.id}/similar?language=en-US&page=1`, token).catch(() => ({ results: [] })),
    ]);
    const byProvider = Object.fromEntries(Object.entries(ids).map(([k, id]) => [id, k]));

    // Recommendations first (they're better), topped up with "similar" titles.
    const seen = new Set();
    const cands = [...(recA.results || []), ...(simA.results || [])]
      .filter(x => (x.poster_path || x.backdrop_path) && (x.vote_count || 0) >= 30 && !x.adult)
      .filter(x => { const id = `${x.media_type || ty}/${x.id}`; if (seen.has(id)) return false; seen.add(id); return true })
      .slice(0, 18);

    const recs = await Promise.all(cands.map(async (x, i) => {
      const rty = x.media_type === 'tv' || x.media_type === 'movie' ? x.media_type : ty;
      const wp = await tmdb(`/${rty}/${x.id}/watch/providers`, token).catch(() => ({ results: {} }));
      const us = (wp.results && wp.results.US) || {};
      const on = [...new Set((us.flatrate || []).map(p => byProvider[p.provider_id]).filter(Boolean))];
      return {
        id: `${rty}/${x.id}`, t: x.title || x.name, ty: rty,
        y: (x.release_date || x.first_air_date || '').slice(0, 4) || null,
        g: genresOf(x), poster: x.poster_path || null, backdrop: x.backdrop_path || null,
        on, rent: !on.length && !!((us.rent || []).length || (us.buy || []).length), rank: i,
      };
    }));

    res.setHeader('Cache-Control', 'public, s-maxage=604800, stale-while-revalidate=86400');
    res.status(200).json({
      source: { id: `${ty}/${src.id}`, t: src.title || src.name, ty, y: (src.release_date || src.first_air_date || '').slice(0, 4) || null, poster: src.poster_path || null, g: genresOf(src) },
      recs,
    });
  } catch (e) {
    res.setHeader('Cache-Control', 'no-store');
    res.status(502).json({ error: 'Lookup failed' });
  }
}
