// Looks up one title on TMDB and returns its poster and backdrop paths.
// GET /api/tmdb?title=Dig&type=tv[&year=2026]   or   /api/tmdb?id=tv/123456
// Add &full=1 for the title page: overview, tagline, year, runtime or seasons, genres, cast, director or creators.
// GET /api/tmdb?providers=1  -> logo paths for the streaming services on the site.
// The TMDB token stays on the server (Vercel env var TMDB_TOKEN).
import { nextEpisode } from './_shared.js';

const API = 'https://api.themoviedb.org/3';

const norm = s => String(s || '')
  .toLowerCase()
  .replace(/&/g, 'and')
  .replace(/[–—]/g, '-')
  .replace(/[^a-z0-9]+/g, ' ')
  .trim();

async function tmdb(path, token) {
  const r = await fetch(API + path, {
    headers: { Authorization: `Bearer ${token}`, accept: 'application/json' },
  });
  if (!r.ok) throw new Error(`TMDB ${r.status}`);
  return r.json();
}

// Best match: exact title with a poster, then any result with a poster, then the first result.
function pick(results, title) {
  const want = norm(title);
  const withArt = results.filter(x => x.poster_path || x.backdrop_path);
  return (
    withArt.find(x => norm(x.title || x.name) === want) ||
    withArt[0] ||
    results[0] ||
    null
  );
}

async function search(type, title, year, token) {
  const q = new URLSearchParams({ query: title, include_adult: 'false', language: 'en-US' });
  if (year) q.set(type === 'tv' ? 'first_air_date_year' : 'year', year);
  const j = await tmdb(`/search/${type}?${q}`, token);
  return j.results || [];
}

// TMDB watch-provider ids for each service on the site (US), with name fallbacks.
const PROVIDERS = {
  netflix: [8, /^netflix$/i],
  max: [1899, /^(hbo )?max$/i],
  prime: [9, /^amazon prime video$/i],
  disney: [337, /^disney (plus|\+)$/i],
  hulu: [15, /^hulu$/i],
  apple: [350, /^apple tv\+?$/i],
  para: [531, /^paramount(\+| plus)/i],
  peacock: [386, /^peacock( premium)?$/i],
  espn: [-1, /^espn( plus|\+)?$/i], // sports only
  ytv: [-1, /^youtube tv$/i], // sports only
  fubo: [257, /^fubo ?tv$|^fubo$/i], // sports only
};

async function providers(token) {
  const [m, t] = await Promise.all([
    tmdb('/watch/providers/movie?watch_region=US&language=en-US', token),
    tmdb('/watch/providers/tv?watch_region=US&language=en-US', token),
  ]);
  const all = [...(m.results || []), ...(t.results || [])];
  const out = {};
  for (const [k, [id, re]] of Object.entries(PROVIDERS)) {
    const hit = all.find(p => p.provider_id === id) || all.find(p => re.test(p.provider_name || ''));
    out[k] = hit && hit.logo_path ? hit.logo_path : null;
  }
  return out;
}

export default async function handler(req, res) {
  const token = process.env.TMDB_TOKEN;
  if (!token) {
    res.status(500).json({ error: 'TMDB_TOKEN is not set' });
    return;
  }

  const u = new URL(req.url, 'http://localhost');
  const title = (u.searchParams.get('title') || '').trim().slice(0, 120);
  const type = u.searchParams.get('type') === 'tv' ? 'tv' : 'movie';
  const yearRaw = u.searchParams.get('year') || '';
  const year = /^\d{4}$/.test(yearRaw) ? yearRaw : '';
  const id = u.searchParams.get('id') || '';

  if (u.searchParams.get('providers')) {
    try {
      const logos = await providers(token);
      res.setHeader('Cache-Control', 'public, s-maxage=604800, stale-while-revalidate=86400');
      res.status(200).json(logos);
    } catch (e) {
      res.setHeader('Cache-Control', 'no-store');
      res.status(502).json({ error: 'Lookup failed' });
    }
    return;
  }

  try {
    let hit = null;
    let hitType = type;

    if (/^(movie|tv)\/\d{1,9}$/.test(id)) {
      hitType = id.split('/')[0];
      hit = await tmdb(`/${id}?language=en-US`, token);
    } else {
      if (!title) {
        res.status(400).json({ error: 'title is required' });
        return;
      }
      let results = await search(type, title, year, token);
      if (!results.length && year) results = await search(type, title, '', token);
      if (!results.length) {
        // Some charts mix up films and series; try the other kind once.
        const other = type === 'tv' ? 'movie' : 'tv';
        results = await search(other, title, '', token);
        if (results.length) hitType = other;
      }
      hit = pick(results, title);
    }

    let extra = {};
    if (hit && u.searchParams.get('full')) {
      const d = await tmdb(`/${hitType}/${hit.id}?language=en-US&append_to_response=credits`, token);
      const crew = (d.credits && d.credits.crew) || [];
      extra = {
        overview: d.overview || null,
        tagline: d.tagline || null,
        year: (d.release_date || d.first_air_date || '').slice(0, 4) || null,
        runtime: d.runtime || (d.episode_run_time && d.episode_run_time[0]) || null,
        seasons: d.number_of_seasons || null,
        genres: (d.genres || []).map(g => g.name),
        cast: ((d.credits && d.credits.cast) || []).slice(0, 6).map(c => ({ name: c.name, role: c.character || '', photo: c.profile_path || null })),
        by: hitType === 'tv'
          ? (d.created_by || []).map(c => c.name).slice(0, 3)
          : crew.filter(c => c.job === 'Director').map(c => c.name).slice(0, 3),
        rating: d.vote_count > 20 ? Math.round(d.vote_average * 10) / 10 : null,
        next: hitType === 'tv' ? nextEpisode(d) : null,
      };
      hit = { ...hit, poster_path: d.poster_path || hit.poster_path, backdrop_path: d.backdrop_path || hit.backdrop_path };
    }

    // A show that's still airing changes weekly, so cache it for a day rather than a week.
    res.setHeader('Cache-Control', `public, s-maxage=${extra.next ? 86400 : 604800}, stale-while-revalidate=86400`);
    res.status(200).json(
      hit
        ? {
            id: `${hitType}/${hit.id}`,
            title: hit.title || hit.name || null,
            poster: hit.poster_path || null,
            backdrop: hit.backdrop_path || null,
            ...extra,
          }
        : { id: null, title: null, poster: null, backdrop: null }
    );
  } catch (e) {
    res.setHeader('Cache-Control', 'no-store');
    res.status(502).json({ error: 'Lookup failed' });
  }
}
