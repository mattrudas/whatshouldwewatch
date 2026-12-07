// /title -> the title page, with its <title>, description, share image and main content filled in on the server,
// so search engines and link previews (iMessage, Slack, social) see the real movie or show without running JavaScript.
import { readFileSync } from 'node:fs';
import { tmdb } from './_shared.js';

const SHELL = readFileSync(new URL('../title-shell.html', import.meta.url), 'utf8');
const BASE = 'https://www.whatshouldwewatch.tv';
const NAMES = { netflix: 'Netflix', max: 'HBO Max', prime: 'Prime Video', disney: 'Disney+', hulu: 'Hulu', apple: 'Apple TV', para: 'Paramount+', peacock: 'Peacock', mgm: 'MGM+', theaters: 'theaters', rent: 'rent or buy' };
const attr = s => String(s).replace(/&/g, '&amp;').replace(/"/g, '&quot;').replace(/</g, '&lt;').replace(/>/g, '&gt;');
const clip = (s, n) => s.length <= n ? s : s.slice(0, n - 1).replace(/\s+\S*$/, '') + '…';
// JSON inside <script>: escape "<" so a title can't close the tag.
const json = o => JSON.stringify(o).replace(/</g, '\\u003c');

// Which service carries this title today, for links that only have its id (the canonical and sitemap form).
async function serviceFor(id, ty) {
  try {
    const r = await fetch(`${BASE}/api/catalog`);
    const c = r.ok ? await r.json() : null;
    if (!c) return '';
    for (const [k, L] of Object.entries(c.services || {})) for (const x of L[ty] || []) if (x.id === id) return (x.on && x.on[0]) || k;
    for (const x of (c.theaters && c.theaters.movie) || []) if (x.id === id) return 'theaters';
    return 'rent';
  } catch (e) { return '' }
}

export default async function handler(req, res) {
  const u = new URL(req.url, BASE);
  let t = (u.searchParams.get('t') || '').slice(0, 160);
  const id = /^(movie|tv)\/\d{1,9}$/.test(u.searchParams.get('id') || '') ? u.searchParams.get('id') : '';
  const ty = id ? id.split('/')[0] : u.searchParams.get('ty') === 'tv' ? 'tv' : 'movie';
  let s = NAMES[u.searchParams.get('s')] ? u.searchParams.get('s') : '';

  let d = null, image = `${BASE}/og.png`, year = u.searchParams.get('y') || '';
  const token = process.env.TMDB_TOKEN;
  if (id && token) {
    const [detail, svc] = await Promise.all([
      tmdb(`/${id}?language=en-US&append_to_response=credits`, token).catch(() => null),
      s ? s : serviceFor(id, ty),
    ]);
    d = detail; s = svc;
    if (d) {
      if (!t) t = (d.title || d.name || '').slice(0, 160);
      year = (d.release_date || d.first_air_date || year || '').slice(0, 4);
      if (d.backdrop_path) image = `https://image.tmdb.org/t/p/w1280${d.backdrop_path}`;
      else if (d.poster_path) image = `https://image.tmdb.org/t/p/w780${d.poster_path}`;
    }
  }
  const overview = (d && d.overview) || '';

  const where = s === 'theaters' ? 'in theaters' : s === 'rent' ? 'to rent or buy' : NAMES[s] ? `on ${NAMES[s]}` : '';
  const title = t ? `${t}${year ? ` (${year})` : ''}: where to watch${where ? ` ${where}` : ''} | Whatshouldwewatch.tv` : 'Whatshouldwewatch.tv';
  const desc = clip(overview ? `${where ? `Watch ${t} ${where}. ` : ''}${overview}` : `Where to watch ${t || 'it'}${where ? ` (${where})` : ''}, and what it's about.`, 160);
  // One URL per title: links can carry rank, genre or service, but they all point Google at /title?id=…
  const canon = id ? `${BASE}/title?id=${id}` : `${BASE}/title?${new URLSearchParams(Object.fromEntries(Object.entries({ t, ty, s }).filter(([, v]) => v)))}`;

  const credits = (d && d.credits) || {};
  const by = ty === 'tv' ? ((d && d.created_by) || []).map(p => p.name) : (credits.crew || []).filter(p => p.job === 'Director').map(p => p.name);
  const cast = (credits.cast || []).slice(0, 3).map(p => p.name);

  const ld = t && {
    '@context': 'https://schema.org',
    '@type': ty === 'tv' ? 'TVSeries' : 'Movie',
    name: t,
    url: canon,
    ...(overview && { description: overview }),
    ...(image !== `${BASE}/og.png` && { image }),
    ...(year && { [ty === 'tv' ? 'startDate' : 'datePublished']: (d && (d.release_date || d.first_air_date)) || year }),
    ...(d && d.genres && d.genres.length && { genre: d.genres.map(g => g.name) }),
    ...(by.length && { [ty === 'tv' ? 'creator' : 'director']: by.map(name => ({ '@type': 'Person', name })) }),
    ...(cast.length && { actor: cast.map(name => ({ '@type': 'Person', name })) }),
  };

  const meta = [
    `<link rel="canonical" href="${attr(canon)}">`,
    `<meta property="og:type" content="${ty === 'tv' ? 'video.tv_show' : 'video.movie'}">`,
    `<meta property="og:site_name" content="Whatshouldwewatch.tv">`,
    `<meta property="og:title" content="${attr(t ? `${t}${where ? ` ${where}` : ''}` : 'Whatshouldwewatch.tv')}">`,
    `<meta property="og:description" content="${attr(desc)}">`,
    `<meta property="og:url" content="${attr(canon)}">`,
    `<meta property="og:image" content="${attr(image)}">`,
    `<meta name="twitter:card" content="summary_large_image">`,
    ld ? `<script type="application/ld+json">${json(ld)}</script>` : '',
    // The page script reads these when the link has no t/s (the canonical /title?id=… form).
    `<script>window.__T=${json({ t, ty, s, id, y: year })}</script>`,
  ].filter(Boolean).join('\n');

  const facts = [[ty === 'tv' ? 'Created by' : 'Directed by', by.join(', ')], ['Starring', cast.join(', ')]].filter(([, v]) => v);
  const watchHead = s === 'theaters' ? 'Watch it in theaters' : s === 'rent' ? 'Rent or buy it' : NAMES[s] ? `Watch on ${NAMES[s]}` : '';

  let html = SHELL
    .replace(/<title>[^<]*<\/title>/, `<title>${attr(title)}</title>`)
    .replace(/<meta name="description" content="[^"]*">/, `<meta name="description" content="${attr(desc)}">`)
    .replace('<meta name="robots" content="noindex"><!--META-->', meta)
    .replace('<h1 id="t"></h1>', `<h1 id="t">${attr(t)}</h1>`);
  if (overview) html = html.replace('<div id="ov"><p class="muted">Loading…</p></div>', `<div id="ov"><p>${attr(overview)}</p></div>`);
  if (facts.length) html = html.replace('<dl class="facts" id="facts"></dl>', `<dl class="facts" id="facts">${facts.map(([a, b]) => `<dt>${attr(a)}</dt><dd>${attr(b)}</dd>`).join('')}</dl>`);
  if (watchHead) html = html.replace('<aside class="watch" id="watch" aria-labelledby="wh"></aside>', `<aside class="watch" id="watch" aria-labelledby="wh"><h2 id="wh">${attr(watchHead)}</h2></aside>`);

  res.setHeader('Content-Type', 'text/html; charset=utf-8');
  res.setHeader('Cache-Control', 'public, s-maxage=86400, stale-while-revalidate=86400');
  res.status(200).send(html);
}
