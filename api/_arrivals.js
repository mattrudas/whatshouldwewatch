// New arrivals on each service, beyond what TMDB's release dates can tell us (files starting with _ are not routes).
//
// 1. Detected (automatic): once a day the cron walks each service's whole US subscription catalog on TMDB and
//    records every title in the Supabase table `arrivals`. A title we haven't seen on that service before gets
//    today's date as its arrival day. Library additions (older films and shows a service licenses) and films
//    coming from theaters show up this way. The first 3 days after a service's first walk are the baseline:
//    those rows are marked baseline and never shown as new.
// 2. Hand-picked: data/arrivals.json, filled in each Monday from the services' announced lineups. Catches
//    titles before TMDB lists them on the service, and anything the walk misses.
//
// Needs SUPABASE_URL + SUPABASE_SERVICE_ROLE_KEY to write (cron) and SUPABASE_ANON_KEY to read (pages).
// Without them the week pages simply show what TMDB's dates give, as before.
import { readFileSync } from 'node:fs';
import { tmdb, providerIds, genresOf } from './_shared.js';
import { pool } from './_util.js';

const SB = () => (process.env.SUPABASE_URL || '').replace(/\/$/, '');
const etDay = (now = Date.now()) => new Date(now).toLocaleDateString('en-CA', { timeZone: 'America/New_York' });
const addDays = (s, n) => new Date(Date.parse(s + 'T12:00:00Z') + n * 864e5).toISOString().slice(0, 10);
const BASELINE_DAYS = 3;

// ---- Hand-picked ----
let HAND = {};
try { HAND = JSON.parse(readFileSync(new URL('../data/arrivals.json', import.meta.url), 'utf8')) } catch (e) { /* none yet */ }
export const handPicked = mon => (Array.isArray(HAND[mon]) ? HAND[mon] : []);

// ---- Reading (week pages) ----
// Detected arrivals between two days (inclusive): [{ svc, id, ty, day, t, y, poster, backdrop, ov, pop, votes }]
export async function detected(from, to) {
  const key = process.env.SUPABASE_ANON_KEY;
  if (!SB() || !key) return [];
  try {
    const q = new URLSearchParams({ select: 'svc,id,ty,first_seen,t,y,poster,backdrop,ov,pop,votes', baseline: 'eq.false', order: 'pop.desc', limit: '3000' });
    const r = await fetch(`${SB()}/rest/v1/arrivals?${q}&first_seen=gte.${from}&first_seen=lte.${to}`, { headers: { apikey: key, Authorization: `Bearer ${key}` } });
    if (!r.ok) return [];
    return (await r.json()).map(x => ({ ...x, day: x.first_seen }));
  } catch (e) { return [] }
}

// ---- Writing (daily cron) ----
const DISCOVER_MAX = 10000; // TMDB's discover stops at page 500 (20 a page)

async function get(path, token) {
  for (let i = 0; i < 3; i++) {
    try { return await tmdb(path, token) } catch (e) {
      if (!/TMDB (429|5\d\d)/.test(String(e.message))) return null;
      await new Promise(r => setTimeout(r, 1000 * (i + 1)));
    }
  }
  return null;
}

// Every title of one type on one service. Splits by date range when a range holds more than TMDB will page through.
async function walk(ty, provider, token) {
  const dk = ty === 'movie' ? 'primary_release_date' : 'first_air_date';
  const base = { watch_region: 'US', with_watch_providers: String(provider), with_watch_monetization_types: 'flatrate', include_adult: 'false', language: 'en-US', sort_by: `${dk}.desc` };
  const url = (r, p) => `/discover/${ty}?${new URLSearchParams({ ...base, ...(r ? { [`${dk}.gte`]: r[0], [`${dk}.lte`]: r[1] } : {}), page: String(p) })}`;
  const out = new Map(); let ok = true;
  async function range(r) {
    const first = await get(url(r, 1), token);
    if (!first) { ok = false; return }
    if (first.total_results > DISCOVER_MAX && r && r[0] !== r[1]) {
      const a = Date.parse(r[0]), b = Date.parse(r[1]), mid = new Date(a + Math.floor((b - a) / 864e5 / 2) * 864e5).toISOString().slice(0, 10);
      await range([r[0], mid]); await range([addDays(mid, 1), r[1]]); return;
    }
    const pages = Math.min(first.total_pages || 1, 500);
    const rest = await pool(Array.from({ length: pages - 1 }, (_, i) => () => get(url(r, i + 2), token)), 6);
    for (const p of [first, ...rest]) { if (!p) { ok = false; continue } for (const x of p.results || []) out.set(x.id, x) }
  }
  const first = await get(url(null, 1), token);
  if (!first) return { items: [], ok: false };
  if (first.total_results > DISCOVER_MAX) await range(['1870-01-01', addDays(etDay(), 400)]);
  else await range(null);
  return { items: [...out.values()], ok };
}

async function sb(path, init = {}) {
  const key = process.env.SUPABASE_SERVICE_ROLE_KEY;
  return fetch(`${SB()}/rest/v1/${path}`, { ...init, headers: { apikey: key, Authorization: `Bearer ${key}`, 'Content-Type': 'application/json', ...(init.headers || {}) } });
}

// Walk every service and record titles we haven't seen there before. -> { [svc]: { seen, added, baseline, ok } }
export async function snapshot(token, services) {
  if (!SB() || !process.env.SUPABASE_SERVICE_ROLE_KEY) return { skipped: 'Supabase service key not set' };
  const today = etDay();
  const { ids } = await providerIds(token);
  const report = {};
  for (const svc of services) {
    // Baseline: the first few days after this service's first walk.
    const r = await sb(`arrivals?svc=eq.${svc}&select=first_seen&order=first_seen.asc&limit=1`);
    const firstDay = r.ok ? ((await r.json())[0] || {}).first_seen : null;
    if (!r.ok) { report[svc] = { error: `read ${r.status}` }; continue }
    const baseline = !firstDay || today < addDays(firstDay, BASELINE_DAYS);
    const rows = [], lib = [];
    let ok = true;
    for (const ty of ['movie', 'tv']) {
      const w = await walk(ty, ids[svc], token);
      ok = ok && w.ok;
      for (const x of w.items) {
        const date = x.release_date || x.first_air_date || '';
        rows.push({
          svc, id: `${ty}/${x.id}`, ty, first_seen: today, baseline,
          t: x.title || x.name || '', y: date.slice(0, 4) || null, poster: x.poster_path || null, backdrop: x.backdrop_path || null,
          ov: (x.overview || '').slice(0, 400), pop: Math.round(x.popularity || 0), votes: x.vote_count || 0,
        });
        // The full library, for search: refreshed every walk (genres, popularity, last day seen on the service).
        lib.push({ svc, id: `${ty}/${x.id}`, ty, t: x.title || x.name || '', y: date.slice(0, 4) || null, poster: x.poster_path || null, backdrop: x.backdrop_path || null, g: genresOf(x), pop: Math.round(x.popularity || 0), votes: x.vote_count || 0, last_seen: today });
      }
    }
    // Insert, skipping titles already recorded for this service (their first_seen stays as it was).
    let added = 0, failed = 0;
    for (let i = 0; i < rows.length; i += 500) {
      const w = await sb('arrivals?on_conflict=svc,id', { method: 'POST', headers: { Prefer: 'resolution=ignore-duplicates,return=representation' }, body: JSON.stringify(rows.slice(i, i + 500)) });
      if (w.ok) added += (await w.json()).length; else { failed++; if (!report._err) report._err = `arrivals ${w.status} ${(await w.text().catch(() => '')).slice(0, 160)}` }
    }
    // Library: insert or refresh every title (unlike arrivals, existing rows are updated).
    let libFailed = 0, libErr = '';
    for (let i = 0; i < lib.length; i += 500) {
      const w = await sb('catalog_titles?on_conflict=svc,id', { method: 'POST', headers: { Prefer: 'resolution=merge-duplicates,return=minimal' }, body: JSON.stringify(lib.slice(i, i + 500)) });
      if (!w.ok) { libFailed++; if (!libErr) libErr = `${w.status} ${(await w.text().catch(() => '')).slice(0, 160)}` }
    }
    report[svc] = { seen: rows.length, added, baseline, ok: ok && !failed, library: lib.length, ...(libFailed && { libraryError: libErr }) };
  }
  return report;
}
