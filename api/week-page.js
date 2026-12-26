// /this-week, /this-week/<service> and /this-week/<service>/<monday> -> what's new on the streaming services
// this week, rendered on the server so search engines see every title.
// Data: /api/week-page?data=1 (cached at the edge). Intros: data/this-week.json, written by hand each Monday;
// a week without one gets a short generated intro naming the biggest arrivals.
// Filters, same pattern as the home and sports pages: streaming service pills. On the hub they filter in
// place; on a service page they lead to that service's page (one service) or the hub (several).
import { readFileSync } from 'node:fs';
import { page, esc, json } from './_layout.js';
import { NAMES, KEYS, thisMonday, archiveWeeks, range, isMonday, getWeek } from './_week.js';
import holidayPage from './_holiday.js';
import { BASE, list, clip, TMDB_IMG } from './_util.js';

const IMG = TMDB_IMG;
let INTROS = {};
try { INTROS = JSON.parse(readFileSync(new URL('../data/this-week.json', import.meta.url), 'utf8')) } catch (e) { /* no intros yet */ }

const label = x => x.kind === 'series' ? 'New series' : x.kind === 'season' ? `Season ${x.sn}` : x.kind === 'added' ? 'Series' : 'Movie';
const dayName = d => new Date(d + 'T12:00:00Z').toLocaleDateString('en-US', { timeZone: 'UTC', weekday: 'long', month: 'short', day: 'numeric' });
const redirect = (res, to) => { res.statusCode = 308; res.setHeader('Location', to); res.end() };

const pill = (k, L) => `<span class="sv">${L[k] ? `<img src="${IMG}w92${esc(L[k])}" alt="">` : ''}${esc(NAMES[k])}</span>`;
// The home page hero's titles (the FEAT list in index.html, refreshed every Monday): the week's big names.
let HERO = new Set();
try { const h = readFileSync(new URL('../index.html', import.meta.url), 'utf8'); const m = h.match(/const FEAT=\[([\s\S]*?)\n\];/); if (m) HERO = new Set([...m[1].matchAll(/\{t:'((?:[^'\\]|\\.)+)'/g)].map(x => x[1].replace(/\\'/g, "'").toLowerCase())) } catch (e) { /* none */ }

const tile = (x, k, L) => `<a class="mt" href="/title?id=${esc(x.id)}" data-on="${esc(x.on.join(','))}"><div class="ph">${x.poster ? `<img class="pst" src="${IMG}w342${esc(x.poster)}" alt="" loading="lazy">` : ''}${pill(k, L)}</div><b>${esc(x.t)}</b><small>${esc(label(x))}</small></a>`;

// ?data=1 -> the week's data as JSON (one function for both, to stay inside Vercel's free-plan function limit).
// No w = the current week. Cached at the edge: 6 hours for the current week (TMDB fills in late additions),
// 7 days for past weeks. The daily IndexNow cron warms the current week.
async function weekData(req, res, u) {
  const token = process.env.TMDB_TOKEN;
  if (!token) { res.status(500).json({ error: 'TMDB_TOKEN is not set' }); return }
  const cur = thisMonday(), w = u.searchParams.get('w') || cur;
  if (!isMonday(w) || (w !== cur && !archiveWeeks().includes(w))) { res.status(404).json({ error: 'Unknown week' }); return }
  try {
    const d = await getWeek(w, token);
    res.setHeader('Cache-Control', w === cur ? 'public, s-maxage=21600, stale-while-revalidate=21600' : 'public, s-maxage=604800, stale-while-revalidate=604800');
    res.status(200).json(d);
  } catch (e) { res.setHeader('Cache-Control', 'no-store'); res.status(502).json({ error: 'Week lookup failed' }) }
}

export default async function handler(req, res) {
  const u = new URL(req.url, BASE);
  if (u.searchParams.has('data')) return weekData(req, res, u);
  if (u.searchParams.get('list') === 'holiday') return holidayPage(req, res, u);
  const svc = (u.searchParams.get('service') || '').toLowerCase();
  const w = u.searchParams.get('w') || '';
  if (svc && !NAMES[svc]) return redirect(res, '/this-week');
  const cur = thisMonday();
  // The current week lives at the undated address; only recent past weeks get a dated page.
  if (w && (w === cur || !archiveWeeks().includes(w))) return redirect(res, svc ? `/this-week/${svc}` : '/this-week');
  const mon = w || cur;

  let data = null;
  try { const r = await fetch(`${BASE}/api/week-page?data=1${w ? `&w=${w}` : ''}`); if (r.ok) data = await r.json() } catch (e) { /* empty state */ }
  const L = (data && data.logos) || {};
  const items = ((data && data.items) || []).filter(x => !svc || x.on.includes(svc));
  const first = x => svc || x.on[0];

  const where = svc ? NAMES[svc] : 'streaming';
  const when = `${range(mon)}, ${mon.slice(0, 4)}`;
  const past = !!w;
  const shows = items.filter(x => x.ty === 'tv').length, movies = items.length - shows;
  // The titles a searcher recognises lead: the week's headline picks, English-language titles, then genuinely
  // new series, seasons and movies over library additions, then popularity and vote count. TMDB popularity
  // alone tends to surface small international titles ("Galileo") above the ones people searched for.
  const fame = x => (x.feat ? 4 : 0) + (HERO.has(String(x.t).toLowerCase()) ? 4 : 0)
    + (x.lang === 'en' ? 1.5 : x.lang ? 0 : 0.75) + (x.kind === 'added' ? 0 : 1)
    + Math.log10(1 + (x.pop || 0)) + 0.5 * Math.log10(1 + (x.votes || 0));
  const top = [...items].sort((a, b) => fame(b) - fame(a) || b.pop - a.pop);
  const title = `New on ${where} ${past ? `the week of ${when}` : `this week (${when})`}: every new show & movie | Whatshouldwewatch.tv`;
  const count = [shows && `${shows} show${shows > 1 ? 's' : ''}`, movies && `${movies} movie${movies > 1 ? 's' : ''}`].filter(Boolean).join(' and ');
  const desc = items.length
    ? `${count} new on ${svc ? NAMES[svc] : 'Netflix, HBO Max, Prime Video, Disney+ and more'} ${past ? `the week of ${range(mon)}` : 'this week'}, including ${list(top.slice(0, 3).map(x => x.t))}. See what's new each day.`
    : `Every new show and movie on ${svc ? NAMES[svc] : 'the streaming services'} ${past ? `the week of ${range(mon)}` : 'this week'}, day by day.`;
  const canon = `${BASE}/this-week${svc ? '/' + svc : ''}${w ? '/' + w : ''}`;

  // Order: titles marked "feature" in data/arrivals.json, then this week's home-page hero picks (the curated big
  // names), then new movies, new series, new seasons and finally library additions, each by popularity.
  // Popularity alone put kids' seasons and small imports ahead of the week's big releases.
  const RANK = { movie: 0, series: 1, season: 2, added: 3 };
  const score = x => [x.feat ? 0 : 1, HERO.has(x.t.toLowerCase()) ? 0 : 1, RANK[x.kind] ?? 3];
  const feat = [...top].filter(x => x.backdrop).sort((a, b) => { const A = score(a), B = score(b); return A[0] - B[0] || A[1] - B[1] || A[2] - B[2] || b.pop - a.pop }).slice(0, 3);
  const own = (INTROS[mon] || {})[svc || 'all'];
  const lead = feat.length ? feat : top.slice(0, 3);
  const auto = items.length ? `${list(lead.map(x => x.t))} ${lead.length > 1 ? 'lead' : 'leads'} ${past ? 'the' : 'this'} week's new arrivals on ${svc ? NAMES[svc] : 'the streaming services'}${items.length > lead.length ? `, along with ${items.length - lead.length} more` : ''}.` : '';
  const intro = own || auto;

  // The week's three biggest arrivals as a featured row. New movies and seasons come before older shows a service
  // added (library additions), so the row leads with what's actually new. Wide 16:9 backdrops, the art's own
  // shape, so nothing important gets cropped.
  const hlHtml = feat.length ? `<div class="feat">${feat.map((x, i) => `<a class="fc" href="/title?id=${esc(x.id)}" data-on="${esc(x.on.join(','))}"><div class="fi"><img src="${IMG}w780${esc(x.backdrop)}" alt=""${i ? ' loading="lazy"' : ' fetchpriority="high"'}>${pill(first(x), L)}<div class="ft"><b>${esc(x.t)}</b><small>${esc(label(x))} · ${esc(dayName(x.day))}</small></div></div></a>`).join('')}</div>` : '';

  const days = new Map();
  for (const x of items) { if (!days.has(x.day)) days.set(x.day, []); days.get(x.day).push(x) }
  const sched = days.size
    ? [...days].map(([d, xs]) => `<section class="day"><h2>${esc(dayName(d))}</h2><div class="wgrid">${xs.map(x => tile(x, first(x), L)).join('')}</div></section>`).join('')
    : `<p class="empty">${data ? `Nothing new on ${esc(svc ? NAMES[svc] : 'these services')} yet ${past ? 'that week' : 'this week'}. Check back as the week goes on.` : 'This week\'s list didn\'t load. Try again in a minute.'}</p>`;

  const crumbs = `<a href="/">Home</a> / ${svc || past ? `<a href="/this-week">New this week</a> / ` : ''}${svc ? (past ? `<a href="/this-week/${svc}">${esc(NAMES[svc])}</a> / ${esc(range(mon))}` : esc(NAMES[svc])) : past ? esc(range(mon)) : 'New this week'}`;
  const others = KEYS.filter(k => k !== svc).map(k => `<a href="/this-week/${k}">${esc(NAMES[k])}</a>`).join('');
  const earlier = !svc ? '' : archiveWeeks().filter(x => x !== mon).slice(0, 4).map(x => `<a href="/this-week/${svc || 'netflix'}/${x}">${esc(range(x))}</a>`).join('');

  const body = `<div class="crumbs">${crumbs}</div>
<section class="intro"><h1>New on ${esc(where)}${past ? '' : ' this week'}<span class="hd"> · ${past ? 'Week of ' : ''}${esc(range(mon))}</span></h1>${intro ? `<p>${esc(intro)}</p>` : ''}</section>
<div class="bar-f"><div class="pwrap" id="pwrap"><div class="chips" id="chips" role="group" aria-label="Streaming service"></div></div></div>
<div id="sched">${hlHtml}${sched}<p class="empty" id="svcEmpty" hidden>Nothing new on the selected services this week.</p></div>
<nav class="wk-more" aria-label="More weeks and services"><div><h2>${svc ? `New ${past ? 'that week' : 'this week'} on other services` : 'New this week by service'}</h2><div class="wk-links">${svc ? `<a href="/this-week">All services</a>` : ''}${others}</div></div>${earlier ? `<div><h2>Earlier weeks on ${esc(NAMES[svc])}</h2><div class="wk-links">${earlier}</div></div>` : ''}</nav>
<script>
(()=>{const S=${json(Object.fromEntries(KEYS.map(k => [k, NAMES[k]])))},L=${json(L)},K=${json(KEYS)},CUR=${json(svc)},IMG='${IMG}w92',KEY='wsw-wk-svc';
const e=s=>String(s).replace(/&/g,'&amp;').replace(/</g,'&lt;').replace(/"/g,'&quot;');
const X='<svg class="x" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.5" stroke-linecap="round" aria-hidden="true"><path d="M6 6l12 12M18 6 6 18"/></svg>';
const $=id=>document.getElementById(id),chips=$('chips'),pw=$('pwrap'),sched=$('sched');
let on=new Set(CUR?[CUR]:K);
if(!CUR)try{const s=JSON.parse(sessionStorage.getItem(KEY)||'null');if(s&&Date.now()-(s.t||0)<18e5&&Array.isArray(s.on)){const v=s.on.filter(k=>K.includes(k));if(v.length)on=new Set(v)}}catch(_){}
const pill=k=>'<span class="sv">'+(L[k]?'<img src="'+IMG+e(L[k])+'" alt="">':'')+e(S[k])+'</span>';
function drawChips(){const all=on.size===K.length,p=k=>!all&&on.has(k);
 chips.innerHTML='<button type="button" class="chip all" aria-pressed="'+all+'" data-s="*">All</button>'+K.map(k=>'<button type="button" class="chip" aria-pressed="'+p(k)+'" data-s="'+k+'"'+(p(k)?' aria-label="'+e(S[k])+', selected. Remove filter"':'')+'>'+(L[k]?'<img class="lg" src="'+IMG+e(L[k])+'" alt="">':'')+e(S[k])+(p(k)?X:'')+'</button>').join('');fades()}
function apply(){const all=on.size===K.length;let n=0;
 sched.querySelectorAll('[data-on]').forEach(a=>{const o=a.dataset.on.split(','),m=all?o:o.filter(k=>on.has(k));a.hidden=!m.length;if(!m.length)return;if(a.classList.contains('mt'))n++;
  const sv=a.querySelector('.sv');if(sv&&!CUR)sv.outerHTML=pill(m[0])});
 sched.querySelectorAll('section.day').forEach(s=>{s.hidden=!s.querySelector('.mt:not([hidden])')});
 const em=$('svcEmpty');if(em)em.hidden=!!n||!sched.querySelector('.mt')}
chips.addEventListener('click',ev=>{const b=ev.target.closest('button');if(!b)return;const k=b.dataset.s;
 if(k==='*')on=new Set(K);else if(on.size===K.length)on=new Set([k]);else{on.has(k)?on.delete(k):on.add(k);if(!on.size)on=new Set(K)}
 try{sessionStorage.setItem(KEY,JSON.stringify({on:[...on],t:Date.now()}))}catch(_){}
 /* On a service page, pills lead to that service's page (one service) or the hub (several, or All). */
 if(CUR){if(on.size===1&&!on.has(CUR)){(window.navStart&&navStart(),location.href='/this-week/'+[...on][0]);return}if(!(on.size===1&&on.has(CUR))){(window.navStart&&navStart(),location.href='/this-week');return}}
 drawChips();apply()});
function fades(){pw.classList.toggle('l',chips.scrollLeft>2);pw.classList.toggle('e',chips.scrollLeft+chips.clientWidth>=chips.scrollWidth-2)}
chips.addEventListener('scroll',fades,{passive:true});addEventListener('resize',fades);
drawChips();apply()})();
</script>`;

  const ld = {
    '@context': 'https://schema.org', '@type': 'CollectionPage', name: title.split(' | ')[0], url: canon, description: desc,
    ...(data && { dateModified: data.updated }),
    mainEntity: { '@type': 'ItemList', numberOfItems: items.length, itemListElement: items.slice(0, 50).map((x, i) => ({
      '@type': 'ListItem', position: i + 1,
      item: { '@type': x.ty === 'tv' ? 'TVSeries' : 'Movie', name: x.t, url: `${BASE}/title?id=${x.id}`, ...(x.poster && { image: `${IMG}w500${x.poster}` }) },
    })) },
    breadcrumb: { '@type': 'BreadcrumbList', itemListElement: [
      { '@type': 'ListItem', position: 1, name: 'Home', item: BASE + '/' },
      { '@type': 'ListItem', position: 2, name: 'New this week', item: BASE + '/this-week' },
      ...(svc ? [{ '@type': 'ListItem', position: 3, name: NAMES[svc], item: `${BASE}/this-week/${svc}` }] : []),
      ...(past ? [{ '@type': 'ListItem', position: svc ? 4 : 3, name: range(mon), item: canon }] : []),
    ] },
  };

  res.setHeader('Content-Type', 'text/html; charset=utf-8');
  res.setHeader('Cache-Control', data ? 'public, s-maxage=3600, stale-while-revalidate=21600' : 'public, s-maxage=60');
  // Past weeks older than last week, and weeks with only a couple of arrivals, are thin: kept up, but noindex.
  const thinWeek = (w && w !== archiveWeeks()[0]) || items.length < 3;
  res.status(200).send(page({ title, desc, canon, robots: thinWeek ? 'noindex,follow' : undefined, ld, body }));
}
