// /team/<league>/<team> -> "<Team> schedule <season>": every game this season, with the channel for each and
// where to stream it, plus results so far. Rendered on the server so search engines see the whole season.
// Every team in TEAM_LEAGUES (api/_teams.js) has a page; anything else is a 404.
import { getGames, logos, SPORTS, SVC, endOf } from './_sports.js';
import { TEAM_LEAGUES, leagueTeams, teamSeason, localStream, OUT_OF_MARKET } from './_teams.js';
import { page, svcPill, timeEl, esc } from './_layout.js';
import { BASE, list, TMDB_IMG } from './_util.js';

const et = (iso, o) => new Date(iso).toLocaleString('en-US', { timeZone: 'America/New_York', ...o });

const CSS = `<style>
/* Team logo on its own line between the breadcrumbs and the heading. */
.tlogo{display:block;width:clamp(64px,7vw,96px);height:clamp(64px,7vw,96px);object-fit:contain;margin:0 0 16px}
/* Next game: the answer to "what channel is the game on" before anything else. */
.tnext{margin-top:24px;padding:20px 24px;border:1px solid var(--line);border-radius:16px;background:var(--hov);display:grid;gap:10px}
/* Team-branded fill: the team colour fading across the card, darkened so white text stays readable. */
.tnext[style]{background:linear-gradient(120deg,color-mix(in srgb,var(--tc) 62%,#121212) 0%,color-mix(in srgb,var(--tc) 30%,#121212) 100%);border-color:color-mix(in srgb,var(--tc) 55%,transparent)}
.tnext[style] .tn-l,.tnext[style] .tn-d,.tnext[style] .tn-m .va{color:rgba(255,255,255,.75)}
.tn-l{font-size:13px;font-weight:600;letter-spacing:.04em;text-transform:uppercase;color:var(--dim)}
.tn-m{display:flex;align-items:center;gap:12px;font-size:24px;line-height:1.2;flex-wrap:wrap}.tn-m b{font-weight:500}
.tn-m img{width:40px;height:40px;object-fit:contain}.tn-m .va{color:var(--dim);font-size:18px}
.tn-d{font-size:16px;color:var(--dim)}
.tn-w{display:flex;flex-wrap:wrap;gap:8px;align-items:center}.tn-w .loc{color:var(--dim)}
.tn-short{display:none}.tn-ch{display:none}.tg-go{display:none}
.tn-go{margin-left:auto;display:inline-flex;align-items:center;gap:4px;color:var(--ink);text-decoration:none;font-size:15px}.tn-go svg{width:16px;height:16px}.tn-go:hover{text-decoration:underline}
/* Phones: a compact card. The date takes the label's place (and style), and the whole card opens the game page,
   marked by a chevron centred on the right. The service pills stay tappable on top of it. */
@media(max-width:760px){.tnext{position:relative;padding:16px;gap:8px}.tnext.has-go{padding-right:40px}
.tn-nx{display:none}.tn-l{order:-2}.tn-d{order:-1;font-size:13px;font-weight:600;letter-spacing:.04em;text-transform:uppercase}
.tn-m{font-size:20px}.tn-m img{width:32px;height:32px}.tn-full{display:none}.tn-short{display:inline}.tn-w{gap:6px}.one-via .tn-ch{display:inline}.one-via .tn-w .via{display:none}
.tn-go{position:absolute;inset:0;margin:0;justify-content:flex-end;padding-right:14px;border-radius:inherit}.tn-go:hover{text-decoration:none}.tn-go svg{width:20px;height:20px}
.tn-gt{position:absolute;width:1px;height:1px;overflow:hidden;clip:rect(0 0 0 0);white-space:nowrap}
.tn-w>:not(.tn-go){position:relative;z-index:1}}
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
/* Local-games note: collapsed on load everywhere; the text is still in the page for search engines. */
.tloc{margin-top:20px;border:1px solid var(--line);border-radius:16px;font-size:15px;color:var(--dim)}.tloc b{color:var(--ink);font-weight:500}
.tloc>summary{list-style:none;cursor:pointer;display:flex;align-items:center;justify-content:space-between;gap:12px;padding:14px 18px}.tloc>summary::-webkit-details-marker{display:none}
.tloc>summary svg{width:18px;height:18px;flex:none;color:var(--dim);transition:transform .2s}.tloc[open]>summary svg{transform:rotate(180deg)}
.tloc>.tb{overflow:hidden}.tloc .tb-u{color:var(--dim);font-size:13px}.tloc .tb p{margin:0;max-width:none;padding:0 18px 16px}
.tloc.shut>summary svg{transform:none}
.tg-r{text-align:right;white-space:nowrap;font-variant-numeric:tabular-nums}
.tg-r .w{color:#4ade80}.tg-r .l{color:#f87171}
.tg-r .live{color:#F2B705}
.tmore{margin-top:24px}
/* Calendar */
.cal{display:grid;grid-template-columns:repeat(7,minmax(0,1fr));border:1px solid var(--line);border-radius:16px;overflow:hidden}
.cal>div:nth-child(7n){border-right:0}.cal>div:nth-last-child(-n+7){border-bottom:0}
.cal>div{border-right:1px solid var(--line);border-bottom:1px solid var(--line);min-width:0}
.cal .wd{padding:10px 12px;font-size:13px;color:var(--dim)}.cal .ws{display:none}
.cal .cd,.cal .cx{min-height:128px;padding:10px;display:flex;flex-direction:column;gap:8px}
.cal .cx{background:rgba(255,255,255,.015)}
.cal .dn{font-size:13px;color:var(--dim);line-height:1}
.cal .td .dn{display:inline-grid;place-items:center;width:24px;height:24px;margin:-5px 0 0 -5px;border-radius:50%;background:#f5f5f5;color:#1c1c1c;font-weight:600}
.cal .cg{display:flex;flex-direction:column;gap:6px;min-width:0;padding:8px;border:0;border-radius:10px;background:var(--hov);color:inherit;font:inherit;text-align:left;text-decoration:none;cursor:default}
.cal a.cg{cursor:pointer}.cal a.cg:hover{background:rgba(255,255,255,.09)}
.cal .co{display:flex;align-items:center;gap:6px;min-width:0;font-size:14px}
.cal .co img{width:24px;height:24px;object-fit:contain;flex:none}
.cal .co .va{color:var(--dim);font-size:12px}
.cal .co b{font-weight:500;white-space:nowrap;overflow:hidden;text-overflow:ellipsis}
.cal .ct{font-size:13px;color:var(--dim)}.cal .ct.w{color:#4ade80}.cal .ct.l{color:#f87171}.cal .ct.lv{color:#F2B705}
.cal .cs{display:flex;align-items:center;gap:6px;min-width:0;font-size:12px;color:var(--ink)}
.cal .cs img{width:16px;height:16px;border-radius:50%;object-fit:cover;flex:none}
.cal .cs span{white-space:nowrap;overflow:hidden;text-overflow:ellipsis}
.cal .cs.loc i{display:inline-grid;place-items:center;width:16px;height:16px;border-radius:50%;background:var(--line);color:var(--dim);font:600 9px/1 "Hanken Grotesk",system-ui,sans-serif;font-style:normal;flex:none}
.cal-list{display:none}
/* Phones: each month shows its list of games (date, matchup, where to watch) instead of the grid. */
@media(max-width:760px){.cal{display:none}.cal-list{display:block}}
.tg.tg-h{padding:10px 0;font-size:13px;color:var(--dim);font-weight:500}
.tg-h .tg-r{text-align:right}
.tg-h{display:none}@media(min-width:761px){.tg-h{display:grid}}
/* Phones: each game is a compact block. Date (result or Live on the right), then the matchup, then where to watch. */
@media(max-width:760px){.tg{grid-template-columns:minmax(0,1fr) auto;gap:8px 12px;padding:14px 0}
 .tg-d{grid-row:1;grid-column:1;font-size:14px}.tg-r{grid-row:1;grid-column:2;font-size:14px}
 .tg-o{grid-row:2;grid-column:1/-1;gap:8px;font-size:16px}.tg-o img{width:28px;height:28px}.tg-o a,.tg-o .on{gap:8px}
 .tg-w{grid-row:3;grid-column:1/-1}.tg-w .sv{font-size:12px}.tg-w .loc{font-size:14px}
 .tg{position:relative}.tg.has-go{padding-right:32px}.tg-go{display:flex;position:absolute;inset:0;align-items:center;justify-content:flex-end;color:var(--dim)}.tg-go svg{width:20px;height:20px}
 .tg-o a,.tg-o .on{position:relative;z-index:1}.one-via .tn-ch{display:inline}.one-via .tg-w .via{display:none}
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
  // The whole season in one sentence, counted by the first service each game is on (e.g. "12 on Disney+").
  const cnt = {};
  for (const g of nat) { const o = (g.on.filter(o => o.k !== 'ytv' && o.k !== 'fubo')[0]) || g.on[0]; const k = o.k === 'ytv' || o.k === 'fubo' ? 'tv:' + (o.via || 'cable TV') : o.k; cnt[k] = (cnt[k] || 0) + 1 }
  const cntTxt = Object.entries(cnt).sort((a, b) => b[1] - a[1]).map(([k, n]) => `${n} on ${k.startsWith('tv:') ? `${k.slice(3)} (YouTube TV or Fubo)` : k === 'disney' ? 'Disney+ (with an ESPN plan)' : SVC[k].n}`);
  const allTxt = cntTxt.length || locN ? `To stream all ${left.length} of the ${t.n}${/s$/i.test(t.n) ? "'" : "'s"} remaining games: ${list([...cntTxt, ...(locN ? [`${locN} on local TV${locals.length ? ` (${locals.join(', ')})` : ''}`] : [])])}.` : '';
  const upd = et(new Date().toISOString(), { month: 'short', day: 'numeric' });
  const w = done.filter(g => g.win === 'W').length, l = done.filter(g => g.win === 'L').length;
  const yr = season || new Date().getFullYear();

  // Rows show the cheaper services; YouTube TV and Fubo only when nothing else has the game.
  const shown = g => { const a = g.on.filter(o => o.k !== 'ytv' && o.k !== 'fubo'); return a.length ? a : g.on };
  // Team colour for the Next game box: the primary colour, or the alternate when the primary is too dark to show on
  // the dark page (e.g. black or navy).
  const lum = h => { const n = parseInt(h.slice(1), 16), c = [n >> 16, n >> 8 & 255, n & 255].map(v => { v /= 255; return v <= .03928 ? v / 12.92 : ((v + .055) / 1.055) ** 2.4 }); return .2126 * c[0] + .7152 * c[1] + .0722 * c[2] };
  const brand = [t.c, t.c2].find(h => h && lum(h) > .03) || t.c || '';
  const where = g => g.on.length
    ? shown(g).map(o => svcPill(o, L)).join('')
    : g.local.length ? `<a class="loc" href="#local">Local TV · ${esc(g.local.join(', '))}</a>` : '<span class="loc">TV to be announced</span>';
  const whereTxt = g => g.on.length ? list([...new Set([...g.tv, ...g.on.map(o => SVC[o.k].n)])]) : g.local.length ? `local TV (${g.local.join(', ')})` : 'a channel still to be announced';
  const opp = g => {
    const name = `${g.opp.logo ? `<img src="${esc(g.opp.logo)}" alt="" loading="lazy">` : ''}${esc(g.opp.n)}`;
    // The page's own team logo first, then vs/at and the opponent.
    return `${t.logo ? `<img src="${esc(t.logo)}" alt="${esc(t.n)}" loading="lazy">` : ''}<span class="va">${g.home ? 'vs' : 'at'}</span>${live.has(g.slug) ? `<a href="/game/${esc(g.slug)}">${name}</a>` : `<span class="on">${name}</span>`}`;
  };
  // The channel every pill shares (NBA TV, ESPN…), if they all share one: phones show it once, after the date.
  const viaOf = g => { const xs = g.on.length ? shown(g) : []; const v = [...new Set(xs.map(o => o.via || ''))]; return xs.length > 1 && v.length === 1 && v[0] ? v[0] : '' };
  const row = g => { const rv = viaOf(g), go = live.has(g.slug) && !g.final;
    return `<li class="tg${go ? ' has-go' : ''}${rv ? ' one-via' : ''}" data-g="${esc(g.id)}"><div class="tg-d">${g.final || g.tba ? esc(et(g.at, { weekday: 'short', month: 'short', day: 'numeric' })) + (g.tba && !g.final ? ' · Time TBA' : '') : timeEl(g.at, 'dt')}${g.post ? ' · Playoffs' : ''}${rv ? `<span class="tn-ch"> · ${esc(rv)}</span>` : ''}</div>
<div class="tg-o">${opp(g)}</div><div class="tg-w">${where(g)}</div>${go ? `<a class="tg-go" href="/game/${esc(g.slug)}" aria-label="Game details"><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.5" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M9 6l6 6-6 6"/></svg></a>` : ''}
<div class="tg-r">${g.final ? `<span class="${g.win === 'W' ? 'w' : g.win === 'L' ? 'l' : ''}">${esc(g.win)}</span> ${esc(g.my)}–${esc(g.their)}` : g.live ? `<span class="live">Live${g.detail ? ' · ' + esc(g.detail) : ''}</span>` : ''}</div></li>`; };

  // Column headings (desktop; rows stack on phones).
  const head = res => `<li class="tg tg-h" aria-hidden="true"><div>Date</div><div>Opponent</div><div>Where to watch</div><div class="tg-r">${res ? 'Result' : ''}</div></li>`;
  // Month calendars (Eastern dates), from this month to the last scheduled game. Each day with a game shows the
  // opponent, time (or result) and where it streams. Phones show the month's games as a list instead.
  const ymd = iso => new Date(iso).toLocaleDateString('en-CA', { timeZone: 'America/New_York' });
  const byDay = new Map(); for (const g of games) { const k = ymd(g.at); if (!byDay.has(k)) byDay.set(k, []); byDay.get(k).push(g) }
  const todayK = ymd(new Date().toISOString());
  const months = [];
  if (left.length) {
    let [y, m] = todayK.split('-').map(Number); const [ly, lm] = ymd(left[left.length - 1].at).split('-').map(Number);
    while (y < ly || (y === ly && m <= lm)) { months.push([y, m]); m++; if (m > 12) { m = 1; y++ } }
  }
  const IMG = TMDB_IMG + 'w92';
  const cell = g => {
    const o = shown(g)[0], more = shown(g).length - 1;
    const svc = o ? `<span class="cs">${L[o.k] ? `<img src="${IMG}${esc(L[o.k])}" alt="">` : ''}<span>${esc(SVC[o.k].n)}${more ? ` +${more}` : ''}</span></span>`
      : `<span class="cs loc"><i aria-hidden="true">L</i><span>${g.local.length ? 'Local TV' : 'TV TBA'}</span></span>`;
    const when = g.final ? `<span class="ct ${g.win === 'W' ? 'w' : g.win === 'L' ? 'l' : ''}">${esc(g.win)} ${esc(g.my)}–${esc(g.their)}</span>`
      : g.live ? '<span class="ct lv">Live</span>' : g.tba ? '<span class="ct">TBA</span>' : `<span class="ct">${timeEl(g.at, 't')}</span>`;
    const inner = `<span class="co">${g.opp.logo ? `<img src="${esc(g.opp.logo)}" alt="" loading="lazy">` : ''}<span class="va">${g.home ? 'vs' : '@'}</span><b>${esc(g.opp.n)}</b></span>${when}${svc}`;
    const f = g.final ? ' data-f="1"' : '';
    return live.has(g.slug) ? `<a class="cg"${f} data-g="${esc(g.id)}" href="/game/${esc(g.slug)}">${inner}</a>` : `<button class="cg"${f} type="button" data-g="${esc(g.id)}">${inner}</button>`;
  };
  const WD = [['Sun', 'S'], ['Mon', 'M'], ['Tue', 'T'], ['Wed', 'W'], ['Thu', 'T'], ['Fri', 'F'], ['Sat', 'S']];
  const calendar = ([y, m]) => {
    const first = new Date(Date.UTC(y, m - 1, 1)).getUTCDay(), days = new Date(Date.UTC(y, m, 0)).getUTCDate();
    const name = new Date(Date.UTC(y, m - 1, 15)).toLocaleDateString('en-US', { month: 'long', year: 'numeric', timeZone: 'UTC' });
    const cells = [], inMonth = [];
    for (let i = 0; i < first; i++) cells.push('<div class="cx"></div>');
    for (let d = 1; d <= days; d++) {
      const k = `${y}-${String(m).padStart(2, '0')}-${String(d).padStart(2, '0')}`, gs = byDay.get(k) || [];
      inMonth.push(...gs);
      cells.push(`<div class="cd${k === todayK ? ' td' : ''}${gs.length ? ' has' : ''}"><span class="dn">${d}</span>${gs.map(cell).join('')}</div>`);
    }
    while (cells.length % 7) cells.push('<div class="cx"></div>');
    return `<section class="tsec"><h2>${esc(name)}</h2><div class="cal" role="grid" aria-label="${esc(name)}">${WD.map(([a, b]) => `<div class="wd"><span class="wl">${a}</span><span class="ws">${b}</span></div>`).join('')}${cells.join('')}</div>${inMonth.length ? `<ul class="tl cal-list">${inMonth.map(row).join('')}</ul>` : ''}</section>`;
  };

  // Lead with the next game, worded like the everyday search ("lakers game tonight channel"); the full
  // schedule stays in the title for "lakers streaming schedule". Off-season: the schedule title alone.
  const etDate = iso => new Date(iso).toLocaleDateString('en-CA', { timeZone: 'America/New_York' });
  const nextWhen = next && next.at ? (() => {
    const d = etDate(next.at), today = etDate(new Date().toISOString()), tmrw = etDate(new Date(Date.now() + 864e5).toISOString());
    const short = new Date(next.at).toLocaleDateString('en-US', { timeZone: 'America/New_York', month: 'short', day: 'numeric' });
    const hour = Number(new Date(next.at).toLocaleString('en-US', { timeZone: 'America/New_York', hour: 'numeric', hour12: false }));
    if (d === today) return `${hour >= 17 ? 'tonight' : 'today'} (${short})`;
    if (d === tmrw) return `tomorrow (${short})`;
    return `${new Date(next.at).toLocaleDateString('en-US', { timeZone: 'America/New_York', weekday: 'short' })}, ${short}`;
  })() : '';
  // Name the next game's channel in the title too (TV network first, then the services), like the game pages do.
  const nextCh = next && next.on.length ? (c => c.length > 2 ? `${c[0]}, ${c[1]} & more` : c.join(' & '))([...new Set([...next.tv, ...shown(next).map(o => SVC[o.k].n)])]) : '';
  const title = nextWhen
    ? `${t.n} game ${nextWhen}${nextCh ? ` on ${nextCh}` : ''}: TV channel & streaming · ${yr} schedule | Whatshouldwewatch.tv`
    : `${t.n} streaming schedule ${yr}: TV channel for every ${t.full} game | Whatshouldwewatch.tv`;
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
        '@type': 'SportsEvent', name: g.home ? `${g.opp.full || g.opp.n} at ${t.full}` : `${t.full} at ${g.opp.full || g.opp.n}`, startDate: g.at, endDate: endOf(g.at, L0.sp), sport,
        // This page is about watching, so each game is placed where it streams (its game page, or this schedule).
        eventStatus: 'https://schema.org/EventScheduled', eventAttendanceMode: 'https://schema.org/OnlineEventAttendanceMode',
        location: { '@type': 'VirtualLocation', url: live.has(g.slug) ? `${BASE}/game/${g.slug}` : canon },
        description: `${g.home ? `${g.opp.full || g.opp.n} at ${t.full}` : `${t.full} at ${g.opp.full || g.opp.n}`}: on ${whereTxt(g)}.`,
        ...([t.logo, g.opp.logo].some(Boolean) && { image: [t.logo, g.opp.logo].filter(Boolean) }),
        competitor: [{ '@type': 'SportsTeam', name: t.full }, { '@type': 'SportsTeam', name: g.opp.full || g.opp.n }],
        performer: [{ '@type': 'SportsTeam', name: t.full }, { '@type': 'SportsTeam', name: g.opp.full || g.opp.n }],
        organizer: { '@type': 'SportsOrganization', name: L0.lg },
      })),
      ...(faq.length ? [{ '@type': 'FAQPage', mainEntity: faq.map(([q, a]) => ({ '@type': 'Question', name: q, acceptedAnswer: { '@type': 'Answer', text: a } })) }] : []),
    ],
  };

  // Phones: when every pill for the next game names the same channel (NBA TV, ESPN…), say it once next to the date
  // and drop it from the pills, so the services fit on one line.
  const oneVia = next ? viaOf(next) : '';
  const body = `${CSS}<div class="crumbs"><a href="/">Home</a> / <a href="/sports">Sports</a> / <a href="/sports/${L0.sp}">${esc(sport)}</a></div>
<section class="intro">${t.logo ? `<img class="tlogo" src="${esc(t.logo)}" alt="${esc(t.full)} logo">` : ''}<h1>${esc(t.full)} streaming &amp; TV schedule ${esc(yr)}</h1>
<p>${done.length ? `${w}–${l} · ` : ''}${left.length ? `${left.length} games left, ${nat.length} on national TV. Every game with its channel and where to stream it.` : 'The season is over. Every result is below.'}</p>
${next ? `<div class="tnext${live.has(next.slug) ? ' has-go' : ''}${oneVia ? ' one-via' : ''}"${brand ? ` style="--tc:${esc(brand)}"` : ''}><div class="tn-l${next.live ? '' : ' tn-nx'}">${next.live ? 'Live now' : 'Next game'}</div>
<div class="tn-m">${t.logo ? `<img src="${esc(t.logo)}" alt="">` : ''}<span class="va">${next.home ? 'vs' : '@'}</span>${next.opp.logo ? `<img src="${esc(next.opp.logo)}" alt="">` : ''}<b>${next.opp.full && next.opp.n && next.opp.full !== next.opp.n ? `<span class="tn-full">${esc(next.opp.full)}</span><span class="tn-short">${esc(next.opp.n)}</span>` : esc(next.opp.full || next.opp.n)}</b></div>
<div class="tn-d">${next.tba ? esc(et(next.at, { weekday: 'long', month: 'short', day: 'numeric' })) + ' · Time TBA' : timeEl(next.at, 'dt')}${oneVia ? `<span class="tn-ch"> · ${esc(oneVia)}</span>` : ''}</div>
<div class="tn-w">${where(next)}${live.has(next.slug) ? `<a class="tn-go" href="/game/${esc(next.slug)}" aria-label="Game details"><span class="tn-gt">Game details</span><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.5" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M9 6l6 6-6 6"/></svg></a>` : ''}</div></div>` : ''}
${allTxt ? `<details class="tloc" id="local"><summary><b>How to stream every ${esc(t.n)} game</b><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.5" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M6 9l6 6 6-6"/></svg></summary><div class="tb"><p>${esc(allTxt)}</p>${localTxt ? `<p>${esc(localTxt)}</p>` : ''}<p class="tb-u">Schedule updated ${esc(upd)}.</p></div></details>
<script>(()=>{const d=document.getElementById('local');if(!d)return;const b=d.querySelector('.tb'),RM=matchMedia('(prefers-reduced-motion: reduce)');let an=null;
/* Gentle open/close: the body eases its height and fades, the arrow turns with it. */
function set(open){if(an){an.cancel();an=null}
 if(RM.matches||!b.animate){d.open=open;return}
 if(open){d.open=true;d.classList.remove('shut');const h=b.scrollHeight;an=b.animate([{height:'0px',opacity:0},{height:h+'px',opacity:1}],{duration:420,easing:'cubic-bezier(.22,1,.36,1)'});an.onfinish=()=>{an=null}}
 else{const h=b.offsetHeight;d.classList.add('shut');an=b.animate([{height:h+'px',opacity:1},{height:'0px',opacity:0}],{duration:320,easing:'cubic-bezier(.4,0,.2,1)'});an.onfinish=()=>{an=null;d.open=false;d.classList.remove('shut')}}}
d.querySelector('summary').addEventListener('click',e=>{e.preventDefault();set(!d.open||d.classList.contains('shut'))});
document.addEventListener('click',e=>{if(e.target.closest('a.loc')&&!d.open)set(true)})})()</script>` : ''}</section>
${months.map(calendar).join('')}

${done.length ? `<details class="qa tmore"${left.length ? '' : ' open'}><summary><h2 style="font-size:24px">Results so far (${w}–${l})</h2><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.5" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M6 9l6 6 6-6"/></svg></summary><ul class="tl">${head(true)}${done.slice().reverse().map(row).join('')}</ul></details>` : ''}
${faq.length ? `<section class="more"><details class="qa"><summary><h2 style="font-size:24px">${esc(t.n)}: quick answers</h2><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.5" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M6 9l6 6 6-6"/></svg></summary><dl>${faq.map(([q, a]) => `<dt>${esc(q)}</dt><dd>${esc(a)}</dd>`).join('')}</dl></details></section>` : ''}
<p class="note" style="margin-top:24px;color:var(--dim);font-size:14px">Schedules and channels come from ESPN and can change, especially late-season national TV picks. Times are shown in your time zone.</p>`;

  res.setHeader('Cache-Control', `public, s-maxage=${games.some(g => g.live) ? 120 : 1800}, stale-while-revalidate=3600`);
  res.status(200).send(page({ title, desc, canon, ld, body }));
}
