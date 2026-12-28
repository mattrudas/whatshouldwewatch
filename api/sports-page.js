// /sports and /sports/<sport> -> live and upcoming games on the streaming services, rendered on the server
// so search engines see the full schedule.
// Filters, same pattern as the home page: streaming service pills on the left, a multi-select Sport dropdown
// on the right. One sport lives at /sports/<sport>; several at /sports?sports=a,b (canonical /sports).
// ?frag=1 returns just the parts that change (JSON) so the Sport filter can swap them in without a reload.
import { getGames, logos, nextStart, SPORTS, SVC } from './_sports.js';
import { page, card, timeEl, esc, json } from './_layout.js';
import { TEAM_LEAGUES, leagueTeams } from './_teams.js';
import { BASE, list } from './_util.js';

const KEYS = Object.keys(SPORTS);
const CHEV = '<svg class="chev" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.5" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M6 9l6 6 6-6"/></svg>';

export default async function handler(req, res) {
  const u = new URL(req.url, BASE);
  const one = (u.searchParams.get('sport') || '').toLowerCase();
  if (one && !SPORTS[one]) { res.statusCode = 308; res.setHeader('Location', '/sports'); res.end(); return }
  const asked = one ? [one] : (u.searchParams.get('sports') || '').toLowerCase().split(',');
  let sel = KEYS.filter(k => asked.includes(k));
  if (sel.length === KEYS.length) sel = [];
  const frag = u.searchParams.has('frag');

  const [all, L] = await Promise.all([getGames(), logos()]);
  // A week of games, except the college football page, which lists the whole bowl / playoff run it loads (3 weeks).
  const week = Date.now() + 7 * 864e5;
  const games = (sel.length ? all.filter(g => sel.includes(g.sp)) : all).filter(g => g.live || new Date(g.at) < week || (sel.length === 1 && sel[0] === 'college-football'));
  const sport = sel.length === 1 ? sel[0] : '';
  const names = sel.map(k => SPORTS[k]);
  const name = names.length ? list(names) : '';
  const svcs = [...new Set(games.flatMap(g => g.on.map(o => SVC[o.k].n)))];
  const leagues = [...new Set(games.map(g => g.lg))];

  // One sport with nothing this week (an off-season, or a long break): say when it's back, point to the
  // sports that do have games, and to the team schedules below, instead of an empty page.
  const nextAt = sport && !games.length ? await nextStart(sport) : '';
  const nextDay = nextAt ? new Date(nextAt).toLocaleDateString('en-US', { timeZone: 'America/New_York', weekday: 'short', month: 'short', day: 'numeric', year: 'numeric' }) : '';
  const offSeason = sport && !games.length && (!nextAt || new Date(nextAt) - Date.now() > 14 * 864e5);

  // Dated like the daily "what's on today" roundups people search for. Eastern time, since US schedules are.
  const today = new Date().toLocaleDateString('en-US', { timeZone: 'America/New_York', weekday: 'short', month: 'short', day: 'numeric' });
  const title = `${name || 'Sports'} on TV today (${today}): every game, channel & how to stream | Whatshouldwewatch.tv`;
  const desc = games.length
    ? `${games.length} ${name ? name.toLowerCase() + ' ' : ''}game${games.length > 1 ? 's' : ''} streaming this week${leagues.length ? ` (${list(leagues.slice(0, 4))})` : ''}, on ${list(svcs.slice(0, 4))}. See what's live now and where to watch each game.`
    : sport ? `${name} is ${offSeason ? 'in its off-season' : 'between games this week'}${nextDay ? `; the next game is ${nextDay}` : ''}. See every team's streaming schedule, and which other sports are on TV and streaming today.`
    : `Which ${name ? name.toLowerCase() : 'sports'} games are streaming today, and on which service: Peacock, Prime Video, Paramount+, HBO Max, Disney+, Netflix, Apple TV, YouTube TV and Fubo.`;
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
  // On the all-sports page, each day leads with NFL, college football and NBA; smaller leagues show at most 4 games a
  // day with a "+N more" card to their own page. League pages (/sports/hockey) list every game.
  const PRI = { 'NFL': 0, 'College Football': 1, 'NBA': 2 };
  const trim = xs => {
    const srt = [...xs].sort((a, b) => (PRI[a.lg] ?? 9) - (PRI[b.lg] ?? 9) || new Date(a.at) - new Date(b.at));
    if (sport) return srt;
    const n = {}, out = [], more = {};
    for (const g of srt) { if ((PRI[g.lg] ?? 9) < 3) { out.push(g); continue } n[g.lg] = (n[g.lg] || 0) + 1; if (n[g.lg] <= 4) out.push(g); else (more[g.lg] = more[g.lg] || { c: 0, sp: g.sp }).c++ }
    return out.concat(Object.entries(more).map(([lg, m]) => ({ more: 1, lg, ...m })));
  };
  for (const [, xs] of byDay) groups.push(['', xs[0].at, trim(xs)]);

  const crumbs = `<a href="/">Home</a> / ${sport ? `<a href="/sports">Sports</a> / ${esc(name)}` : 'Sports'}`;
  const intro = `<h1>${esc(name || 'Sports')} on TV today<span class="hd"> · ${esc(today)}</span></h1>
<p>${name ? `Every ${esc(name.toLowerCase())} game` : 'The games'} on Peacock, Prime Video, Paramount+, HBO Max, Disney+, Hulu, Netflix, Apple TV, YouTube TV and Fubo this week, including games on NBC, CBS, FOX, TNT and ESPN that stream on those services.</p>`;
  const offNote = () => {
    const others = KEYS.filter(k => k !== sport).map(k => [k, all.filter(g => g.sp === k).length]).filter(([, n]) => n);
    const lgs = Object.values(TEAM_LEAGUES).some(t => t.sp === sport);
    return `<div class="off"><p><strong>${esc(name)} ${offSeason ? 'is in its off-season.' : 'has no games on these services this week.'}</strong> ${nextDay ? `The next game is scheduled for ${esc(nextDay)}.` : ''}${lgs ? ' Every team’s schedule is below.' : ''}</p>`
      + (others.length ? `<p>On this week instead: ${others.map(([k, n]) => `<a href="/sports/${k}">${esc(SPORTS[k])}</a> (${n} game${n > 1 ? 's' : ''})`).join(', ')}.</p>` : '')
      + `<style>.off{margin:8px 0 0;max-width:720px}.off p{margin:0 0 8px;color:var(--dim);font-size:16px;line-height:1.5}.off strong{color:var(--ink);font-weight:600}.off a{color:var(--ink)}</style></div>`;
  };
  let sched = (groups.length ? groups.map(([h, at, xs]) => `<section class="day"><h2>${h ? esc(h) : timeEl(at, 'd')}</h2><div class="grid">${xs.map(g => g.more ? `<a class="gmore" href="/sports/${g.sp}">+${g.c} more ${esc(g.lg)} game${g.c > 1 ? 's' : ''}</a>` : card(g, L)).join('')}</div></section>`).join('')
    + '<style>.gmore{display:flex;align-items:center;justify-content:center;text-align:center;min-height:120px;border:1px dashed var(--line);border-radius:16px;color:var(--dim);text-decoration:none;font:500 15px/1.35 "Hanken Grotesk",system-ui,sans-serif}.gmore:hover{color:var(--ink)}</style>'
    : sport ? offNote()
    : `<p class="empty">No games on these services this week.</p>`)
    + '<p class="empty" id="svcEmpty" hidden>No games on the selected services this week.</p>';

  // Team schedule pages for the leagues shown (all four on /sports). Part of the swapped schedule so it follows the Sport filter.
  const lgKeys = Object.keys(TEAM_LEAGUES).filter(k => !sel.length || sel.includes(TEAM_LEAGUES[k].sp));
  const teamLists = await Promise.all(lgKeys.map(async k => [k, await leagueTeams(k)]));
  // Each league: a heading row with the league's logo, then two rows of team blocks that scroll sideways.
  // ESPN's dark-background league logo, falling back to the standard one, then to no logo.
  const lgLogo = k => `https://a.espncdn.com/i/teamlogos/leagues/500-dark/${k}.png`;
  const lgFallback = `if(!this.dataset.f){this.dataset.f=1;this.src=this.src.replace('/500-dark/','/500/')}else this.remove()`;
  const teamsHtml = teamLists.filter(([, ts]) => ts.length).map(([k, ts]) => `<section class="tms"><div class="tms-h"><img src="${lgLogo(k)}" alt="" loading="lazy" onerror="${lgFallback}"><h2>${esc(TEAM_LEAGUES[k].lg)} team streaming schedules</h2></div><ul>${ts.slice().sort((a, b) => a.full.localeCompare(b.full)).map(t => `<li><a href="/team/${k}/${esc(t.slug)}" title="${esc(t.full)} streaming schedule">${t.logo ? `<img src="${esc(t.logo)}" alt="" loading="lazy">` : ''}<span>${esc(t.n || t.full)}</span></a></li>`).join('')}</ul></section>`).join('');
  sched += teamsHtml ? `<style>.tms{margin-top:clamp(56px,6vw,80px);padding-top:clamp(32px,4vw,48px);border-top:1px solid var(--line)}.tms+.tms{margin-top:clamp(40px,5vw,56px)}.tms-h{display:flex;align-items:center;gap:12px;margin:0 0 24px}.tms-h img{width:40px;height:40px;object-fit:contain;flex:none}.tms h2{font-size:24px;margin:0}.tms ul{list-style:none;margin:0 calc(-1*var(--gut));padding:0 var(--gut) 8px;display:grid;grid-template-rows:repeat(2,auto);grid-auto-flow:column;grid-auto-columns:minmax(200px,1fr);gap:12px;overflow-x:auto;scroll-snap-type:x proximity;scroll-padding:0 var(--gut);scrollbar-width:none}.tms ul::-webkit-scrollbar{display:none}.tms li{scroll-snap-align:start}.tms a{display:flex;align-items:center;gap:14px;height:100%;min-height:72px;padding:12px 16px;border-radius:12px;background:var(--panel);border:1px solid var(--line);color:var(--ink);text-decoration:none;font-size:16px;font-weight:500;transition:border-color .2s,background .2s}.tms a:hover{border-color:var(--dim);background:#2c2c2c}.tms a span{overflow:hidden;text-overflow:ellipsis;white-space:nowrap}.tms li img{width:36px;height:36px;object-fit:contain;flex:none}@media(max-width:600px){.tms h2{font-size:20px}.tms-h img{display:none}.tms ul{grid-auto-columns:minmax(168px,1fr)}.tms a{min-height:64px;padding:10px 14px;gap:12px}.tms li img{width:32px;height:32px}}</style>${teamsHtml}` : '';

  if (frag) {
    res.setHeader('Content-Type', 'application/json; charset=utf-8');
    res.setHeader('Cache-Control', 'public, s-maxage=300, stale-while-revalidate=600');
    res.status(200).json({ title, crumbs, intro, sched });
    return;
  }

  // Service pills: every service with a game this week (across all sports, so the row doesn't shift).
  const keys = Object.keys(SVC).filter(k => all.some(g => g.on.some(o => o.k === k)));
  const meta = Object.fromEntries(keys.map(k => [k, { n: SVC[k].n, c: SVC[k].c, t: SVC[k].t }]));
  const logoMap = Object.fromEntries(keys.filter(k => L[k]).map(k => [k, L[k]]));

  const body = `<div class="crumbs" id="crumbs">${crumbs}</div>
<section class="intro" id="intro">${intro}</section>
<div class="bar-f">
  <div class="pwrap" id="pwrap"><div class="chips" id="chips" role="group" aria-label="Streaming service"></div></div>
  <div class="gsel${sel.length ? ' on' : ''}" id="spG"><span class="gl2" id="spL">Sport:</span><span class="gbox" id="spBox"><button type="button" class="dd-btn" id="spBtn" aria-haspopup="listbox" aria-expanded="false" aria-labelledby="spL spBtn">${esc(sel.length > 1 ? sel.length + ' sports' : name || 'All')}</button>${CHEV}<ul class="dd-menu" id="spMenu" role="listbox" aria-multiselectable="true" aria-labelledby="spL"></ul></span></div>
</div>
<div id="sched">${sched}</div>
<script>
(()=>{const S=${json(meta)},L=${json(logoMap)},K=${json(keys)},SP=${json(SPORTS)},SK=Object.keys(SP),IMG='https://image.tmdb.org/t/p/w92',KEY='wsw-sp-svc';
const e=s=>String(s).replace(/&/g,'&amp;').replace(/</g,'&lt;').replace(/"/g,'&quot;');
const X='<svg class="x" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.5" stroke-linecap="round" aria-hidden="true"><path d="M6 6l12 12M18 6 6 18"/></svg>';
const CHECK='<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.5" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M5 12.5l4.5 4.5L19 7.5"/></svg>';
const $=id=>document.getElementById(id),chips=$('chips'),pw=$('pwrap'),sched=$('sched');

/* Streaming service pills (left). Same behaviour as the home page. Kept for 30 minutes within a visit. */
let on=new Set(K);try{const s=JSON.parse(sessionStorage.getItem(KEY)||'null');if(s&&Date.now()-(s.t||0)<18e5&&Array.isArray(s.on)){const v=s.on.filter(k=>K.includes(k));if(v.length)on=new Set(v)}}catch(_){}
const pill=(o,more)=>'<span class="sv">'+(L[o.k]?'<img class="svi" src="'+IMG+e(L[o.k])+'" alt="">':'')+e(S[o.k].n)+(o.via?' · '+e(o.via):'')+(more?' +'+more:'')+'</span>';
function drawChips(){const all=on.size===K.length,p=k=>!all&&on.has(k);
 chips.innerHTML='<button type="button" class="chip all" aria-pressed="'+all+'" data-s="*">All</button>'+K.map(k=>'<button type="button" class="chip" aria-pressed="'+p(k)+'" data-s="'+k+'"'+(p(k)?' aria-label="'+e(S[k].n)+', selected. Remove filter"':'')+'>'+(L[k]?'<img class="lg" src="'+IMG+e(L[k])+'" alt="">':'')+e(S[k].n)+(p(k)?X:'')+'</button>').join('');fades()}
function apply(){const all=on.size===K.length;let n=0;
 sched.querySelectorAll('.gm[data-on]').forEach(a=>{let o=[];try{o=JSON.parse(a.dataset.on)}catch(_){}const m=all?o:o.filter(x=>on.has(x.k));a.hidden=!m.length;if(!m.length)return;n++;
  const s=S[m[0].k];if(!s)return;a.style.setProperty('--c',s.c);a.style.setProperty('--t',s.t);a.classList.toggle('light',s.t!=='#fff');a.querySelector('.gm-sv').innerHTML=pill(m[0],m.length-1)});
 sched.querySelectorAll('section.day').forEach(s=>{s.hidden=!s.querySelector('.gm:not([hidden])')});
 const em=$('svcEmpty');if(em)em.hidden=!!n||!sched.querySelector('.gm[data-on]')}
chips.addEventListener('click',ev=>{const b=ev.target.closest('button');if(!b)return;const k=b.dataset.s;
 if(k==='*')on=new Set(K);else if(on.size===K.length)on=new Set([k]);else{on.has(k)?on.delete(k):on.add(k);if(!on.size)on=new Set(K)}
 try{sessionStorage.setItem(KEY,JSON.stringify({on:[...on],t:Date.now()}))}catch(_){}drawChips();apply()});
function fades(){pw.classList.toggle('l',chips.scrollLeft>2);pw.classList.toggle('e',chips.scrollLeft+chips.clientWidth>=chips.scrollWidth-2)}
chips.addEventListener('scroll',fades,{passive:true});addEventListener('resize',fades);

/* Sport dropdown (right), multi-select. One sport -> /sports/<sport>, several -> /sports?sports=a,b. */
let sel=new Set(${json(sel)});const g=$('spG'),box=$('spBox'),btn=$('spBtn'),menu=$('spMenu');
const picked=()=>SK.filter(k=>sel.has(k));
const items=()=>[...menu.querySelectorAll('button')];
function drawSp(){const a=picked();btn.textContent=!a.length?'All':a.length===1?SP[a[0]]:a.length+' sports';g.classList.toggle('on',a.length>0);
 if(!menu.firstChild)menu.innerHTML=['',...SK].map(k=>'<li role="none"><button type="button" role="option" data-v="'+k+'" tabindex="-1">'+(k?e(SP[k]):'All')+CHECK+'</button></li>').join('');
 items().forEach(b=>b.setAttribute('aria-selected',b.dataset.v?sel.has(b.dataset.v):!a.length))}
const fit=()=>{menu.style.left='';menu.style.right='';const pad=12,m=menu.getBoundingClientRect(),bx=box.getBoundingClientRect();
 if(m.left<pad){menu.style.right='auto';menu.style.left=(pad-bx.left)+'px'}else if(m.right>innerWidth-pad){menu.style.left='auto';menu.style.right=(bx.right-(innerWidth-pad))+'px'}};
const open=()=>{drawSp();box.classList.add('open');btn.setAttribute('aria-expanded','true');fit();const c=items().find(b=>b.getAttribute('aria-selected')==='true')||items()[0];c&&c.focus({preventScroll:true})};
const close=f=>{box.classList.remove('open');btn.setAttribute('aria-expanded','false');if(f)btn.focus()};
btn.addEventListener('click',()=>box.classList.contains('open')?close():open());
btn.addEventListener('keydown',ev=>{if(['ArrowDown','ArrowUp','Enter',' '].includes(ev.key)){ev.preventDefault();open()}});
menu.addEventListener('click',ev=>{const b=ev.target.closest('button');if(!b)return;const v=b.dataset.v;
 if(!v)sel.clear();else{sel.has(v)?sel.delete(v):sel.add(v);if(sel.size===SK.length)sel.clear()}
 drawSp();load()});
menu.addEventListener('keydown',ev=>{const a=items(),i=a.indexOf(document.activeElement);
 if(ev.key==='ArrowDown'){ev.preventDefault();a[Math.min(a.length-1,i+1)].focus()}else if(ev.key==='ArrowUp'){ev.preventDefault();a[Math.max(0,i-1)].focus()}
 else if(ev.key==='Home'){ev.preventDefault();a[0].focus()}else if(ev.key==='End'){ev.preventDefault();a[a.length-1].focus()}
 else if(ev.key==='Escape'){ev.preventDefault();close(true)}else if(ev.key==='Tab')close()});
document.addEventListener('click',ev=>{if(!ev.target.closest('#spBox'))close()});

const localize=root=>root.querySelectorAll('time[data-k]').forEach(el=>{const d=new Date(el.dateTime);if(isNaN(d))return;const k=el.dataset.k;
 const t=d.toLocaleTimeString('en-US',{hour:'numeric',minute:'2-digit',timeZoneName:'short'});
 el.textContent=k==='d'?d.toLocaleDateString('en-US',{weekday:'long',month:'short',day:'numeric'}):k==='dt'?d.toLocaleDateString('en-US',{weekday:'short',month:'short',day:'numeric'})+', '+t:t.replace(/ [A-Z]{2,4}$/,'')});
let tok=0,tmr;
function load(){clearTimeout(tmr);tmr=setTimeout(async()=>{const a=picked(),t=++tok;sched.classList.add('ld');
 const path=a.length===1?'/sports/'+a[0]:'/sports'+(a.length?'?sports='+a.join(','):'');
 try{const r=await fetch('/api/sports-page?frag=1'+(a.length?'&sports='+a.join(','):''));if(!r.ok)throw 0;const j=await r.json();if(t!==tok)return;
  $('crumbs').innerHTML=j.crumbs;$('intro').innerHTML=j.intro;sched.innerHTML=j.sched;document.title=j.title;localize($('intro'));localize(sched);apply();
  history.replaceState(history.state,'',path)}catch(_){if(t===tok)location.href=path}finally{if(t===tok)sched.classList.remove('ld')}},250)}

drawChips();apply()})();
</script>
<script src="/carousel.js"></script>`;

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
