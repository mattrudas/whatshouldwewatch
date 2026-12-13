// /sports and /sports/<sport> -> live and upcoming games on the streaming services, rendered on the server
// so search engines see the full schedule.
import { getGames, logos, SPORTS, SVC, BASE } from './_sports.js';
import { page, card, sportTabs, timeEl, esc, json } from './_layout.js';

const list = arr => arr.length <= 2 ? arr.join(' and ') : `${arr.slice(0, -1).join(', ')} and ${arr[arr.length - 1]}`;

export default async function handler(req, res) {
  const u = new URL(req.url, BASE);
  const sport = (u.searchParams.get('sport') || '').toLowerCase();
  if (sport && !SPORTS[sport]) { res.statusCode = 308; res.setHeader('Location', '/sports'); res.end(); return }

  const [all, L] = await Promise.all([getGames(), logos()]);
  const games = sport ? all.filter(g => g.sp === sport) : all;
  const name = sport ? SPORTS[sport] : '';
  const svcs = [...new Set(games.flatMap(g => g.on.map(o => SVC[o.k].n)))];
  const leagues = [...new Set(games.map(g => g.lg))];

  // Dated like the daily "what's on today" roundups people search for. Eastern time, since US schedules are.
  const today = new Date().toLocaleDateString('en-US', { timeZone: 'America/New_York', weekday: 'short', month: 'short', day: 'numeric' });
  const title = sport ? `${name} on TV today (${today}): every game, channel & how to stream | Whatshouldwewatch.tv`
    : `Sports on TV today (${today}): every game, channel & how to stream | Whatshouldwewatch.tv`;
  const desc = games.length
    ? `${games.length} ${name ? name.toLowerCase() + ' ' : ''}game${games.length > 1 ? 's' : ''} streaming this week${leagues.length ? ` (${list(leagues.slice(0, 4))})` : ''}, on ${list(svcs.slice(0, 4))}. See what's live now and where to watch each game.`
    : `Which ${name ? name.toLowerCase() : 'sports'} games are streaming today, and on which service: Peacock, Prime Video, Paramount+, HBO Max, Disney+, Netflix, Apple TV, YouTube TV and Fubo.`;
  // Service filter: every service with a game this week (across all sports, so the row doesn't shift between tabs).
  const keys = Object.keys(SVC).filter(k => all.some(g => g.on.some(o => o.k === k)));
  const meta = Object.fromEntries(keys.map(k => [k, { n: SVC[k].n, c: SVC[k].c, t: SVC[k].t }]));
  const logoMap = Object.fromEntries(keys.filter(k => L[k]).map(k => [k, L[k]]));
  const canon = `${BASE}/sports${sport ? '/' + sport : ''}`;

  // Group: live now, then one section per day (Eastern).
  const groups = [];
  const live = games.filter(g => g.live);
  if (live.length) groups.push(['Live now', '', live]);
  const byDay = new Map();
  for (const g of games.filter(g => !g.live)) {
    const k = new Date(g.at).toLocaleDateString('en-CA', { timeZone: 'America/New_York' });
    if (!byDay.has(k)) byDay.set(k, []); byDay.get(k).push(g);
  }
  for (const [, xs] of byDay) groups.push(['', xs[0].at, xs]);

  const body = `<div class="crumbs"><a href="/">Home</a> / ${sport ? `<a href="/sports">Sports</a> / ${esc(name)}` : 'Sports'}</div>
<section class="intro"><h1>${sport ? `${esc(name)} on TV today` : 'Sports on TV today'}<span class="hd"> · ${esc(today)}</span></h1>
<p>${sport ? `Every ${esc(name.toLowerCase())} game` : 'The games'} on Peacock, Prime Video, Paramount+, HBO Max, Disney+, Hulu, Netflix, Apple TV, YouTube TV and Fubo this week, including games on NBC, CBS, FOX, TNT and ESPN that stream on those services.</p></section>
${sportTabs(sport)}
${games.length && keys.length > 1 ? `<div class="svcf" id="svcf" role="group" aria-label="Streaming services" hidden></div>` : ''}
${groups.length ? groups.map(([h, at, xs]) => `<section class="day"><h2>${h ? esc(h) : timeEl(at, 'd')}</h2><div class="grid">${xs.map(g => card(g, L)).join('')}</div></section>`).join('')
    : `<p class="empty">No ${name ? esc(name.toLowerCase()) + ' ' : ''}games on these services this week. ${sport === 'baseball' ? 'MLB is in its off-season.' : ''}</p>`}
<p class="empty" id="svcEmpty" hidden>No games on the selected services this week.</p>
${games.length && keys.length > 1 ? `<script>
/* Streaming service filter, same behaviour as the home page chips. Kept for 30 minutes within a visit, across sport tabs. */
(()=>{const S=${json(meta)},L=${json(logoMap)},K=${json(keys)},IMG='https://image.tmdb.org/t/p/w92',KEY='wsw-sp-svc';
const bar=document.getElementById('svcf'),empty=document.getElementById('svcEmpty');bar.hidden=false;
const X='<svg class="x" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.5" stroke-linecap="round" aria-hidden="true"><path d="M6 6l12 12M18 6 6 18"/></svg>';
const e=s=>String(s).replace(/&/g,'&amp;').replace(/</g,'&lt;').replace(/"/g,'&quot;');
let on=new Set(K);try{const s=JSON.parse(sessionStorage.getItem(KEY)||'null');if(s&&Date.now()-(s.t||0)<18e5&&Array.isArray(s.on)){const v=s.on.filter(k=>K.includes(k));if(v.length)on=new Set(v)}}catch(_){}
const pill=(o,more)=>'<span class="sv">'+(L[o.k]?'<img class="svi" src="'+IMG+e(L[o.k])+'" alt="">':'')+e(S[o.k].n)+(o.via?' · '+e(o.via):'')+(more?' +'+more:'')+'</span>';
function draw(){const all=on.size===K.length,sel=k=>!all&&on.has(k);
 bar.innerHTML='<button class="chip all" aria-pressed="'+all+'" data-s="*">All</button>'+K.map(k=>'<button class="chip" aria-pressed="'+sel(k)+'" data-s="'+k+'"'+(sel(k)?' aria-label="'+e(S[k].n)+', selected. Remove filter"':'')+'>'+(L[k]?'<img class="lg" src="'+IMG+e(L[k])+'" alt="">':'')+e(S[k].n)+(sel(k)?X:'')+'</button>').join('');
 let n=0;document.querySelectorAll('.gm[data-on]').forEach(a=>{let o=[];try{o=JSON.parse(a.dataset.on)}catch(_){}const m=all?o:o.filter(x=>on.has(x.k));a.hidden=!m.length;if(!m.length)return;n++;
  const s=S[m[0].k];if(!s)return;a.style.setProperty('--c',s.c);a.style.setProperty('--t',s.t);a.classList.toggle('light',s.t!=='#fff');a.querySelector('.gm-sv').innerHTML=pill(m[0],m.length-1)});
 document.querySelectorAll('section.day').forEach(s=>{s.hidden=!s.querySelector('.gm:not([hidden])')});empty.hidden=!!n||!document.querySelector('.gm[data-on]')}
bar.addEventListener('click',ev=>{const b=ev.target.closest('button');if(!b)return;const k=b.dataset.s;
 if(k==='*')on=new Set(K);else if(on.size===K.length)on=new Set([k]);else{on.has(k)?on.delete(k):on.add(k);if(!on.size)on=new Set(K)}
 try{sessionStorage.setItem(KEY,JSON.stringify({on:[...on],t:Date.now()}))}catch(_){}draw()});
draw()})();
</script>` : ''}`;

  const ld = {
    '@context': 'https://schema.org', '@type': 'CollectionPage', name: title.split(' | ')[0], url: canon, description: desc,
    breadcrumb: { '@type': 'BreadcrumbList', itemListElement: [
      { '@type': 'ListItem', position: 1, name: 'Home', item: BASE + '/' },
      { '@type': 'ListItem', position: 2, name: 'Sports', item: BASE + '/sports' },
      ...(sport ? [{ '@type': 'ListItem', position: 3, name, item: canon }] : []),
    ] },
  };

  res.setHeader('Content-Type', 'text/html; charset=utf-8');
  res.setHeader('Cache-Control', 'public, s-maxage=300, stale-while-revalidate=600');
  res.status(200).send(page({ title, desc, canon, ld, body }));
}
