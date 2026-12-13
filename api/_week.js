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

// Run async jobs with a cap on how many are in flight, to stay inside TMDB's rate limit.
async function pool(jobs, limit) {
  const out = new Array(jobs.length); let i = 0;
  await Promise.all(Array.from({ length: limit }, async () => { while (i < jobs.length) { const n = i++; out[n] = await jobs[n]() } }));
  return out;
}
const safe = (path, token) => tmdb(path, token).catch(() => null);

const PER_SERVICE = 40; // shows checked per service (most popular first)
const MOVIES_PER_SERVICE = 20;

// Everything new on the tracked services in the week starting `mon`.
// -> { week, end, logos: {k: path}, items: [{ id, t, ty, y, kind: 'series'|'season'|'movie', sn, day, poster, backdrop, ov, pop, on: [k] }] }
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
      ov: x.overview || '', pop: Math.round(x.popularity || 0), on: KEYS.filter(k => on.includes(k)),
    };
  }), 12);

  const items = checked.filter(Boolean).sort((a, b) => a.day.localeCompare(b.day) || b.pop - a.pop);
  return { week: mon, end, updated: new Date().toISOString(), logos, items };
}
