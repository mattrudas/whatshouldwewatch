// /team/<league>/<team> -> "<Team> schedule <season>": every game this season, with the channel for each and
// where to stream it, plus results so far. Rendered on the server so search engines see the whole season.
// Every team in TEAM_LEAGUES (api/_teams.js) has a page; anything else is a 404.
import { getGames, logos, SPORTS, SVC, BASE } from './_sports.js';
import { TEAM_LEAGUES, leagueTeams, teamSeason, localStream, OUT_OF_MARKET } from './_teams.js';
import { page, svcPill, timeEl, esc } from './_layout.js';

const list = xs => xs.length < 3 ? xs.join(' and ') : `${xs.slice(0, -1).join(', ')} and ${xs[xs.length - 1]}`;
const et = (iso, o) => new Date(iso).toLocaleString('en-US', { timeZone: 'America/New_York', ...o });

const CSS = `<style>
/* Team logo on its own line between the breadcrumbs and the heading. */
.tlogo{display:block;width:clamp(64px,7vw,96px);height:clamp(64px,7vw,96px);object-fit:contain;margin:0 0 16px}
.tsec{margin-top:clamp(32px,4vw,48px)}
.tsec h2{font-size:24px;margin:0 0 20px}
.tmore>.tl{margin-top:8px}
.tl{list-style:none;margin:0;padding:0;border-top:1px solid var(--line)}
.tg{display:grid;grid-template-columns:minmax(150px,200px) minmax(0,1fr) minmax(0,1.3fr) auto;align-items:center;gap:8px 20px;padding:14px 0;border-bottom:1px solid var(--line);font-size:15px}
.tg-d{color:var(--dim)}
.tg-o{display:flex;align-items:center;gap:12px;min-width:0;font-weight:500}
.tg-o .va{color:var(--dim);font-weight:400;min-width:18px;text-align:center}
.tg-o img{display:block;width:32px;height:32px;object-fit:contain;flex:none;margin:0}
.tg-o a,.tg-o .on{display:inline-flex;align-items:center;gap:12px;min-width:0;color:inherit;text-decoration:none}.tg-o a:hover{text-decoration:underline}
.tg-w{display:flex;flex-wrap:wrap;gap:6px;align-items:center;min-width:0}
.tg-w .loc{color:var(--dim);text-decoration:none}.tg-w a.loc:hover{color:var(--ink);text-decoration:underline}
/* Local-games note: open on desktop, collapsed on phones (script below the markup). */
.tloc{margin-top:20px;border:1px solid var(--line);border-radius:14px;font-size:15px;color:var(--dim)}.tloc b{color:var(--ink);font-weight:500}
.tloc>summary{list-style:none;cursor:pointer;display:flex;align-items:center;justify-content:space-between;gap:12px;padding:14px 18px}.tloc>summary::-webkit-details-marker{display:none}
.tloc>summary svg{width:18px;height:18px;flex:none;color:var(--dim);transition:transform .2s}.tloc[open]>summary svg{transform:rotate(180deg)}
.tloc>.tb{overflow:hidden}.tloc .tb p{margin:0;max-width:none;padding:0 18px 16px}
.tloc.shut>summary svg{transform:none}
.tg-r{text-align:right;white-space:nowrap;font-variant-numeric:tabular-nums}
.tg-r .w{color:#4ade80}.tg-r .l{color:#f87171}
.tg-r .live{color:#F2B705}
.tmore{margin-top:24px}
.tg.tg-h{padding:10px 0;font-size:13px;color:var(--dim);font-weight:500}
.tg-h .tg-r{text-align:right}
.tg-h{display:none}@media(min-width:761px){.tg-h{display:grid}}
/* Phones: each game is a compact block. Date (result or Live on the right), then the matchup, then where to watch. */
@media(max-width:760px){.tg{grid-template-columns:minmax(0,1fr) auto;gap:8px 12px;padding:14px 0}
 .tg-d{grid-row:1;grid-column:1;font-size:14px}.tg-r{grid-row:1;grid-column:2;font-size:14px}
 .tg-o{grid-row:2;grid-column:1/-1;gap:8px;font-size:16px}.tg-o img{width:28px;height:28px}.tg-o a,.tg-o .on{gap:8px}
 .tg-w{grid-row:3;grid-column:1/-1}.tg-w .sv{font-size:12px}.tg-w .loc{font-size:14px}
 .tsec h2{font-size:20px}}
</style>`;

export default async function handler(req, res) {
  const u = new URL(req.url, BASE);
  const key = (u.searchParams.get('lg') || '').toLowerCase().replace(/[^a-z]/g, '');
  const slug = (u.searchParams.get('team') || '').toLowerCase().replace(/[^a-z0-9-]/g, '').slice(0, 80);
  const L0 = TEAM_LEAGUES[key];
  res.setHeader('Content-Type', 'text/html; charset=utf-8');
  const missing = () => {
    res.setHeader('Cache-Control', 'public, s-maxage=600, stale-while-revalidate=600');
    res.status(404).send(page({ title: 'Team not found | Whatshouldwewatch.tv', desc: 'This team page does not exist.', robots: 'noindex',
      body: `<div class="crumbs"><a href="/">Home</a> / <a href="/sports">Sports</a></div><section class="intro"><h1>Team not found</h1><p>We don't have a schedule page for this team yet. Here's <a href="/sports">what's on now</a>.</p></section>` }));
  };
  if (!L0 || !slug) return missing();

  const t = (await leagueTeams(key)).find(x => x.slug === slug);
  if (!t) return missing();
  const [{ season, games }, week, L] = await Promise.all([teamSeason(key, t), getGames(), logos()]);
  const live = new Set(week.map(g => g.slug));
  const sport = SPORTS[L0.sp];

  const left = games.filter(g => !g.final), done = games.filter(g => g.final);
  const next = left[0];
  const nat = left.filter(g => g.on.length);
  const bySvc = {};
  for (const g of nat) for (const o of g.on) if (o.k !== 'ytv' && o.k !== 'fubo') bySvc[o.k] = (bySvc[o.k] || 0) + 1;
  const svcRank = Object.entries(bySvc).sort((a, b) => b[1] - a[1]);
  const locals = [...new Set(left.flatMap(g => g.local))];
  // How to stream the local-only games (one line per regional network, plus the out-of-market package).
  const locN = left.filter(g => !g.on.length && g.local.length).length, oom = OUT_OF_MARKET[key];
  const locWays = locals.map(n => { const d = localStream(n); return d ? `${n}, which streams on ${d} (or with a TV provider sign-in)` : `${n}, which you can stream with its own app or a TV provider sign-in` });
  const localTxt = locN && locWays.length ? `In the ${t.n}${/s$/i.test(t.n) ? "'" : "'s"} home area they're on ${list(locWays)}.${oom ? ` Outside the area, they stream on ${oom}.` : ''}` : '';
  const w = done.filter(g => g.win === 'W').length, l = done.filter(g => g.win === 'L').length;
  const yr = season || new Date().getFullYear();

  // Rows show the cheaper services; YouTube TV and Fubo only when nothing else has the game.
  const shown = g => { const a = g.on.filter(o => o.k !== 'ytv' && o.k !== 'fubo'); return a.length ? a : g.on };
  const where = g => g.on.length
    ? shown(g).map(o => svcPill(o, L)).join('')
    : g.local.length ? `<a class="loc" href="#local">Local TV · ${esc(g.local.join(', '))}</a>` : '<span class="loc">TV to be announced</span>';
  const whereTxt = g => g.on.length ? list([...new Set([...g.tv, ...g.on.map(o => SVC[o.k].n)])]) : g.local.length ? `local TV (${g.local.join(', ')})` : 'a channel still to be announced';
  const opp = g => {
    const name = `${g.opp.logo ? `<img src="${esc(g.opp.logo)}" alt="" loading="lazy">` : ''}${esc(g.opp.n)}`;
    // The page's own team logo first, then vs/at and the opponent.
    return `${t.logo ? `<img src="${esc(t.logo)}" alt="${esc(t.n)}" loading="lazy">` : ''}<span class="va">${g.home ? 'vs' : 'at'}</span>${live.has(g.slug) ? `<a href="/game/${esc(g.slug)}">${name}</a>` : `<span class="on">${name}</span>`}`;
  };
  const row = g => `<li class="tg"><div class="tg-d">${g.final || g.tba ? esc(et(g.at, { weekday: 'short', month: 'short', day: 'numeric' })) + (g.tba && !g.final ? ' · Time TBA' : '') : timeEl(g.at, 'dt')}${g.post ? ' · Playoffs' : ''}</div>
<div class="tg-o">${opp(g)}</div><div class="tg-w">${where(g)}</div>
<div class="tg-r">${g.final ? `<span class="${g.win === 'W' ? 'w' : g.win === 'L' ? 'l' : ''}">${esc(g.win)}</span> ${esc(g.my)}–${esc(g.their)}` : g.live ? `<span class="live">Live${g.detail ? ' · ' + esc(g.detail) : ''}</span>` : ''}</div></li>`;

  // Column headings (desktop; rows stack on phones).
  const head = res => `<li class="tg tg-h" aria-hidden="true"><div>Date</div><div>Opponent</div><div>Where to watch</div><div class="tg-r">${res ? 'Result' : ''}</div></li>`;
  // Upcoming games, one section per month (Eastern).
  const months = [];
  for (const g of left) {
    const m = et(g.at, { month: 'long', year: 'numeric' });
    if (!months.length || months[months.length - 1][0] !== m) months.push([m, []]);
    months[months.length - 1][1].push(g);
  }

  const title = `${t.n} streaming schedule ${yr}: TV channel for every ${t.full} game | Whatshouldwewatch.tv`;
  const desc = left.length
    ? `The ${t.n} streaming and TV schedule: all ${left.length} remaining ${t.full} games, with the channel for each and where to stream it${svcRank.length ? ` (${list(svcRank.slice(0, 4).map(([k]) => SVC[k].n))})` : ''}. Next up: ${next.home ? 'vs' : 'at'} ${next.opp.n}, ${et(next.at, { month: 'short', day: 'numeric' })}.`
    : `The ${t.full} ${yr} season: every result, and where each game was on.`;
  const canon = `${BASE}/team/${key}/${slug}`;

  const faq = [];
  if (next) faq.push([`What channel is the ${t.n} game on?`, `The next game, ${next.home ? 'at home against' : 'away at'} the ${next.opp.full || next.opp.n} on ${next.tba ? et(next.at, { weekday: 'long', month: 'short', day: 'numeric' }) + ' (time to be announced)' : et(next.at, { weekday: 'long', month: 'short', day: 'numeric', hour: 'numeric', minute: '2-digit' }) + ' ET'}, is on ${whereTxt(next)}.`]);
  if (left.length) faq.push([`Where can I stream ${t.n} games without cable?`, `${nat.length} of the ${left.length} remaining game${left.length === 1 ? '' : 's'} ${nat.length === 1 ? 'is' : 'are'} on national TV${svcRank.length ? `, streaming on ${list(svcRank.map(([k, c]) => `${SVC[k].n} (${c})`))}` : ''}.${nat.some(g => g.on.some(o => o.k === 'ytv' || o.k === 'fubo')) ? ' YouTube TV and Fubo carry the national TV channels too.' : ''}${locals.length && nat.length < left.length ? ` ${left.length - nat.length === 1 ? 'The other game is' : `The other ${left.length - nat.length} are`} on local TV (${list(locals)}). ${localTxt}` : ''}`]);
  if (done.length) faq.push([`What is the ${t.n} record?`, `${w}–${l} so far this season.`]);

  const ld = {
    '@context': 'https://schema.org',
    '@graph': [
      { '@type': 'SportsTeam', name: t.full, sport, url: canon, ...(t.logo && { logo: t.logo }), memberOf: { '@type': 'SportsOrganization', name: L0.lg } },
      ...left.slice(0, 10).map(g => ({
        '@type': 'SportsEvent', name: g.home ? `${g.opp.full || g.opp.n} at ${t.full}` : `${t.full} at ${g.opp.full || g.opp.n}`, startDate: g.at, sport,
        eventStatus: 'https://schema.org/EventScheduled', eventAttendanceMode: 'https://schema.org/OfflineEventAttendanceMode',
        location: { '@type': 'Place', name: g.home ? `${t.full} home game` : `${g.opp.full || g.opp.n} home game` },
        competitor: [{ '@type': 'SportsTeam', name: t.full }, { '@type': 'SportsTeam', name: g.opp.full || g.opp.n }],
      })),
      ...(faq.length ? [{ '@type': 'FAQPage', mainEntity: faq.map(([q, a]) => ({ '@type': 'Question', name: q, acceptedAnswer: { '@type': 'Answer', text: a } })) }] : []),
    ],
  };

  const body = `${CSS}<div class="crumbs"><a href="/">Home</a> / <a href="/sports">Sports</a> / <a href="/sports/${L0.sp}">${esc(sport)}</a></div>
<section class="intro">${t.logo ? `<img class="tlogo" src="${esc(t.logo)}" alt="${esc(t.full)} logo">` : ''}<h1>${esc(t.full)} streaming &amp; TV schedule ${esc(yr)}</h1>
<p>${done.length ? `${w}–${l} · ` : ''}${left.length ? `${left.length} games left, ${nat.length} on national TV. Every game with its channel and where to stream it.` : 'The season is over. Every result is below.'}</p>
${localTxt ? `<details class="tloc" id="local" open><summary><b>How to stream the ${locN} local game${locN === 1 ? '' : 's'}</b><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.5" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M6 9l6 6 6-6"/></svg></summary><div class="tb"><p>${esc(localTxt)}</p></div></details>
<script>(()=>{const d=document.getElementById('local');if(!d)return;if(matchMedia('(max-width:760px)').matches)d.open=false;
const b=d.querySelector('.tb'),RM=matchMedia('(prefers-reduced-motion: reduce)');let an=null;
/* Gentle open/close: the body eases its height and fades, the arrow turns with it. */
function set(open){if(an){an.cancel();an=null}
 if(RM.matches||!b.animate){d.open=open;return}
 if(open){d.open=true;d.classList.remove('shut');const h=b.scrollHeight;an=b.animate([{height:'0px',opacity:0},{height:h+'px',opacity:1}],{duration:420,easing:'cubic-bezier(.22,1,.36,1)'});an.onfinish=()=>{an=null}}
 else{const h=b.offsetHeight;d.classList.add('shut');an=b.animate([{height:h+'px',opacity:1},{height:'0px',opacity:0}],{duration:320,easing:'cubic-bezier(.4,0,.2,1)'});an.onfinish=()=>{an=null;d.open=false;d.classList.remove('shut')}}}
d.querySelector('summary').addEventListener('click',e=>{e.preventDefault();set(!d.open||d.classList.contains('shut'))});
document.addEventListener('click',e=>{if(e.target.closest('a.loc')&&!d.open)set(true)})})()</script>` : ''}</section>
${months.map(([m, gs]) => `<section class="tsec"><h2>${esc(m)}</h2><ul class="tl">${head(false)}${gs.map(row).join('')}</ul></section>`).join('')}
${done.length ? `<details class="qa tmore"${left.length ? '' : ' open'}><summary><h2 style="font-size:24px">Results so far (${w}–${l})</h2><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.5" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M6 9l6 6 6-6"/></svg></summary><ul class="tl">${head(true)}${done.slice().reverse().map(row).join('')}</ul></details>` : ''}
${faq.length ? `<section class="more"><details class="qa"><summary><h2 style="font-size:24px">${esc(t.n)}: quick answers</h2><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.5" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M6 9l6 6 6-6"/></svg></summary><dl>${faq.map(([q, a]) => `<dt>${esc(q)}</dt><dd>${esc(a)}</dd>`).join('')}</dl></details></section>` : ''}
<p class="note" style="margin-top:24px;color:var(--dim);font-size:14px">Schedules and channels come from ESPN and can change, especially late-season national TV picks. Times are shown in your time zone.</p>`;

  res.setHeader('Cache-Control', `public, s-maxage=${games.some(g => g.live) ? 120 : 1800}, stale-while-revalidate=3600`);
  res.status(200).send(page({ title, desc, canon, ld, body }));
}
