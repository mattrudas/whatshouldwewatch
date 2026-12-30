// Search across each service's full library (the catalog_titles table the daily walk keeps; see _arrivals.js).
// GET /api/library?svc=netflix,hulu&ty=movie&g=Comedy,Holiday&no=Horror[&n=36]
//   -> { items: [{ id, ty, t, y, poster, backdrop, g, on: [services] }] }, most popular first.
// Used by the search results page for descriptive searches ("cozy mysteries on Hulu"), where the home page's
// charts only hold a few hundred titles per service. Titles the walk hasn't seen in 3 days (left the service)
// and obscure ones (under 20 votes) are left out. Nothing here is a page: search results stay noindex.
import { BASE } from './_util.js';
import { SERVICES } from './_shared.js';

const ok = s => /^[A-Za-z&\- ]{2,30}$/.test(s);
const arr = xs => `{${xs.map(x => `"${x}"`).join(',')}}`;
const day = n => new Date(Date.now() + n * 864e5).toLocaleDateString('en-CA', { timeZone: 'America/New_York' });

export default async function handler(req, res) {
  const u = new URL(req.url, BASE);
  const list = k => (u.searchParams.get(k) || '').split(',').map(x => x.trim()).filter(Boolean);
  const svc = list('svc').filter(k => SERVICES[k]), g = list('g').filter(ok).slice(0, 4), no = list('no').filter(ok).slice(0, 4);
  const ty = ['movie', 'tv'].includes(u.searchParams.get('ty')) ? u.searchParams.get('ty') : '';
  const n = Math.min(60, Math.max(6, +u.searchParams.get('n') || 36));
  if (!svc.length && !ty && !g.length) return res.status(400).json({ error: 'Give a service, type or genre' });
  const url = (process.env.SUPABASE_URL || '').replace(/\/$/, ''), key = process.env.SUPABASE_ANON_KEY;
  if (!url || !key) return res.status(200).json({ items: [] });

  const query = all => {
    const q = new URLSearchParams({ select: 'svc,id,ty,t,y,poster,backdrop,g,pop,votes', order: 'pop.desc', limit: '400' });
    q.append('last_seen', `gte.${day(-3)}`);
    q.append('votes', 'gte.20');
    if (svc.length) q.append('svc', `in.(${svc.join(',')})`);
    if (ty) q.append('ty', `eq.${ty}`);
    // Every genre asked for ("funny" + "holiday"), or, as a fallback, any of them.
    if (g.length) q.append('g', `${all ? 'cs' : 'ov'}.${arr(g)}`);
    if (no.length) q.append('g', `not.ov.${arr(no)}`);
    return fetch(`${url}/rest/v1/catalog_titles?${q}`, { headers: { apikey: key, Authorization: `Bearer ${key}` }, signal: AbortSignal.timeout(5000) })
      .then(r => r.ok ? r.json() : []).catch(() => []);
  };
  let rows = await query(true);
  if (g.length > 1 && rows.length < n) rows = [...rows, ...(await query(false))];

  // One entry per title, with every service it's on.
  const by = new Map();
  for (const r of rows) {
    const x = by.get(r.id);
    if (x) { if (!x.on.includes(r.svc)) x.on.push(r.svc); continue }
    by.set(r.id, { id: r.id, ty: r.ty, t: r.t, y: r.y, poster: r.poster, backdrop: r.backdrop, g: r.g || [], on: [r.svc], pop: r.pop });
  }
  const items = [...by.values()].filter(x => x.poster).slice(0, n).map(({ pop, ...x }) => x);
  res.setHeader('Cache-Control', 'public, s-maxage=3600, stale-while-revalidate=86400');
  res.status(200).json({ items });
}
