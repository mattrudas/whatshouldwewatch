// Daily catalog for the home page, built from TMDB.
// GET /api/catalog -> popular movies and shows on each service (US), movies now in theaters,
// this week's trending titles, and every tracked service each title streams on.
// Cached at the edge for 24 hours, so the first visitor each day triggers a fresh pull.

const API = 'https://api.themoviedb.org/3';

// Our service keys, TMDB watch-provider ids (US) and name fallbacks.
const SERVICES = {
  netflix: [8, /^netflix$/i],
  max: [1899, /^(hbo )?max$/i],
  prime: [9, /^amazon prime video$/i],
  disney: [337, /^disney (plus|\+)$/i],
  hulu: [15, /^hulu$/i],
  apple: [350, /^apple tv\+?$/i],
  para: [531, /^paramount(\+| plus)/i],
  peacock: [386, /^peacock( premium)?/i],
};

// TMDB genre ids -> the site's genres (first match is the main genre).
const GENRE = {
  28: 'Action', 12: 'Action', 10759: 'Action', 10752: 'Action', 37: 'Action',
  35: 'Comedy',
  80: 'Crime',
  99: 'Documentary', 10763: 'Documentary',
  18: 'Drama', 36: 'Drama', 10402: 'Drama', 10770: 'Drama', 10766: 'Drama', 10768: 'Drama',
  16: 'Family & Animation', 10751: 'Family & Animation', 10762: 'Family & Animation',
  27: 'Horror',
  10764: 'Reality & Game', 10767: 'Reality & Game',
  10749: 'Romance',
  878: 'Sci-Fi & Fantasy', 14: 'Sci-Fi & Fantasy', 10765: 'Sci-Fi & Fantasy',
  53: 'Thriller', 9648: 'Thriller',
};
const HOLIDAY = /\b(christmas|xmas|santa|holiday|holidays|hanukkah|noel|north pole|mistletoe|grinch|elves|elf)\b/i;

async function tmdb(path, token) {
  const r = await fetch(API + path, { headers: { Authorization: `Bearer ${token}`, accept: 'application/json' } });
  if (!r.ok) throw new Error(`TMDB ${r.status} ${path}`);
  return r.json();
}

function genresOf(x) {
  const out = [];
  if (HOLIDAY.test(`${x.title || x.name || ''} ${x.overview || ''}`)) out.push('Holiday');
  for (const id of x.genre_ids || []) { const g = GENRE[id]; if (g && !out.includes(g)) out.push(g) }
  return out.slice(0, 3);
}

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

async function providerIds(token) {
  const [m, t] = await Promise.all([
    tmdb('/watch/providers/movie?watch_region=US&language=en-US', token),
    tmdb('/watch/providers/tv?watch_region=US&language=en-US', token),
  ]);
  const all = [...(m.results || []), ...(t.results || [])];
  const ids = {};
  for (const [k, [id, re]] of Object.entries(SERVICES)) {
    const hit = all.find(p => p.provider_id === id) || all.find(p => re.test(p.provider_name || ''));
    ids[k] = hit ? hit.provider_id : id;
  }
  return ids;
}

async function discover(ty, provider, token) {
  const q = new URLSearchParams({
    watch_region: 'US', with_watch_providers: String(provider), with_watch_monetization_types: 'flatrate',
    sort_by: 'popularity.desc', include_adult: 'false', language: 'en-US', page: '1',
  });
  const j = await tmdb(`/discover/${ty}?${q}`, token);
  return (j.results || []).filter(keep).map(x => item(x, ty));
}

export default async function handler(req, res) {
  const token = process.env.TMDB_TOKEN;
  if (!token) { res.status(500).json({ error: 'TMDB_TOKEN is not set' }); return }

  try {
    const ids = await providerIds(token);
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
      services[k][ty] = xs.slice(0, 20).map(x => ({ ...x, on: onMap.get(x.id) || [k] }));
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
