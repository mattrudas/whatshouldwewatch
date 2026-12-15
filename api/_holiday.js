// /holiday-movies and /<service>/holiday-movies -> the holiday movies streaming on each service right now,
// rendered on the server so search engines see every title ("christmas movies on netflix" and the like).
// Served through api/week-page.js (?list=holiday), not as its own function, to stay inside the function limit.
// Data: the daily /api/catalog, the same lists the home page's Holiday row is built from, so the two agree.
// A movie counts as holiday when genresOf() tags it Holiday (its title or overview names Christmas, Santa…).
import { page, esc } from './_layout.js';
import { BASE } from './_sports.js';
import { NAMES, KEYS } from './_week.js';

const IMG = 'https://image.tmdb.org/t/p/';
const MAX = 60; // titles per page
const list = a => a.length <= 2 ? a.join(' and ') : `${a.slice(0, -1).join(', ')} and ${a[a.length - 1]}`;
const path = svc => svc ? `/${svc}/holiday-movies` : '/holiday-movies';

const pill = (k, L) => `<span class="sv">${L[k] ? `<img src="${IMG}w92${esc(L[k])}" alt="">` : ''}${esc(NAMES[k])}</span>`;
const tile = (x, k, L) => `<a class="mt" href="/title?id=${esc(x.id)}"><div class="ph">${x.poster ? `<img class="pst" src="${IMG}w342${esc(x.poster)}" alt="" loading="lazy">` : ''}${pill(k, L)}</div><b>${esc(x.t)}</b>${x.y ? `<small>${esc(x.y)}</small>` : ''}</a>`;

// Holiday movies for one service (its own popularity order) or for every service (each movie once, at its
// best rank on any service, ties going to the service order the home page uses, as in the home Holiday row).
export function holidayMovies(j, svc) {
  const S = (j && j.services) || {};
  const hol = x => (x.g || []).includes('Holiday');
  if (svc) return ((S[svc] && S[svc].movie) || []).filter(hol).map(x => ({ x, k: svc }));
  const best = new Map();
  KEYS.forEach((k, o) => ((S[k] && S[k].movie) || []).forEach((x, i) => {
    if (!hol(x)) return;
    const b = best.get(x.id);
    if (!b || i < b.i || (i === b.i && o < b.o)) best.set(x.id, { x, k, i, o });
  }));
  return [...best.values()].sort((a, b) => a.i - b.i || a.o - b.o).map(({ x, k }) => ({ x, k }));
}

export default async function holidayPage(req, res, u) {
  const svc = (u.searchParams.get('service') || '').toLowerCase();
  if (svc && !NAMES[svc]) { res.statusCode = 308; res.setHeader('Location', '/holiday-movies'); return res.end() }

  let j = null;
  try { const r = await fetch(`${BASE}/api/catalog`, { signal: AbortSignal.timeout(20000) }); if (r.ok) j = await r.json() } catch (e) { /* empty state */ }
  const all = j ? holidayMovies(j, svc) : [];
  const items = all.slice(0, MAX);
  // Service logos: the week data already carries them (cached at the edge), so no extra TMDB call.
  let L = {};
  try { const r = await fetch(`${BASE}/api/week-page?data=1`, { signal: AbortSignal.timeout(8000) }); if (r.ok) L = (await r.json()).logos || {} } catch (e) { /* names only */ }

  const where = svc ? NAMES[svc] : 'streaming';
  const yr = new Date().toLocaleDateString('en-US', { timeZone: 'America/New_York', year: 'numeric' });
  const names = items.slice(0, 3).map(({ x }) => x.t);
  const title = `Christmas & holiday movies on ${where} (${yr}): ${items.length ? `${all.length} streaming now` : 'what\'s streaming'} | Whatshouldwewatch.tv`;
  const desc = items.length
    ? `${all.length} Christmas and holiday movie${all.length > 1 ? 's' : ''} streaming on ${svc ? NAMES[svc] : 'Netflix, HBO Max, Prime Video, Disney+ and more'} right now, including ${list(names)}. Ranked by what's popular today.`
    : `Christmas and holiday movies streaming on ${svc ? NAMES[svc] : 'Netflix, HBO Max, Prime Video, Disney+ and more'}, ranked by what's popular today.`;
  const canon = BASE + path(svc);
  // A service with almost no holiday movies makes a thin page; keep it out of search until it has a few.
  const thin = !!j && all.length < 3;

  const intro = items.length
    ? `${list(names)} ${names.length > 1 ? 'lead' : 'leads'} the holiday movies on ${svc ? NAMES[svc] : 'the streaming services'} today${all.length > 3 ? `, out of ${all.length}` : ''}. Updated daily from what's popular on each service.`
    : '';
  const grid = items.length
    ? `<div class="wgrid" style="margin-top:clamp(28px,3vw,40px)">${items.map(({ x, k }) => tile(x, k, L)).join('')}</div>`
    : `<p class="empty">${j ? `No holiday movies on ${esc(svc ? NAMES[svc] : 'these services')} right now.` : 'This list didn\'t load. Try again in a minute.'}</p>`;
  const others = KEYS.filter(k => k !== svc).map(k => `<a href="${path(k)}">${esc(NAMES[k])}</a>`).join('');

  const body = `<div class="crumbs"><a href="/">Home</a> / ${svc ? `<a href="/holiday-movies">Holiday movies</a> / ${esc(NAMES[svc])}` : 'Holiday movies'}</div>
<section class="intro"><h1>Holiday movies on ${esc(where)}</h1>${intro ? `<p>${esc(intro)}</p>` : ''}</section>
${grid}
<nav class="wk-more" aria-label="Holiday movies by service"><div><h2>${svc ? 'Holiday movies on other services' : 'Holiday movies by service'}</h2><div class="wk-links">${svc ? '<a href="/holiday-movies">All services</a>' : ''}${others}</div></div></nav>`;

  const ld = {
    '@context': 'https://schema.org', '@type': 'CollectionPage', name: title.split(' | ')[0], url: canon, description: desc,
    ...(j && j.updated && { dateModified: j.updated }),
    mainEntity: { '@type': 'ItemList', numberOfItems: items.length, itemListElement: items.map(({ x }, i) => ({
      '@type': 'ListItem', position: i + 1,
      item: { '@type': 'Movie', name: x.t, url: `${BASE}/title?id=${x.id}`, ...(x.poster && { image: `${IMG}w500${x.poster}` }) },
    })) },
    breadcrumb: { '@type': 'BreadcrumbList', itemListElement: [
      { '@type': 'ListItem', position: 1, name: 'Home', item: BASE + '/' },
      { '@type': 'ListItem', position: 2, name: 'Holiday movies', item: BASE + '/holiday-movies' },
      ...(svc ? [{ '@type': 'ListItem', position: 3, name: NAMES[svc], item: canon }] : []),
    ] },
  };

  res.setHeader('Content-Type', 'text/html; charset=utf-8');
  res.setHeader('Cache-Control', j ? 'public, s-maxage=3600, stale-while-revalidate=21600' : 'public, s-maxage=60');
  res.status(200).send(page({ title, desc, canon, robots: thin ? 'noindex,follow' : undefined, ld, body }));
}
