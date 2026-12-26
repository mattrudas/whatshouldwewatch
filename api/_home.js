// / -> the home page (vercel.json rewrites "/" to /api/title?page=home, which hands off to this file;
// it isn't its own function because the Hobby plan allows 12 per deployment) with its chart rows already filled in on the server, so search engines, link previews
// and AI crawlers see the real Top 10s (with title links and posters) without running JavaScript, and
// visitors see today's lists on first paint instead of the hand-entered fallback.
//
// The rows are built from the same /api/catalog the page loads, with the
// same logic as render() in index.html for a first visit (every service, Movies, no genre). The page keeps
// these rows until the catalog arrives, then re-renders them identically. If anything fails, the plain
// index.html is served, exactly as before.
//
// Keep tile(), rows() and awards() in step with tile(), render() and awH in index.html.
import { readFileSync } from 'node:fs';
import vm from 'node:vm';
import { BASE, TMDB_IMG } from './_util.js';

// Phosphor icons (regular) for the Trending today tags: Up → caret-double-up, Rising fast → trend-up, New… → sparkle.
const WHYI=w=>{const d=/^Up /.test(w)?'M213.66,194.34a8,8,0,0,1-11.32,11.32L128,131.31,53.66,205.66a8,8,0,0,1-11.32-11.32l80-80a8,8,0,0,1,11.32,0Zm-160-68.68L128,51.31l74.34,74.35a8,8,0,0,0,11.32-11.32l-80-80a8,8,0,0,0-11.32,0l-80,80a8,8,0,0,0,11.32,11.32Z':w==='Rising fast'?'M240,56v64a8,8,0,0,1-16,0V75.31l-82.34,82.35a8,8,0,0,1-11.32,0L96,123.31,29.66,189.66a8,8,0,0,1-11.32-11.32l72-72a8,8,0,0,1,11.32,0L136,140.69,212.69,64H168a8,8,0,0,1,0-16h64A8,8,0,0,1,240,56Z':/^New/.test(w)?'M197.58,129.06,146,110l-19-51.62a15.92,15.92,0,0,0-29.88,0L78,110l-51.62,19a15.92,15.92,0,0,0,0,29.88L78,178l19,51.62a15.92,15.92,0,0,0,29.88,0L146,178l51.62-19a15.92,15.92,0,0,0,0-29.88ZM137,164.22a8,8,0,0,0-4.74,4.74L112,223.85,91.78,169A8,8,0,0,0,87,164.22L32.15,144,87,123.78A8,8,0,0,0,91.78,119L112,64.15,132.22,119a8,8,0,0,0,4.74,4.74L191.85,144ZM144,40a8,8,0,0,1,8-8h16V16a8,8,0,0,1,16,0V32h16a8,8,0,0,1,0,16H184V64a8,8,0,0,1-16,0V48H152A8,8,0,0,1,144,40ZM248,88a8,8,0,0,1-8,8h-8v8a8,8,0,0,1-16,0V96h-8a8,8,0,0,1,0-16h8V72a8,8,0,0,1,16,0v8h8A8,8,0,0,1,248,88Z':'';return d?`<svg viewBox="0 0 256 256" fill="currentColor" aria-hidden="true"><path d="${d}"/></svg>`:''};

let SHELL = '';
try { SHELL = readFileSync(new URL('../index.html', import.meta.url), 'utf8') } catch (e) { SHELL = '' }
const IMG = TMDB_IMG;

// Read a constant straight out of index.html's script (const NAME=<literal>), so the services, genres and
// awards list have one source of truth.
// G (genres) is written with short names for each genre (const A='Action',C='Comedy',…), so those are read first.
const CTX = vm.createContext({});
try { const m = SHELL.match(/\nconst (A='Action',[^\n;]*);/); if (m) vm.runInContext(`var ${m[1]};`, CTX) } catch (e) { /* fall back to the plain page */ }
function grab(name) {
  const at = SHELL.indexOf(`const ${name}=`);
  if (at < 0) throw new Error(`missing ${name}`);
  const start = at + name.length + 7;
  let depth = 0, q = '', i = start;
  for (; i < SHELL.length; i++) {
    const c = SHELL[i];
    if (q) { if (c === '\\') i++; else if (c === q) q = ''; continue }
    if (c === '"' || c === "'" || c === '`') q = c;
    else if ('([{'.includes(c)) depth++;
    else if (')]}'.includes(c)) depth--;
    else if (depth === 0 && (c === ';' || c === '\n' || c === ',')) break;
  }
  return vm.runInContext(`(${SHELL.slice(start, i)})`, CTX);
}
// Read once, on first use, so a problem here can only ever fall back to the plain page (never break /title).
let S, GN, G0, YEAR, AW, TROPHY, TICKET, order;
const init = () => { if (S) return; [GN, G0, YEAR, AW, TROPHY, TICKET, order] = ['GN', 'G', 'YEAR', 'AW', 'TROPHY', 'TICKET', 'order'].map(grab); S = grab('S') };

const esc = s => String(s).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const ARW = '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.5" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M9 6l6 6-6 6"/></svg>';

function build(j, LOGO) {
  init();
  const G = {}, IDS = {}, NW = new Set(), ART = {}, seen = new Map(), D = {};
  const gOf = t => G[t] || G0[t] || [];
  const take = x => {
    G[x.t] = x.g && x.g.length ? x.g : (G[x.t] || G0[x.t] || []);
    IDS[x.t] = x.id; if (x.nw) NW.add(x.t);
    if (x.poster || x.backdrop) ART[x.ty + '|' + x.t] = x;
    seen.set(x.id, x); return x.t;
  };
  order.forEach(k => { const L = j.services[k] || {}; D[k] = { movie: (L.movie || []).map(take), tv: (L.tv || []).map(take) } });
  if (j.theaters && j.theaters.length) j.theaters.forEach(x => take({ ...x, on: ['theaters'] }));
  const firstSvc = new Map();
  order.forEach(k => ['movie', 'tv'].forEach(ty => D[k][ty].forEach(t => { const key = ty + '|' + t; if (!firstSvc.has(key)) firstSvc.set(key, k) })));
  const svcOf = id => { const x = seen.get(id); if (!x) return null; return firstSvc.get(x.ty + '|' + x.t) || (x.on || [])[0] };
  const byPop = ty => [...seen.values()].filter(x => x.ty === ty && !(x.on || []).includes('theaters') && (x.on || []).length).sort((a, b) => b.pop - a.pop).map(x => x.id);
  const XM = [...new Set([...((j.trending && j.trending.movie) || []), ...byPop('movie')])].slice(0, 200)
    .map(id => { const x = seen.get(id), k = svcOf(id); return x && k ? { t: x.t, k, kd: 'movie' } : null }).filter(Boolean).slice(0, 50);

  const page = (t, ty, k, r, g) => {
    const ctx = new URLSearchParams(Object.fromEntries(Object.entries({ s: k, r: r || '', g: g || '' }).filter(([, v]) => v !== ''))).toString();
    return IDS[t] ? `/title?id=${IDS[t]}${ctx ? '#' + ctx : ''}` : '/title?' + new URLSearchParams(Object.fromEntries(Object.entries({ t, ty, s: k, r: r || '', g: g || '', y: YEAR[t] || '' }).filter(([, v]) => v !== '')));
  };
  const mv = (t, k) => { const g = gOf(t)[0] || 'Drama', h = [...t].reduce((a, c) => (a * 31 + c.charCodeAt(0)) >>> 0, 7); return { c: `mot m${GN.indexOf(g)}${S[k].t !== '#fff' ? 'd' : ''}`, s: `--ms:${40 + h % 28}px;--mp:${h % 48}px ${(h >> 5) % 48}px` } };
  const svIco = k => LOGO[k] ? `<img class="svi" src="${IMG}w92${LOGO[k]}" alt="">` : '';
  // The poster goes in as the page's own art loader would add it, so nothing fades in twice.
  const art = (t, ty, wide) => { const x = ART[ty + '|' + t]; const p = x && (wide ? (x.backdrop || x.poster) : (x.poster || x.backdrop)); return p ? `<img class="art on" alt="" decoding="async" loading="lazy" src="${IMG}${wide ? 'w780' : 'w342'}${p}">` : '' };
  const tile = ({ t, k, kd, why }, i, g, nr) => {
    const m = mv(t, k), a = art(t, kd, false);
    return `<a data-art="poster"${a ? ' data-seen="1"' : ''} data-t="${esc(t)}" data-ty="${kd}" class="tile ${m.c}${S[k].t !== '#fff' ? ' light' : ''}${a ? ' has-art' : ''}" style="${m.s};--c:${S[k].c};--t:${S[k].t};" href="${page(t, kd, k, nr ? 0 : i + 1, g)}">${a}${nr ? (why ? `<div class="why">${WHYI(why)}${esc(why)}</div>` : '') : `<div class="n">${i + 1}</div>`}<div><div class="ti">${esc(t)}</div><div class="sv">${svIco(k)}${S[k].n}</div></div></a>`;
  };
  const seeAll = (key, n) => n > 10 ? `<a class="seeall" href="?list=${encodeURIComponent(key)}" data-list="${esc(key)}">${key === 'top' ? 'See top 50' : 'See more'}${ARW}</a>` : '';
  const row = (aria, h, key, xs, g) => `<section class="row" aria-label="${esc(aria)}"><div class="rh"><h2>${esc(h)}</h2>${seeAll(key, xs.length)}</div><div class="strip">${xs.slice(0, 10).map((o, i) => tile(o, i, g)).join('')}</div></section>`;

  // render(): each title once, at its best rank on any service.
  const best = new Map();
  order.forEach(k => D[k].movie.forEach((t, i) => { const b = best.get(t); if (!b || i < b.i) best.set(t, { t, k, kd: 'movie', i }) }));
  const all = [...best.values()];
  const rows = GN.map(g => {
    const xs = all.filter(o => gOf(o.t).includes(g));
    const fresh = g === 'Reality & Game' ? (o => !NW.has(o.t)) : () => 0, prim = g === 'Korean' ? () => 0 : (o => gOf(o.t)[0] !== g);
    xs.sort((a, b) => fresh(a) - fresh(b) || prim(a) - prim(b) || a.i - b.i || order.indexOf(a.k) - order.indexOf(b.k)); return [g, xs];
  }).filter(([, xs]) => xs.length).sort((a, b) => b[1].length - a[1].length);
  const shown = rows.filter(([, xs]) => xs.length >= 6);
  const gLabel = g => g !== 'Korean' ? g : 'Korean cinema';

  const TK = TICKET.replace('class="lg tk"', '');
  const awH = !AW.length ? '' : `<section class="cine awards2" aria-labelledby="awh"><div class="cine-h"><div><h2 id="awh">Awards season</h2><p>This year's prize winners and frontrunners, and where you can watch them.</p></div></div><div class="strip">${AW.map(a => {
    const B = S[a.k], m = mv(a.t, a.k === 'rent' ? 'theaters' : a.k);
    const cta = a.k === 'theaters' ? `<a class="tix" href="https://www.fandango.com/search?q=${encodeURIComponent(a.t)}&mode=all" target="_blank" rel="noopener">${TK}Get tickets</a>` : `<a class="tix" href="${page(a.t, 'movie', a.k, 0, '')}">${a.k === 'rent' ? 'Rent or buy' : 'Watch on ' + esc(B.n)}</a>`;
    const im = art(a.t, 'movie', true);
    return `<div class="mv ${m.c.split(' ').filter(c => c !== 'mot').join(' ')}${im ? ' has-art' : ''}" data-art="backdrop"${im ? ' data-seen="1"' : ''} data-t="${esc(a.t)}" data-ty="movie">${im}<div class="mv-top"><span class="mv-gross aw-p">${TROPHY}${esc(a.aw)}</span>${a.k === 'rent' ? '' : `<span class="aw-svc">${a.k === 'theaters' ? TK : LOGO[a.k] ? `<img src="${IMG}w92${LOGO[a.k]}" alt="">` : '<i></i>'}<span class="nm">${esc(B.n)}</span></span>`}</div><div class="mv-bot"><div><a class="t" href="${page(a.t, 'movie', a.k, 0, '')}">${esc(a.t)}</a><small>${esc(gOf(a.t).join(' · '))}</small></div>${cta}</div></div>`;
  }).join('')}</div></section>`;

  // Trending today (same as riseH in index.html): first visit is Movies on every service.
  const rs = ((j.rising && j.rising.movie) || []).map(id => seen.get(id)).filter(Boolean)
    .map(x => { const k = order.find(k => (x.on || []).includes(k)); return k ? { t: x.t, k, kd: 'movie', why: (j.rising.why || {})[x.id] || '' } : null }).filter(Boolean);
  const riseH = rs.length < 5 ? '' : `<section class="row" aria-label="Trending today"><div class="rh"><h2>Trending today</h2></div><div class="strip">${rs.slice(0, 10).map((o, i) => tile(o, i, '', 1)).join('')}</div></section>`;
  // Holiday is featured after the Top 10 from November 1 through Christmas Day (Pacific), like the browser render.
  const pt = new Date(new Date().toLocaleString('en-US', { timeZone: 'America/Los_Angeles' }));
  const holSeason = pt.getMonth() === 10 || (pt.getMonth() === 11 && pt.getDate() <= 25);
  const hol = holSeason ? shown.find(([g]) => g === 'Holiday') : null;
  const rowsOut = hol ? shown.filter(r => r !== hol) : shown;
  const topT = 'Top 10 movies across all services';
  return row(topT, topT, 'top', XM, '') + riseH
    + (hol ? row('Top 10 Holiday', 'Holiday', 'Holiday', hol[1], 'Holiday') : '')
    + rowsOut.map(([g, xs], ri) => (ri === 2 ? awH : '') + row(`Top 10 ${gLabel(g)}`, gLabel(g), g, xs, g)).join('')
    + (rowsOut.length < 3 ? awH : '');
}

const getJSON = (path, ms) => fetch(BASE + path, { signal: AbortSignal.timeout(ms) }).then(r => r.ok ? r.json() : null).catch(() => null);

export default async function home(req, res) {
  res.setHeader('Content-Type', 'text/html; charset=utf-8');
  if (!SHELL) return res.status(500).send('');
  let html = SHELL;
  const u = new URL(req.url, BASE);
  // List views (/?list=…) are built by the page itself.
  if (!u.searchParams.has('list')) try {
    const [cat, logos] = await Promise.all([getJSON('/api/catalog', 4000), getJSON('/api/tmdb?providers=4', 2000)]);
    if (cat && cat.services) {
      const out = build(cat, logos && typeof logos === 'object' ? logos : {});
      if (out) html = SHELL.replace('<div id="out"></div>', `<div id="out" data-ssr="1">${out}</div>`);
    }
  } catch (e) { html = SHELL }
  // Cached at the edge for an hour (the catalog itself changes once a day); stale copies serve while it refreshes.
  res.setHeader('Cache-Control', 'public, max-age=0, s-maxage=3600, stale-while-revalidate=86400');
  res.status(200).send(html);
}

export { build };
