// Daily catalog for the home page, built from TMDB.
// GET /api/catalog -> the 500 most popular movies and shows on each service (US), movies now in theaters,
// this week's trending titles, today's rising titles, and every tracked service each title streams on.
// Cached at the edge for 24 hours, so the first visitor each day triggers a fresh pull.

import { SERVICES, genresOf, tmdb, providerIds } from './_shared.js';
import { pool } from './_util.js';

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
// New and Korean titles often have few ratings yet; they only need artwork.
const keepNew = x => (x.poster_path || x.backdrop_path) && !x.adult;
const EXTRA_PAGES = 2;
const day = n => new Date(Date.now() + n * 864e5).toISOString().slice(0, 10);

// Extra lists per service: reality shows with an episode out in the last two weeks (or due this week),
// and the most popular Korean movies and shows.
function extraJobs(ty, provider, token, kind) {
  return Array.from({ length: EXTRA_PAGES }, (_, n) => () => {
    const q = new URLSearchParams({
      watch_region: 'US', with_watch_providers: String(provider), with_watch_monetization_types: 'flatrate',
      sort_by: 'popularity.desc', include_adult: 'false', language: 'en-US', page: String(n + 1),
      ...(kind === 'reality'
        ? { with_genres: '10764', without_genres: '10767,10763', 'air_date.gte': day(-14), 'air_date.lte': day(7) }
        : { with_original_language: 'ko' }),
    });
    return page(`/discover/${ty}?${q}`, token);
  });
}

const PAGES = 25; // 20 per page -> up to 500 titles per service and type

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

    // Extra lists: [service, type, kind] -> pages.
    const extraCombos = keys.flatMap(k => [[k, 'tv', 'reality'], [k, 'tv', 'korean'], [k, 'movie', 'korean']]);
    const [lists, nowPlaying, trendM, trendT, trendDeep, extraPages, weekM, dayM, dayT] = await Promise.all([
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
      // Deeper trending list (top 100 shows this week) for spotting new and trending reality.
      pool([1, 2, 3, 4, 5].map(n => () => page(`/trending/tv/week?language=en-US&page=${n}`, token)), 5),
      pool(extraCombos.flatMap(([k, ty, kind]) => extraJobs(ty, ids[k], token, kind)), 8),
      // For "Trending today": today's top 60 against this week's top 100.
      pool([1, 2, 3, 4, 5].map(n => () => page(`/trending/movie/week?language=en-US&page=${n}`, token)), 5),
      pool([1, 2, 3].map(n => () => page(`/trending/movie/day?language=en-US&page=${n}`, token)), 3),
      pool([1, 2, 3].map(n => () => page(`/trending/tv/day?language=en-US&page=${n}`, token)), 3),
    ]);

    // Reality shows with new episodes are flagged (nw) and ranked first in the Reality row; extra
    // reality and Korean titles that missed the main lists are added at the end of their service's list.
    // "New" means airing now AND either trending this week or premiered in the last six months, so
    // long-running daily shows (game shows, wrestling) don't crowd out new seasons and new series.
    const trendingTv = new Set(trendDeep.flatMap(p => (p && p.results) || []).map(x => `tv/${x.id}`));
    const recent = day(-183);
    const fresh = new Set();
    const extras = {};
    extraCombos.forEach(([k, ty, kind], c) => {
      const xs = extraPages.slice(c * EXTRA_PAGES, (c + 1) * EXTRA_PAGES).flatMap(p => (p && p.results) || []).filter(keepNew);
      if (kind === 'reality') xs.filter(x => trendingTv.has(`tv/${x.id}`) || (x.first_air_date || '') >= recent).forEach(x => fresh.add(`tv/${x.id}`));
      (extras[`${k}|${ty}`] = extras[`${k}|${ty}`] || []).push(...xs);
    });
    for (const L of lists) {
      const [k, ty, xs] = L;
      const have = new Set(xs.map(x => x.id));
      for (const x of extras[`${k}|${ty}`] || []) { const it = item(x, ty); if (!have.has(it.id)) { have.add(it.id); xs.push(it) } }
      for (const x of xs) if (fresh.has(x.id) && x.g.includes('Reality & Game')) x.nw = 1;
    }

    // Which tracked services carry each title, from the lists themselves.
    const onMap = new Map();
    for (const [k, , xs] of lists) for (const x of xs) {
      const s = onMap.get(x.id) || []; if (!s.includes(k)) s.push(k); onMap.set(x.id, s);
    }

    const services = {};
    for (const [k, ty, xs] of lists) {
      services[k] = services[k] || { movie: [], tv: [] };
      // Backdrops are only shown for the first few in each list; drop the rest to keep the payload small.
      services[k][ty] = xs.slice(0, 600).map((x, i) => ({ ...x, backdrop: i < 40 ? x.backdrop : null, on: onMap.get(x.id) || [k] }));
    }

    const streamingIds = new Set(onMap.keys());
    const theaters = (nowPlaying.results || []).filter(keep)
      .filter(x => !streamingIds.has(`movie/${x.id}`))
      .sort((a, b) => (b.popularity || 0) - (a.popularity || 0))
      .slice(0, 12).map(x => item(x, 'movie'));

    // Trending this week, limited to titles streaming on a tracked service.
    const trend = (r, ty) => (r.results || []).map(x => `${ty}/${x.id}`).filter(id => streamingIds.has(id));
    const trending = { movie: trend(trendM, 'movie'), tv: trend(trendT, 'tv') };

    // Trending today: what's getting attention today, climbers first. TMDB's daily list counts the last day's
    // activity (views, ratings, watchlist adds) and the weekly list the last seven, so a title ranked higher today
    // than this week is gaining; a title missing from this week's top 100 counts as rank 100. Climbers lead, by
    // how far they climbed; the rest of today's list follows in order. Streaming titles only, and the week's top
    // 10 (already the home page's Top 10) is left out.
    const ranks = pages => { const m = new Map(); pages.flatMap(p => (p && p.results) || []).forEach((x, i) => { if (!m.has(x.id)) m.set(x.id, i) }); return m };
    const rise = (dayPages, weekPages, ty) => {
      const d = ranks(dayPages), w = ranks(weekPages), top = new Set(trending[ty].slice(0, 10));
      return [...d].map(([id, r]) => ({ id: `${ty}/${id}`, tid: id, ty, r, out: !w.has(id), up: Math.max(0, (w.has(id) ? w.get(id) : 100) - r) }))
        .filter(x => streamingIds.has(x.id) && !top.has(x.id))
        .sort((a, b) => b.up - a.up || a.r - b.r).slice(0, 20);
    };
    const riseM = rise(dayM, weekM, 'movie'), riseT = rise(dayT, trendDeep, 'tv');

    // Why each one is trending, shown on its card: a release in the last week or so when there is one
    // (new episode, new season, new series, new to streaming), otherwise how far it climbed. Blank if neither.
    const since = day(-7), since21 = day(-21), today = day(0);
    const why = {};
    await pool([...riseM, ...riseT].map(x => async () => {
      let l = '';
      if (x.ty === 'tv') {
        const d = await page(`/tv/${x.tid}`, token, 2);
        const e = d && d.last_episode_to_air;
        if (e && e.air_date >= since && e.air_date <= today) l = e.episode_number !== 1 ? 'New episode' : e.season_number > 1 ? 'New season' : 'New series';
      } else {
        const d = await page(`/movie/${x.tid}/release_dates`, token, 2);
        const us = ((d && d.results) || []).find(r => r.iso_3166_1 === 'US');
        const dig = ((us && us.release_dates) || []).filter(r => r.type === 4).map(r => (r.release_date || '').slice(0, 10));
        if (dig.some(t => t >= since21 && t <= today)) l = 'New to streaming';
      }
      if (!l && x.out) l = 'Rising fast';
      else if (!l && x.up >= 5) l = `Up ${x.up} today`;
      if (l) why[x.id] = l;
    }), 8);
    const rising = { movie: riseM.map(x => x.id), tv: riseT.map(x => x.id), why };

    res.setHeader('Cache-Control', 'public, s-maxage=86400, stale-while-revalidate=86400');
    res.status(200).json({ updated: new Date().toISOString(), services, theaters, trending, rising });
  } catch (e) {
    res.setHeader('Cache-Control', 'no-store');
    res.status(502).json({ error: 'Catalog refresh failed' });
  }
}
