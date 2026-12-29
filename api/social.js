// /api/social: Instagram carousel slides drawn from the live schedule, so a week's posts make themselves.
//   /api/social?set=nba           -> a preview page: every slide, plus a ready-to-paste caption
//   sets: new (new on streaming this week), nba, nfl, bowls (bowl games and the CFP)
//   /api/social?set=nba&slide=N   -> slide N as a 1080x1350 image (4:5, the tallest ratio Instagram's API accepts)
// Layout follows the Figma mockups (Email-Marketing-v2 > Sketches > "WSWW · Instagram carousels"): a cover listing
// the week's games, one slide per game on the site's diagonal team-colour split, then a closing slide.
// Instagram carousels hold at most 10 slides, so a set is the cover, up to 8 games and the closing slide.
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { ImageResponse } from '@vercel/og';
import { getGames, logos, SVC } from './_sports.js';
import { TMDB_IMG, BASE } from './_util.js';
import { esc } from './_layout.js';

const W = 1080, H = 1350;
const SETS = {
  new: { stream: true, name: 'New', glow: ['#e50914', '#5b2be0'], emoji: '🍿', tags: '#NewOnNetflix #NewOnStreaming #WhatToWatch #Streaming #TVShows #Movies' },
  nba: { lg: 'NBA', name: 'NBA', sport: 'basketball', glow: ['#c9082a', '#17408b'], emoji: '🏀', tags: '#NBA #Basketball #WhatToWatch #Streaming' },
  nfl: { lg: 'NFL', name: 'NFL', sport: 'football', glow: ['#013369', '#d50a0a'], emoji: '🏈', tags: '#NFL #Football #WhatToWatch #Streaming' },
  // Bowl season and the College Football Playoff: only named games (bowls, CFP rounds), the playoff first.
  bowls: { lg: 'College Football', name: 'Bowl games', sport: 'college-football', glow: ['#b8860b', '#1f4e9a'], emoji: '🏈', named: true, tags: '#CollegeFootball #BowlSeason #CFP #CFBPlayoff #WhatToWatch' },
};
// Networks most people get, first: a broadcast game outranks a cable one, which outranks NBA TV.
const NET_RANK = { ABC: 0, NBC: 0, CBS: 0, FOX: 0, ESPN: 1, TNT: 1, 'Prime Video': 1, Peacock: 1, ESPN2: 2, 'NBA TV': 3 };
// Team colours that would hide the team's own logo (a blue logo on a blue half), swapped for one that shows it.
const COLOR_FIX = { '76ers': '#ed174c', Spurs: '#6c7378', Nets: '#3a3a3a' };

const font = w => readFileSync(join(process.cwd(), 'fonts', `hanken-grotesk-latin-${w}-normal.woff`));
let FONTS;
export const fonts = () => FONTS || (FONTS = [400, 500, 600].map(w => ({ name: 'Hanken Grotesk', data: font(w), weight: w, style: 'normal' })));

// The cat mark, flat: black head with a white outline and a white face (matches the site's logo at rest).
export const CAT = 'data:image/svg+xml;base64,' + Buffer.from(`<svg xmlns="http://www.w3.org/2000/svg" viewBox="10 12 476 476"><path d="M443.026 23.9387C458.317 17.5483 475.037 29.3193 474.177 45.8703L464.697 228.347C464.75 230.02 464.781 231.7 464.781 233.387V321.379C464.78 407.386 395.058 477.108 309.051 477.109H187.303C101.296 477.109 31.5726 407.386 31.5725 321.379V233.387C31.5725 231.697 31.6021 230.013 31.6555 228.335L22.177 45.8703C21.3172 29.3193 38.0376 17.5481 53.3293 23.9387L182.082 77.7453C183.815 77.6882 185.555 77.6574 187.302 77.6574H309.051C310.798 77.6574 312.538 77.6892 314.272 77.7463L443.026 23.9387Z" fill="#000" stroke="#fff" stroke-width="22" stroke-linejoin="round"/><path d="M65.5098 295.283C65.5098 234.133 115.081 184.562 176.231 184.562H320.168C381.318 184.562 430.89 234.133 430.89 295.283V322.963C430.89 384.113 381.318 433.684 320.168 433.684H176.231C115.081 433.684 65.5098 384.113 65.5098 322.963V295.283Z" fill="#fff"/></svg>`).toString('base64');

// Tiny element builder for satori (no JSX here). Every box is a flex box, which satori requires.
export const h = (style, ...kids) => ({ type: 'div', props: { style: { display: 'flex', ...style }, children: kids.flat().filter(k => k != null && k !== false && k !== '') } });
export const t = (style, text) => ({ type: 'div', props: { style: { display: 'flex', ...style }, children: text } });
export const img = (src, style) => src ? { type: 'img', props: { src, style } } : h({ ...style });

// Images are fetched here and inlined, so one slow or missing logo leaves a gap instead of failing the slide.
export async function dataUri(url) {
  if (!url) return '';
  try {
    const r = await fetch(url, { signal: AbortSignal.timeout(5000) });
    if (!r.ok) return '';
    return `data:${r.headers.get('content-type') || 'image/png'};base64,${Buffer.from(await r.arrayBuffer()).toString('base64')}`;
  } catch (e) { return '' }
}

const ET = o => new Intl.DateTimeFormat('en-US', { timeZone: 'America/New_York', ...o });
const dayName = iso => ET({ weekday: 'short' }).format(new Date(iso));
const clock = iso => ET({ hour: 'numeric', minute: '2-digit' }).format(new Date(iso)).replace(':00', '');
const longDate = iso => ET({ weekday: 'short', month: 'short', day: 'numeric' }).format(new Date(iso));
const md = iso => ET({ month: 'short', day: 'numeric' }).format(new Date(iso));
const holiday = iso => ({ '12-24': 'Christmas Eve', '12-25': 'Christmas Day', '12-31': "New Year's Eve", '01-01': "New Year's Day" })[new Intl.DateTimeFormat('en-CA', { timeZone: 'America/New_York', month: '2-digit', day: '2-digit' }).format(new Date(iso))];
const dayLabel = iso => holiday(iso) || ET({ weekday: 'long' }).format(new Date(iso));

// The set's games: the week's best-placed (broadcast first), up to 8, then shown in order of tip-off.
async function load(key) {
  const set = SETS[key];
  if (set.stream) return loadStream(set);
  const [games, L] = await Promise.all([getGames(), logos()]);
  const rank = g => (set.named ? (/CFP/.test(g.ev || '') ? 0 : 1) * 10 : 0) + Math.min(...(g.tv || []).map(n => NET_RANK[n] ?? 4), 4);
  // The next 7 days only (college football's schedule looks further ahead).
  const until = Date.now() + 7 * 864e5;
  const pick = games.filter(g => g.lg === set.lg && !g.live && new Date(g.at) < until && (!set.named || g.ev)).sort((a, b) => rank(a) - rank(b) || new Date(a.at) - new Date(b.at)).slice(0, 8)
    .sort((a, b) => new Date(a.at) - new Date(b.at));
  return { set, games: pick, L };
}

// New on streaming: this week's arrivals (the same data as /this-week), the ones people recognise first.
// Ranked like the /this-week descriptions: headline picks, English-language, new over library, then popularity.
const fame = x => (x.feat ? 4 : 0) + (x.lang === 'en' ? 1.5 : x.lang ? 0 : 0.75) + (x.kind === 'added' ? 0 : 1)
  + Math.log10(1 + (x.pop || 0)) + 0.5 * Math.log10(1 + (x.votes || 0));
async function loadStream(set) {
  let d = null;
  try { const r = await fetch(`${BASE}/api/week-page?data=1`, { signal: AbortSignal.timeout(8000) }); if (r.ok) d = await r.json() } catch (e) { /* empty */ }
  const items = ((d && d.items) || []).filter(x => x.backdrop && x.on.length);
  // At most two per service, so one big library drop (Peacock's Jan 1 batch) doesn't fill the carousel.
  const per = {}, pick = [];
  for (const x of [...items].sort((a, b) => fame(b) - fame(a) || b.pop - a.pop)) {
    const k = x.on[0]; if ((per[k] || 0) >= 2) continue;
    per[k] = (per[k] || 0) + 1; pick.push(x); if (pick.length === 8) break;
  }
  pick.sort((a, b) => a.day.localeCompare(b.day) || fame(b) - fame(a));
  return { set, games: pick, L: (d && d.logos) || {}, week: d && d.week, end: d && d.end };
}
// "New movie" only for recent releases; an older film arriving on a service is just a "Movie".
const recent = x => x.y && +x.y >= new Date().getUTCFullYear() - 1;
const kindLabel = x => x.kind === 'series' ? 'New series' : x.kind === 'season' ? `Season ${x.sn}` : x.ty === 'movie' ? (x.kind !== 'added' && recent(x) ? 'New movie' : 'Movie') : 'Series';
const dayOf = d => new Date(d + 'T12:00:00Z');
const wd = d => new Intl.DateTimeFormat('en-US', { timeZone: 'UTC', weekday: 'long' }).format(dayOf(d));
const wds = d => new Intl.DateTimeFormat('en-US', { timeZone: 'UTC', weekday: 'short' }).format(dayOf(d));
const mdU = d => new Intl.DateTimeFormat('en-US', { timeZone: 'UTC', month: 'short', day: 'numeric' }).format(dayOf(d));
const rangeU = (a, b) => { const x = mdU(a), y = mdU(b); return x.split(' ')[0] === y.split(' ')[0] ? `${x}–${y.split(' ')[1]}` : `${x} – ${y}` };

function streamCover(set, xs, imgs, cat, wk) {
  const [a, b] = set.glow;
  return h({ width: W, height: H, background: '#141414', position: 'relative', fontFamily: 'Hanken Grotesk' },
    h({ position: 'absolute', top: 0, left: 0, width: W, height: H, backgroundImage: `radial-gradient(circle at 15% 10%, ${a}99 0%, ${a}00 55%), radial-gradient(circle at 90% 95%, ${b}99 0%, ${b}00 55%)` }),
    topBar(cat, true),
    h({ position: 'absolute', top: 180, left: 72, width: 936, flexDirection: 'column', gap: 20 },
      t({ fontSize: 34, fontWeight: 600, color: 'rgba(245,245,245,0.75)' }, wk),
      t({ fontSize: 104, fontWeight: 500, lineHeight: 1, letterSpacing: -2.1, color: '#f5f5f5' }, 'New on streaming this week')),
    // Just the posters, two rows of four.
    h({ position: 'absolute', bottom: 88, left: 72, width: 936, flexWrap: 'wrap', gap: 24 },
      xs.map(x => img(imgs.poster[x.id], { width: 216, height: 324, borderRadius: 16, objectFit: 'cover', background: '#262626' }))));
}

function titleSlide(set, x, n, total, imgs, cat) {
  const long = x.t.length > 22, vlong = x.t.length > 40;
  return h({ width: W, height: H, position: 'relative', fontFamily: 'Hanken Grotesk', background: '#141414' },
    img(imgs.backdrop[x.id], { position: 'absolute', top: 0, left: 0, width: W, height: 860, objectFit: 'cover' }),
    h({ position: 'absolute', top: 0, left: 0, width: W, height: H, backgroundImage: 'linear-gradient(180deg, rgba(0,0,0,0.45) 0%, rgba(0,0,0,0) 16%, rgba(20,20,20,0) 38%, rgba(20,20,20,0.9) 60%, #141414 70%)' }),
    topBar(cat, false),
    h({ position: 'absolute', bottom: 88, left: 72, width: 936, flexDirection: 'column', gap: 24 },
      t({ fontSize: 32, fontWeight: 600, color: 'rgba(245,245,245,0.8)' }, `${kindLabel(x)} · ${wd(x.day)}, ${mdU(x.day)}`),
      t({ fontSize: vlong ? 72 : long ? 92 : 112, fontWeight: 500, lineHeight: 1, letterSpacing: -2.2, color: '#f5f5f5' }, x.t),
      h({ gap: 12, flexWrap: 'wrap' }, x.on.filter(k => SVC[k]).map(k => pill(k, imgs.svc[k])))));
}

const channel = g => (g.tv && g.tv.length ? g.tv : [...new Set(g.on.map(o => o.via).filter(Boolean))]).join(' & ') || SVC[g.on[0].k].n;
const color = T => COLOR_FIX[T.n] || T.c || '#2a2a2a';
const weekLabel = games => { const a = md(games[0].at), b = md(games[games.length - 1].at); return a === b ? a : a.split(' ')[0] === b.split(' ')[0] ? `${a}–${b.split(' ')[1]}` : `${a} – ${b}`; };

// The cover carries the full name; the slides in between show the cat alone (the closing slide has its own).
function topBar(cat, full) {
  return h({ position: 'absolute', top: 64, left: 72, right: 72, alignItems: 'center' },
    h({ alignItems: 'center', gap: 18 }, img(cat, { width: 64, height: 64 }), full && t({ fontSize: 30, fontWeight: 600, color: '#f5f5f5' }, 'whatshouldwewatch.tv')));
}
function pill(k, logo) {
  return h({ alignItems: 'center', gap: 14, padding: '8px 26px 8px 8px', borderRadius: 999, background: 'rgba(255,255,255,0.14)', border: '1.5px solid rgba(255,255,255,0.18)' },
    img(logo, { width: 40, height: 40, borderRadius: 20 }), t({ fontSize: 30, fontWeight: 600, color: '#f5f5f5' }, SVC[k].n));
}

function cover(set, games, imgs, cat) {
  const [a, b] = set.glow;
  // Up to 5 games get roomy rows; 6 to 8 get compact ones so the list stays clear of the headline.
  return h({ width: W, height: H, background: '#141414', position: 'relative', fontFamily: 'Hanken Grotesk' },
    h({ position: 'absolute', top: 0, left: 0, width: W, height: H, backgroundImage: `radial-gradient(circle at 15% 10%, ${a}bb 0%, ${a}00 55%), radial-gradient(circle at 90% 95%, ${b}aa 0%, ${b}00 55%)` }),
    topBar(cat, true),
    h({ position: 'absolute', top: 180, left: 72, width: 936, flexDirection: 'column', gap: 20 },
      t({ fontSize: 34, fontWeight: 600, color: 'rgba(245,245,245,0.75)' }, weekLabel(games)),
      t({ fontSize: games.length > 5 ? 104 : 116, fontWeight: 500, lineHeight: 1, letterSpacing: -2.1, color: '#f5f5f5' }, `${set.name} on streaming this week`)),
    // Just the matchups: each game's two logos as an overlapping pair, in two rows of four.
    h({ position: 'absolute', bottom: 96, left: 72, width: 936, flexWrap: 'wrap', gap: 28, justifyContent: 'flex-start' },
      games.map(g => h({ width: 212, alignItems: 'center' },
        [imgs.logo[g.away.n], imgs.logo[g.home.n]].map((src, j) => h({ width: 116, height: 116, borderRadius: 58, background: '#262626', border: '4px solid #141414', marginLeft: j ? -20 : 0, alignItems: 'center', justifyContent: 'center' },
          img(src, { width: 76, height: 76 })))))));
}

function gameSlide(set, g, n, total, imgs, cat) {
  const A = color(g.away), B = color(g.home);
  const long = (g.away.n + g.home.n).length > 18;
  return h({ width: W, height: H, position: 'relative', fontFamily: 'Hanken Grotesk', backgroundImage: `linear-gradient(98deg, ${A} 0%, ${A} 50%, ${B} 50%, ${B} 100%)` },
    img(imgs.logo[g.away.n], { position: 'absolute', top: 250, left: 270 - 190 - 20, width: 380, height: 380 }),
    img(imgs.logo[g.home.n], { position: 'absolute', top: 250, left: 810 - 190 + 20, width: 380, height: 380 }),
    h({ position: 'absolute', top: 0, left: 0, width: W, height: H, backgroundImage: 'linear-gradient(180deg, rgba(0,0,0,0.35) 0%, rgba(0,0,0,0) 14%, rgba(20,20,20,0) 46%, rgba(20,20,20,0.92) 68%, #141414 100%)' }),
    topBar(cat, false),
    h({ position: 'absolute', bottom: 88, left: 72, width: 936, flexDirection: 'column', gap: 24 },
      t({ fontSize: 32, fontWeight: 600, color: 'rgba(245,245,245,0.8)' }, `${g.ev || set.name} · ${dayLabel(g.at)}`),
      t({ fontSize: long ? 96 : 112, fontWeight: 500, lineHeight: 1, letterSpacing: -2.2, color: '#f5f5f5' }, `${g.away.n} vs ${g.home.n}`),
      t({ fontSize: 36, color: 'rgba(245,245,245,0.8)' }, `${longDate(g.at)} · ${clock(g.at)} ET · On ${channel(g)}`),
      h({ gap: 12, flexWrap: 'wrap' }, g.on.map(o => pill(o.k, imgs.svc[o.k])))));
}

// Closing slide, per WSWW_Socials "10 · Outro": the cat, the tagline and the site name, centred.
function outro(cat) {
  return h({ width: W, height: H, fontFamily: 'Hanken Grotesk', backgroundImage: 'radial-gradient(circle at 50% 50%, #333 0%, #141414 75%)', flexDirection: 'column', alignItems: 'center', justifyContent: 'center', gap: 44 },
    img(cat, { width: 220, height: 220 }),
    t({ fontSize: 80, fontWeight: 500, lineHeight: 1.05, letterSpacing: -1.6, color: '#f5f5f5', textAlign: 'center', width: 820, justifyContent: 'center' }, 'Get the most out of your streaming'),
    t({ fontSize: 36, fontWeight: 600, lineHeight: 1.2, color: '#f5f5f5' }, 'whatshouldwewatch.tv'));
}

function caption(set, games) {
  if (set.stream) {
    const lines = games.map(x => `${wds(x.day)} · ${x.t} (${kindLabel(x)}) · ${x.on.map(k => SVC[k] ? SVC[k].n : k).join(', ')}`);
    return `New on streaming this week ${set.emoji}\n\n${lines.join('\n')}\n\nEverything new, day by day: whatshouldwewatch.tv/this-week\n\n${set.tags}`;
  }
  const lines = games.map(g => `${dayName(g.at)} ${clock(g.at)} ET · ${g.ev ? g.ev + ': ' : ''}${g.away.n} vs ${g.home.n} · ${channel(g)} (${g.on.map(o => SVC[o.k].n).join(', ')})`);
  return `${set.name} on streaming this week ${set.emoji}\n\n${lines.join('\n')}\n\nEvery game, channel and stream: whatshouldwewatch.tv/sports/${set.sport}\n\n${set.tags}`;
}

export default async function handler(req, res) {
  const u = new URL(req.url, 'https://x');
  const key = u.searchParams.get('set') || 'nba';
  if (!SETS[key]) { res.status(404).send('Unknown set'); return }
  const { set, games, L, week, end } = await load(key);
  const total = games.length + 2;
  const title = set.stream ? 'New on streaming this week' : `${set.name} on streaming this week`;

  if (!u.searchParams.has('slide')) {
    // Preview page: what this week's carousel will look like, and its caption.
    const v = (set.stream ? (week || '') : games.length ? games[0].at.slice(0, 10) : '') + '-3';
    res.setHeader('Content-Type', 'text/html; charset=utf-8');
    res.setHeader('Cache-Control', 'public, s-maxage=600, stale-while-revalidate=600');
    res.status(200).send(`<!doctype html><html lang="en"><head><meta charset="utf-8"><meta name="robots" content="noindex"><meta name="viewport" content="width=device-width,initial-scale=1"><title>${esc(title)} · carousel preview</title>
<style>body{margin:0;background:#1c1c1c;color:#f5f5f5;font:16px/1.5 system-ui,sans-serif;padding:32px}.acts{display:flex;gap:10px;align-items:center;flex-wrap:wrap;margin:0 0 20px}.acts button{font:600 15px/1 system-ui,sans-serif;padding:12px 18px;border-radius:999px;border:0;cursor:pointer;background:#f5f5f5;color:#141414}.acts button+button{background:transparent;color:#f5f5f5;border:1px solid rgba(255,255,255,.25)}.acts button:disabled{opacity:.5}#st{opacity:.7;font-size:14px}h1{font-weight:600;font-size:22px;margin:0 0 6px}p{margin:0 0 20px;opacity:.7}.row{display:flex;gap:16px;overflow-x:auto;padding-bottom:16px}.row a{flex:none}.row img{height:420px;border-radius:10px;display:block}pre{white-space:pre-wrap;background:#262626;padding:16px 20px;border-radius:10px;max-width:760px}</style></head><body>
<h1>${esc(title)}</h1><p>${games.length ? `${total} slides, 1080×1350. Click a slide to open it full size.` : (set.stream ? 'No new arrivals found this week.' : 'No games on the schedule this week.')}</p>
${games.length ? `<div class="acts"><button id="dl" type="button">Download all ${total} slides</button><button id="cp" type="button">Copy caption</button><span id="st"></span></div>` : ''}
<div class="row">${games.length ? Array.from({ length: total }, (_, i) => `<a href="/api/social?set=${key}&slide=${i + 1}&v=${v}"><img loading="lazy" src="/api/social?set=${key}&slide=${i + 1}&v=${v}" alt="Slide ${i + 1}"></a>`).join('') : ''}</div>
<h1 style="margin-top:24px">Caption</h1><pre id="cap">${esc(caption(set, games))}</pre>
<script>
// Download all: on a phone that can share files (iPhone, Android), one share sheet with every slide ("Save Images" puts them
// in Photos in order); elsewhere, each slide downloads as a numbered PNG.
const N=${total},KEY=${JSON.stringify(key)},V=${JSON.stringify(v)},st=document.getElementById('st');
const say=m=>{if(st)st.textContent=m};
document.getElementById('dl')?.addEventListener('click',async e=>{const b=e.currentTarget;b.disabled=true;say('Getting slides…');
 try{const files=[];for(let i=1;i<=N;i++){say('Getting slide '+i+' of '+N+'…');const r=await fetch('/api/social?set='+KEY+'&slide='+i+'&v='+V);const bl=await r.blob();files.push(new File([bl],KEY+'-'+String(i).padStart(2,'0')+'.png',{type:'image/png'}))}
  const mobile=matchMedia('(pointer: coarse)').matches;
  if(mobile&&navigator.canShare&&navigator.canShare({files})){say('');await navigator.share({files});say('Done')}
  else{for(const f of files){const a=document.createElement('a');a.href=URL.createObjectURL(f);a.download=f.name;document.body.append(a);a.click();a.remove();await new Promise(r=>setTimeout(r,250))}say('Saved '+files.length+' slides')}
 }catch(err){say(err&&err.name==='AbortError'?'':'Something went wrong. Try again.')}b.disabled=false});
document.getElementById('cp')?.addEventListener('click',async()=>{try{await navigator.clipboard.writeText(document.getElementById('cap').textContent);say('Caption copied')}catch(e){say('Select the caption below and copy it')}});
</script></body></html>`);
    return;
  }

  const n = Math.max(1, Math.min(total, parseInt(u.searchParams.get('slide'), 10) || 1));
  if (!games.length) { res.status(404).send('Nothing this week'); return }
  if (set.stream) {
    const need = n === 1 ? games : n === total ? [] : [games[n - 2]];
    const poster = {}, backdrop = {}, svc = {};
    await Promise.all([
      ...(n === 1 ? need.map(async x => { poster[x.id] = x.poster ? await dataUri(`${TMDB_IMG}w342${x.poster}`) : '' }) : []),
      ...(n > 1 && n < total ? [(async () => { const x = need[0]; backdrop[x.id] = await dataUri(`${TMDB_IMG}w1280${x.backdrop}`) })(),
        ...need[0].on.map(async k => { svc[k] = L[k] ? await dataUri(`${TMDB_IMG}w92${L[k]}`) : '' })] : []),
    ]);
    const imgs = { poster, backdrop, svc };
    const el = n === 1 ? streamCover(set, games, imgs, CAT, week && end ? rangeU(week, end) : 'This week') : n === total ? outro(CAT) : titleSlide(set, games[n - 2], n, total, imgs, CAT);
    const r = new ImageResponse(el, { width: W, height: H, fonts: fonts() });
    res.setHeader('Content-Type', 'image/png');
    res.setHeader('Cache-Control', 'public, s-maxage=3600, stale-while-revalidate=3600');
    res.status(200).send(Buffer.from(await r.arrayBuffer()));
    return;
  }
  // Only the images this slide needs.
  const need = n === 1 ? games : n === total ? [] : [games[n - 2]];
  const logo = {}, svc = {};
  await Promise.all([
    ...need.flatMap(g => [g.away, g.home]).map(async T => { logo[T.n] = await dataUri(T.logo) }),
    ...(n > 1 && n < total ? need[0].on.map(async o => { svc[o.k] = L[o.k] ? await dataUri(`${TMDB_IMG}w92${L[o.k]}`) : '' }) : []),
  ]);
  const imgs = { logo, svc };
  const el = n === 1 ? cover(set, games, imgs, CAT) : n === total ? outro(CAT) : gameSlide(set, games[n - 2], n, total, imgs, CAT);
  const r = new ImageResponse(el, { width: W, height: H, fonts: fonts() });
  const buf = Buffer.from(await r.arrayBuffer());
  res.setHeader('Content-Type', 'image/png');
  res.setHeader('Cache-Control', 'public, s-maxage=3600, stale-while-revalidate=3600');
  res.status(200).send(buf);
}
