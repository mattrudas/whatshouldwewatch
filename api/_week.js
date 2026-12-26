// Shared helpers for the "New this week" pages (files starting with _ are not routes on Vercel).
// A week runs Monday to Sunday, US Eastern, and is named by its Monday (YYYY-MM-DD).
//
// What counts as new on a service that week, from TMDB's US where-to-watch data:
// - Shows: a season (or a brand-new series) whose first episode airs that week. Weekly episodes of a
//   season that started earlier don't count. Talk shows and news are left out.
// - Movies: a digital release that week on a subscription service (streaming originals and
//   films arriving after theaters). Older library movies that a service licenses are NOT caught:
//   TMDB doesn't record the day a service adds them.
// TMDB only knows which service carries a title today, so archive weeks reflect current availability.
import { SERVICES, tmdb, providerIds } from './_shared.js';
import { pool } from './_util.js';
import { handPicked, detected } from './_arrivals.js';

export const NAMES = { netflix: 'Netflix', max: 'HBO Max', prime: 'Prime Video', disney: 'Disney+', hulu: 'Hulu', apple: 'Apple TV', para: 'Paramount+', peacock: 'Peacock' };
export const KEYS = Object.keys(SERVICES);
export const ARCHIVE_WEEKS = 8; // how far back the dated pages go

const DAY = 864e5;
const iso = d => d.toISOString().slice(0, 10);
const addDays = (s, n) => iso(new Date(Date.parse(s + 'T12:00:00Z') + n * DAY));

// The Monday of the current week, Eastern time.
export function thisMonday(now = Date.now()) {
  const et = new Date(now).toLocaleDateString('en-CA', { timeZone: 'America/New_York' });
  const dow = new Date(et + 'T12:00:00Z').getUTCDay(); // 0 = Sunday
  return addDays(et, -((dow + 6) % 7));
}
export const weekEnd = mon => addDays(mon, 6);
export const isMonday = s => /^\d{4}-\d{2}-\d{2}$/.test(s) && new Date(s + 'T12:00:00Z').getUTCDay() === 1;
// Past weeks that get their own page, newest first (not the current one).
export const archiveWeeks = (now = Date.now()) => Array.from({ length: ARCHIVE_WEEKS }, (_, i) => addDays(thisMonday(now), -7 * (i + 1)));

// "Dec 14–20" or "Dec 28–Jan 3"
export function range(mon) {
  const a = new Date(mon + 'T12:00:00Z'), b = new Date(weekEnd(mon) + 'T12:00:00Z');
  const m = d => d.toLocaleDateString('en-US', { timeZone: 'UTC', month: 'short' });
  return m(a) === m(b) ? `${m(a)} ${a.getUTCDate()}–${b.getUTCDate()}` : `${m(a)} ${a.getUTCDate()}–${m(b)} ${b.getUTCDate()}`;
}

const safe = (path, token) => tmdb(path, token).catch(() => null);

const PER_SERVICE = 40; // shows checked per service (most popular first)
const MOVIES_PER_SERVICE = 20;

// Everything new on the tracked services in the week starting `mon`.
// -> { week, end, logos: {k: path}, items: [{ id, t, ty, y, kind: 'series'|'season'|'movie'|'added', sn, day, poster, backdrop, ov, pop, lang, votes, on: [k] }] }
export async function getWeek(mon, token) {
  const end = weekEnd(mon);
  const { ids, logos } = await providerIds(token);
  const base = { watch_region: 'US', with_watch_monetization_types: 'flatrate', include_adult: 'false', language: 'en-US', sort_by: 'popularity.desc' };

  // 1. Candidates per service.
  const lists = await pool(KEYS.flatMap(k => [
    () => Promise.all([1, 2].map(p => safe(`/discover/tv?${new URLSearchParams({ ...base, with_watch_providers: String(ids[k]), 'air_date.gte': mon, 'air_date.lte': end, without_genres: '10767,10763', page: String(p) })}`, token)))
      .then(ps => ['tv', k, ps.flatMap(p => (p && p.results) || []).slice(0, PER_SERVICE)]),
    () => safe(`/discover/movie?${new URLSearchParams({ ...base, region: 'US', with_watch_providers: String(ids[k]), with_release_type: '4', 'release_date.gte': mon, 'release_date.lte': end })}`, token)
      .then(p => ['movie', k, ((p && p.results) || []).slice(0, MOVIES_PER_SERVICE)]),
  ]), 8);

  // 2. Merge titles that are on more than one service.
  const found = new Map();
  for (const [ty, k, xs] of lists) for (const x of xs) {
    if (x.adult || !(x.poster_path || x.backdrop_path)) continue;
    const id = `${ty}/${x.id}`;
    if (!found.has(id)) found.set(id, { x, ty, on: [] });
    if (!found.get(id).on.includes(k)) found.get(id).on.push(k);
  }

  // 3. Check each one: shows need a season starting this week; movies need their US digital date.
  const checked = await pool([...found].map(([id, f]) => async () => {
    const { x, ty, on } = f;
    let day = null, kind = ty === 'movie' ? 'movie' : null, sn = null;
    if (ty === 'tv') {
      const d = await safe(`/tv/${x.id}?language=en-US`, token);
      const s = d && (d.seasons || []).find(s => s.season_number > 0 && s.air_date && s.air_date >= mon && s.air_date <= end);
      if (!s) return null;
      day = s.air_date; sn = s.season_number; kind = s.season_number === 1 ? 'series' : 'season';
    } else {
      const r = await safe(`/movie/${x.id}/release_dates`, token);
      const us = r && (r.results || []).find(c => c.iso_3166_1 === 'US');
      const dig = us && us.release_dates.map(d => (d.release_date || '').slice(0, 10)).filter((d, i) => us.release_dates[i].type === 4 && d >= mon && d <= end).sort()[0];
      day = dig || ((x.release_date >= mon && x.release_date <= end) ? x.release_date : null);
      if (!day) return null;
    }
    const date = x.release_date || x.first_air_date || '';
    return {
      id, t: x.title || x.name, ty, y: date.slice(0, 4) || null, kind, sn, day,
      poster: x.poster_path || null, backdrop: x.backdrop_path || null,
      ov: x.overview || '', pop: Math.round(x.popularity || 0), lang: x.original_language || null, votes: x.vote_count || 0, on: KEYS.filter(k => on.includes(k)),
    };
  }), 12);

  const byId = new Map(checked.filter(Boolean).map(x => [x.id, x]));
  const add = (x, svc) => {
    const have = byId.get(x.id);
    if (have) { if (!have.on.includes(svc)) have.on.push(svc); if (x.day < have.day) have.day = x.day; if (x.feat) have.feat = true; return }
    byId.set(x.id, { ...x, on: [svc] });
  };

  // 4. Hand-picked arrivals for this week (data/arrivals.json): announced lineups, matched to TMDB for art.
  const hand = await pool(handPicked(mon).filter(h => KEYS.includes(h.svc) && h.t && h.day >= mon && h.day <= end).map(h => async () => {
    // ty unknown: search movies and shows together and take the best match.
    let ty = h.ty === 'tv' || h.ty === 'movie' ? h.ty : null;
    let x = h.id && ty ? await safe(`/${ty}/${h.id}?language=en-US`, token) : null;
    if (!x && ty) {
      const yq = h.y ? (ty === 'movie' ? `&primary_release_year=${h.y}` : `&first_air_date_year=${h.y}`) : '';
      const s = await safe(`/search/${ty}?query=${encodeURIComponent(h.t)}${yq}&include_adult=false&language=en-US`, token);
      x = s && (s.results || [])[0];
    } else if (!x) {
      const s = await safe(`/search/multi?query=${encodeURIComponent(h.t)}&include_adult=false&language=en-US`, token);
      // Unknown titles are new releases, so only accept a recent (or undated) match, never an older namesake.
      const minY = String(Number(mon.slice(0, 4)) - 1);
      x = s && (s.results || []).find(r => (r.media_type === 'movie' || r.media_type === 'tv') && (!(r.release_date || r.first_air_date) || (r.release_date || r.first_air_date).slice(0, 4) >= minY));
      if (x) ty = x.media_type;
    }
    if (!x || !ty) return null;
    const date = x.release_date || x.first_air_date || '';
    return [{
      id: `${ty}/${x.id}`, t: (x.title || x.name || '').toLowerCase() === h.t.toLowerCase() ? h.t : (x.title || x.name || h.t), ty, y: date.slice(0, 4) || null,
      kind: ty === 'movie' ? 'movie' : h.sn ? (h.sn === 1 ? 'series' : 'season') : 'added', sn: h.sn || null, day: h.day, ...(h.feature && { feat: true }),
      poster: x.poster_path || null, backdrop: x.backdrop_path || null, ov: x.overview || '', pop: Math.round(x.popularity || 0),
      lang: x.original_language || null, votes: x.vote_count || 0,
    }, h.svc];
  }), 6);
  for (const h of hand) if (h) add(h[0], h[1]);

  // 5. Detected arrivals (daily catalog walk): new to the service this week, including library additions.
  // Obscure titles stay out: they need some ratings, or to be recent.
  const recent = String(Number(mon.slice(0, 4)) - 1);
  for (const d of await detected(mon, end)) {
    if (d.votes < 20 && !(d.y && d.y >= recent)) continue;
    if (!d.poster && !d.backdrop) continue;
    add({ id: d.id, t: d.t, ty: d.ty, y: d.y, kind: d.ty === 'movie' ? 'movie' : 'added', sn: null, day: d.day, poster: d.poster, backdrop: d.backdrop, ov: d.ov || '', pop: d.pop || 0, lang: d.lang || null, votes: d.votes || 0 }, d.svc);
  }

  const items = [...byId.values()].map(x => ({ ...x, on: KEYS.filter(k => x.on.includes(k)) }))
    .sort((a, b) => a.day.localeCompare(b.day) || b.pop - a.pop);
  return { week: mon, end, updated: new Date().toISOString(), logos, items };
}
