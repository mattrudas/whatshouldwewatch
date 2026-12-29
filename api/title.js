// /title -> the title page, with its <title>, description, share image and main content filled in on the server,
// so search engines and link previews (iMessage, Slack, social) see the real movie or show without running JavaScript.
import { readFileSync } from 'node:fs';
import { tmdb, SERVICES, nextEpisode } from './_shared.js';
import home from './_home.js';
import { BASE, list, clip } from './_util.js';

const SHELL = readFileSync(new URL('../title-shell.html', import.meta.url), 'utf8');
const NAMES = { netflix: 'Netflix', max: 'HBO Max', prime: 'Prime Video', disney: 'Disney+', hulu: 'Hulu', apple: 'Apple TV', para: 'Paramount+', peacock: 'Peacock', mgm: 'MGM+', theaters: 'theaters', rent: 'rent or buy' };
// Where each service's buttons go, same as the page script's table in title-shell.html.
const GO = {
  netflix: [q => `https://www.netflix.com/search?q=${q}`, 'https://www.netflix.com/signup'],
  max: [q => `https://play.hbomax.com/search/result?q=${q}`, 'https://www.hbomax.com/'],
  prime: [q => `https://www.amazon.com/s?i=instant-video&k=${q}`, 'https://www.amazon.com/amazonprime', ['https://www.amazon.com/amazonprime', '30 days free with a new Amazon Prime membership']],
  disney: [() => 'https://www.disneyplus.com/', 'https://www.disneyplus.com/'],
  hulu: [q => `https://www.hulu.com/search?q=${q}`, 'https://signup.hulu.com/plans'],
  apple: [q => `https://tv.apple.com/search?term=${q}`, 'https://tv.apple.com/', ['https://tv.apple.com/', '7 days free for new subscribers']],
  para: [q => `https://www.paramountplus.com/search/?q=${q}`, 'https://www.paramountplus.com/account/signup/'],
  peacock: [q => `https://www.peacocktv.com/watch/search?q=${q}`, 'https://www.peacocktv.com/plans'],
  mgm: [() => 'https://www.mgmplus.com/', 'https://www.mgmplus.com/'],
};
const attr = s => String(s).replace(/&/g, '&amp;').replace(/"/g, '&quot;').replace(/</g, '&lt;').replace(/>/g, '&gt;');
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
    // Brand-new arrivals aren't on the charts or in TMDB's where-to-watch data yet (Harry Potter on HBO Max the
    // day it premieres), but this week's new-this-week list knows their service. Cached, so this is cheap.
    try {
      const w = await fetch(`${BASE}/api/week-page?data=1`, { signal: AbortSignal.timeout(4000) }).then(r => r.ok ? r.json() : null);
      const hit = w && (w.items || []).find(x => x.id === id && x.on && x.on.length);
      if (hit) return hit.on[0];
    } catch (e) { /* fall through */ }
    return 'rent';
  } catch (e) { return '' }
}

export default async function handler(req, res) {
  const u = new URL(req.url, BASE);
  if (u.searchParams.get('page') === 'home') return home(req, res);
  let t = (u.searchParams.get('t') || '').slice(0, 160);
  const id = /^(movie|tv)\/\d{1,9}$/.test(u.searchParams.get('id') || '') ? u.searchParams.get('id') : '';
  const ty = id ? id.split('/')[0] : u.searchParams.get('ty') === 'tv' ? 'tv' : 'movie';
  let s = NAMES[u.searchParams.get('s')] ? u.searchParams.get('s') : '';

  const token = process.env.TMDB_TOKEN;

  // One URL per title. Any other form (extra details, or a name with no id) redirects permanently to
  // /title?id=…, and the details the page uses (service, rank, genre) move after the # where search
  // engines ignore them.
  const extra = [...u.searchParams.keys()].some(k => k !== 'id');
  if (extra || !id) {
    let to = id;
    if (!to && t && token) {
      const y = /^\d{4}$/.test(u.searchParams.get('y') || '') ? u.searchParams.get('y') : '';
      const find = async yr => (await tmdb(`/search/${ty}?query=${encodeURIComponent(t)}&include_adult=false&language=en-US${yr ? `&${ty === 'tv' ? 'first_air_date_year' : 'year'}=${yr}` : ''}`, token).catch(() => ({}))).results || [];
      let hits = await find(y);
      if (!hits.length && y) hits = await find('');
      const exact = hits.find(h => (h.title || h.name || '').toLowerCase() === t.toLowerCase()) || hits[0];
      if (exact) to = `${ty}/${exact.id}`;
    }
    if (to) {
      const hash = new URLSearchParams(Object.fromEntries(['s', 'r', 'g'].map(k => [k, u.searchParams.get(k) || '']).filter(([, v]) => v))).toString();
      res.setHeader('Location', `/title?id=${to}${hash ? '#' + hash : ''}`);
      res.setHeader('Cache-Control', 'public, s-maxage=86400, stale-while-revalidate=86400');
      res.status(308).end();
      return;
    }
  }

  // A title we can't load must not be served as an empty 200 page (Google reports those as soft 404s):
  // unknown titles get a real 404, and a temporary TMDB problem gets a 503 so Google simply comes back later.
  const gone = (code, msg) => {
    res.setHeader('Content-Type', 'text/html; charset=utf-8');
    res.setHeader('Cache-Control', 'no-store');
    if (code === 503) res.setHeader('Retry-After', '600');
    res.status(code).send(`<!doctype html><html lang="en"><head><meta charset="utf-8"><meta name="robots" content="noindex"><meta name="viewport" content="width=device-width,initial-scale=1"><title>${msg} | Whatshouldwewatch.tv</title><style>body{margin:0;min-height:100vh;display:grid;place-items:center;background:#1c1c1c;color:#f5f5f5;font:16px/1.5 system-ui,sans-serif;text-align:center}a{color:#f5f5f5}</style></head><body><main><h1>${msg}</h1><p><a href="/">See what's on now</a></p></main></body></html>`);
  };
  if (!id) return gone(404, 'Title not found');
  if (!token) return gone(503, 'Try again in a moment');
  let tmdbStatus = 0;

  let d = null, image = `${BASE}/og.png`, year = u.searchParams.get('y') || '';
  if (id && token) {
    const [detail, svc] = await Promise.all([
      tmdb(`/${id}?language=en-US&append_to_response=credits,watch/providers,videos,recommendations`, token).catch(e => { tmdbStatus = +((String(e.message).match(/TMDB (\d+)/) || [])[1] || 500); return null }),
      s ? s : serviceFor(id, ty),
    ]);
    d = detail; s = svc;
    // Only call it a rental when TMDB actually lists a place to rent or buy it (a brand-new show may have neither).
    const us0 = d && d['watch/providers'] && d['watch/providers'].results ? d['watch/providers'].results.US : null;
    if (s === 'rent' && d && !(us0 && ((us0.rent && us0.rent.length) || (us0.buy && us0.buy.length)))) s = '';
    if (!d) return gone(tmdbStatus === 404 ? 404 : 503, tmdbStatus === 404 ? 'Title not found' : 'Try again in a moment');
    if (d) {
      if (!t) t = (d.title || d.name || '').slice(0, 160);
      year = (d.release_date || d.first_air_date || year || '').slice(0, 4);
      if (d.backdrop_path) image = `https://image.tmdb.org/t/p/w1280${d.backdrop_path}`;
      else if (d.poster_path) image = `https://image.tmdb.org/t/p/w780${d.poster_path}`;
    }
  }
  const overview = (d && d.overview) || '';
  // Trailer: TMDB's YouTube videos, preferring an official trailer, then any trailer, then a teaser.
  const vids = ((d && d.videos && d.videos.results) || []).filter(v => v.site === 'YouTube' && /^[\w-]{6,20}$/.test(v.key || ''));
  const pick = (type, off) => vids.find(v => v.type === type && (!off || v.official));
  const trailer = pick('Trailer', true) || pick('Trailer') || pick('Teaser', true) || pick('Teaser') || null;

  const where = s === 'theaters' ? 'in theaters' : s === 'rent' ? 'to rent or buy' : NAMES[s] ? `on ${NAMES[s]}` : '';
  // Searches like "nobody 2 netflix" want a yes or no, so a streaming title says it outright in the result.
  const streaming = NAMES[s] && s !== 'theaters' && s !== 'rent';
  const title = !t ? 'Whatshouldwewatch.tv'
    // Worded the way people search: "where to watch nobody 2", "nobody 2 netflix".
    : streaming ? `Where to watch ${t}${year ? ` (${year})` : ''}: streaming on ${NAMES[s]} | Whatshouldwewatch.tv`
    : `Where to watch ${t}${year ? ` (${year})` : ''}${where ? `: ${where}` : ''} | Whatshouldwewatch.tv`;
  // Shows still airing: the next episode, e.g. "S6 E4 · Tue, Dec 15".
  const nx = ty === 'tv' ? nextEpisode(d) : null;
  const nxDate = nx && new Date(nx.date + 'T12:00:00Z').toLocaleDateString('en-US', { timeZone: 'UTC', weekday: 'short', month: 'short', day: 'numeric' });
  const nxText = nx && `S${nx.s} E${nx.e} · ${nxDate}`;
  const soon = nx && (new Date(nx.date + 'T12:00:00Z') - Date.now()) < 14 * 864e5;
  const desc = clip((soon ? `Next episode ${nxDate}. ` : '') + (overview ? `${streaming ? `${t} is streaming now on ${NAMES[s]}. ` : where ? `Watch ${t} ${where}. ` : ''}${overview}` : `Where to watch ${t || 'it'}${where ? ` (${where})` : ''}, and what it's about.`), 160);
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
    ...(trailer && { trailer: { '@type': 'VideoObject', name: `${t} trailer`, description: trailer.name || `Official trailer for ${t}`, thumbnailUrl: `https://i.ytimg.com/vi/${trailer.key}/hqdefault.jpg`, embedUrl: `https://www.youtube-nocookie.com/embed/${trailer.key}`, ...(trailer.published_at && { uploadDate: trailer.published_at }) } }),
  };

  // Only titles you can actually stream on a service we track, with a real description, are left for Google to
  // index. The rest (rentals, titles not streaming anywhere, empty ones) stay up for visitors but are noindex,
  // so Google judges the site on its useful pages instead of thousands of thin ones reached through "More like this".
  const usP = d && d['watch/providers'] && d['watch/providers'].results ? d['watch/providers'].results.US : null;
  const subsP = [...((usP && usP.flatrate) || []), ...((usP && usP.ads) || [])];
  const onTracked = Object.values(SERVICES).some(([pid, re]) => subsP.some(p => p.provider_id === pid || re.test(p.provider_name || '')));
  // New and current titles stay indexable even before the streaming data catches up: released in the last 90
  // days, or a show with an episode coming up. Those are what people are searching for right now.
  const relD = d && (d.release_date || d.first_air_date);
  const fresh = (relD && Date.now() - new Date(relD + 'T12:00:00Z') < 90 * 864e5) || !!nx;
  const thin = !t || !overview || !(streaming || onTracked || fresh);
  const meta = [
    thin ? '<meta name="robots" content="noindex,follow">' : '',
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

  // Quick answers to what people search ("Is Elf on Netflix?"), from TMDB's US where-to-watch data for this title.
  const qa = [];
  const us = d && d['watch/providers'] && d['watch/providers'].results ? d['watch/providers'].results.US : null;
  if (t && d && d['watch/providers']) {
    const subs = [...((us && us.flatrate) || []), ...((us && us.ads) || [])];
    const on = Object.entries(SERVICES).filter(([, [pid, re]]) => subs.some(p => p.provider_id === pid || re.test(p.provider_name || ''))).map(([k]) => k);
    // The page's service comes from our daily catalog, which can know about a title before TMDB's where-to-watch
    // data does. Count it here too, so the answers never contradict the "Watch on …" box beside them.
    if (streaming && SERVICES[s] && !on.includes(s)) on.unshift(s);
    const canRent = !!(us && ((us.rent && us.rent.length) || (us.buy && us.buy.length)));
    const names = on.map(k => NAMES[k]);
    const where = names.length ? `${t} is streaming on ${list(names)}.`
      : s === 'theaters' ? `${t} is in theaters now and isn't on a streaming service yet.`
      : canRent ? `${t} isn't on a subscription streaming service right now, but you can rent or buy it.` : '';
    if (where) qa.push([`Where can I watch ${t}?`, where]);
    // Netflix is the most-searched check; then each other service that does have it.
    qa.push([`Is ${t} on Netflix?`, on.includes('netflix') ? `Yes, ${t} is streaming on Netflix.` : `No, ${t} isn't on Netflix right now.${names.length ? ` You can stream it on ${list(names)}.` : s === 'theaters' ? ' It\'s in theaters now.' : canRent ? ' You can rent or buy it instead.' : ''}`]);
    for (const k of on.filter(k => k !== 'netflix').slice(0, 2)) qa.push([`Is ${t} on ${NAMES[k]}?`, `Yes, ${t} is streaming on ${NAMES[k]}${on.length > 1 ? ` (and ${list(names.filter(n => n !== NAMES[k]))})` : ''}.`]);
    if (ty === 'tv' && d.number_of_seasons) qa.push([`How many seasons of ${t} are there?`, `${d.number_of_seasons} season${d.number_of_seasons === 1 ? '' : 's'}${d.number_of_episodes ? `, ${d.number_of_episodes} episodes in all` : ''}.`]);
    if (ty === 'movie' && d.runtime) qa.push([`How long is ${t}?`, `${Math.floor(d.runtime / 60) ? `${Math.floor(d.runtime / 60)} hr ` : ''}${d.runtime % 60 ? `${d.runtime % 60} min` : ''}`.trim() + '.']);
  }

  // Details unique to each title (genre, release), so pages read less like copies of one template.
  const rel = d && (d.release_date || d.first_air_date) ? new Date((d.release_date || d.first_air_date) + 'T12:00:00Z').toLocaleDateString('en-US', { month: 'long', day: 'numeric', year: 'numeric', timeZone: 'UTC' }) : '';
  const facts = [[ty === 'tv' ? 'Created by' : 'Directed by', by.join(', ')], ['Starring', cast.join(', ')], ['Genre', d && d.genres ? d.genres.map(g => g.name).slice(0, 3).join(', ') : ''], [ty === 'tv' ? 'First aired' : 'Released', rel], ['Next episode', nxText || '']].filter(([, v]) => v);
  // More like this, in the server HTML so search engines follow the links (the page script swaps in the
  // streamable-only list when it loads).
  const recs = ((d && d.recommendations && d.recommendations.results) || []).filter(x => x.poster_path && (x.title || x.name) && (x.media_type === 'movie' || x.media_type === 'tv')).slice(0, 12);
  const watchHead = s === 'theaters' ? 'Watch it in theaters' : s === 'rent' ? 'Rent or buy it' : NAMES[s] ? `Watch on ${NAMES[s]}` : '';

  let html = SHELL
    .replace(/<title>[^<]*<\/title>/, `<title>${attr(title)}</title>`)
    .replace(/<meta name="description" content="[^"]*">/, `<meta name="description" content="${attr(desc)}">`)
    .replace('<meta name="robots" content="noindex"><!--META-->', meta)
    .replace('<h1 id="t"></h1>', `<h1 id="t">${attr(t)}</h1>`);
  if (overview) html = html.replace('<div id="ov"><p class="muted">Loading…</p></div>', `<div id="ov"><p>${attr(overview)}</p></div>`);
  // A "Watch trailer" button beside "Add to watchlist" and "Mark as watched"; it opens the trailer in a modal (title-shell.html).
  if (trailer) html = html.replace('<div class="lib" id="trl" hidden></div>', `<div class="lib" id="trl"><button type="button" class="lb" data-yt="${attr(trailer.key)}" data-name="${attr(t)} trailer"><span class="ic"><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.5" stroke-linejoin="round" aria-hidden="true"><path d="M8 5.5v13l10.5-6.5z"/></svg></span><span class="tx">Watch trailer</span><span class="tx-s" aria-hidden="true">Trailer</span></button></div>`);
  if (facts.length) html = html.replace('<dl class="facts" id="facts"></dl>', `<dl class="facts" id="facts">${facts.map(([a, b]) => `<dt>${attr(a)}</dt><dd>${attr(b)}</dd>`).join('')}</dl>`);
  if (qa.length) html = html.replace('<div id="qa" hidden></div>', `<details class="qa" id="qa"><summary><h2>Quick answers</h2><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.5" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M6 9l6 6 6-6"/></svg></summary><dl>${qa.map(([q, a]) => `<dt>${attr(q)}</dt><dd>${attr(a)}</dd>`).join('')}</dl></details>`);
  if (recs.length >= 3) html = html.replace('<section class="more" id="more" aria-labelledby="mh" hidden><div class="in"><h2 id="mh">More like this</h2><div class="mstrip" id="mstrip"></div>',
    `<section class="more" id="more" aria-labelledby="mh"><div class="in"><h2 id="mh">More like this</h2><div class="mstrip" id="mstrip">${recs.map(x => { const n = x.title || x.name, yr = (x.release_date || x.first_air_date || '').slice(0, 4); return `<a class="mt" href="/title?id=${x.media_type}/${x.id}"><div class="ph"><img class="pst" src="https://image.tmdb.org/t/p/w342${attr(x.poster_path)}" alt="" loading="lazy"></div><b>${attr(n)}</b><small>${[yr, x.media_type === 'tv' ? 'Series' : ''].filter(Boolean).join(' · ')}</small></a>` }).join('')}</div>`);
  // The watch box with its real links (the page script redraws it with logos and "Also streaming on").
  const q = encodeURIComponent(t);
  const opt = (href, b, small, go) => `<a class="opt${go ? ' go' : ''}" href="${attr(href)}" target="_blank" rel="noopener"><b>${attr(b)}</b><small>${attr(small)}</small></a>`;
  const watchBody = s === 'rent' ? `<p class="muted" style="margin:0">Not on a subscription service yet. You can rent or buy it digitally.</p>${opt(`https://tv.apple.com/search?term=${q}`, 'Apple TV', 'Rent or buy on Apple TV', 1)}${opt(`https://www.amazon.com/s?i=instant-video&k=${q}`, 'Prime Video', 'Rent or buy on Amazon')}${opt(`https://www.justwatch.com/us/search?q=${q}`, 'Compare prices', 'See every store on JustWatch')}`
    : s === 'theaters' ? `<p class="muted" style="margin:0">Playing in cinemas now. It isn't on a streaming service yet.</p>${opt(`https://www.fandango.com/search?q=${q}&mode=all`, 'Find showtimes', 'Tickets and times near you on Fandango', 1)}${opt(`https://www.justwatch.com/us/search?q=${q}`, 'Get notified when it streams', 'Track it on JustWatch')}`
    : GO[s] ? `${opt(GO[s][0](q), `I have ${NAMES[s]}`, `Continue to ${NAMES[s]}`, 1)}${opt(GO[s][1], 'Make an account', `See plans and sign up for ${NAMES[s]}`)}${GO[s][2] ? opt(GO[s][2][0], 'Get a free trial', GO[s][2][1]) : ''}` : '';
  if (watchHead) html = html.replace('<aside class="watch" id="watch" aria-labelledby="wh"></aside>', `<aside class="watch" id="watch" aria-labelledby="wh"><h2 id="wh">${attr(watchHead)}</h2>${watchBody}</aside>`);
  // Cast with their characters, in the server HTML (it was an empty "Cast" heading until the page script ran).
  const castFull = (credits.cast || []).slice(0, 6);
  if (castFull.length) html = html.replace('<div id="castWrap" hidden><h2 style="margin-top:36px">Cast</h2><div class="cast" id="cast"></div></div>',
    `<div id="castWrap"><h2 style="margin-top:36px">Cast</h2><div class="cast" id="cast">${castFull.map(c => `<div class="person"><div class="ph">${c.profile_path ? `<img src="https://image.tmdb.org/t/p/w185${attr(c.profile_path)}" alt="" loading="lazy">` : ''}</div>${attr(c.name)}${c.character ? `<small>${attr(c.character)}</small>` : ''}</div>`).join('')}</div></div>`);

  res.setHeader('Content-Type', 'text/html; charset=utf-8');
  res.setHeader('Cache-Control', 'public, s-maxage=86400, stale-while-revalidate=86400');
  res.status(200).send(html);
}
