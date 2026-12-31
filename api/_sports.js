// Shared live-sports helpers (files starting with _ are not routes on Vercel).
// Games come from ESPN's public scoreboards: today + the next six days (US Eastern), live or upcoming,
// kept only when a tracked streaming service carries them. A game counts for a service when ESPN lists
// the service itself, or a network whose games the service streams:
// NBC -> Peacock, CBS -> Paramount+, TNT/TBS/truTV -> HBO Max, ESPN/ABC -> Disney+.
// YouTube TV (sports only) carries all of those plus FOX, FS1, NFL Network and the conference networks;
// it's listed last, after any cheaper service that has the game, and is the only option for FOX-only games.
// Fubo (sports only) carries the broadcast networks, ESPN, FS1/FS2, NFL Network, CBS Sports Network and the
// conference networks, but not TNT, TBS or truTV (gone since 2024), so it's never offered for those games.

import { BASE } from './_util.js';

export const LEAGUES = [
  ['football/nfl', 'NFL', 'football'],
  // Bowl season and the playoff are scheduled weeks out and searched early, so college football looks 3 weeks ahead.
  ['football/college-football', 'College Football', 'college-football', { days: 21 }],
  ['basketball/nba', 'NBA', 'basketball'],
  ['basketball/wnba', 'WNBA', 'basketball'],
  // College basketball: groups=50 asks ESPN for every Division I game (the default is a short featured list), then
  // only games on national TV are kept, so the hundred-plus regional and streaming-only games a week don't bury the NBA.
  ['basketball/mens-college-basketball', "Men's College Basketball", 'basketball', { q: '&groups=50&limit=400', nationalTv: true }],
  ['basketball/womens-college-basketball', "Women's College Basketball", 'basketball', { q: '&groups=50&limit=400', nationalTv: true }],
  ['hockey/nhl', 'NHL', 'hockey'],
  ['baseball/mlb', 'MLB', 'baseball'],
  ['soccer/usa.1', 'MLS', 'soccer'],
  ['soccer/eng.1', 'Premier League', 'soccer'],
  ['soccer/uefa.champions', 'Champions League', 'soccer'],
];
// Typical game length, for structured data's endDate (an estimate; Google asks for one).
const GAME_HOURS = { football: 3.5, 'college-football': 3.5, basketball: 2.5, hockey: 2.5, baseball: 3, soccer: 2 };
export const endOf = (iso, sp) => new Date(Date.parse(iso) + (GAME_HOURS[sp] || 3) * 36e5).toISOString();
// 'football' is the NFL (its /sports/football page keeps its address); college football has its own key (Dec 2026).
export const SPORTS = { football: 'NFL', 'college-football': 'College Football', basketball: 'Basketball', hockey: 'Hockey', baseball: 'Baseball', soccer: 'Soccer' };

export const SVC = {
  netflix: { n: 'Netflix', c: '#E50914', t: '#fff', go: q => 'https://www.netflix.com/search?q=' + q },
  max: { n: 'HBO Max', c: '#6A3BFF', t: '#fff', go: q => 'https://play.hbomax.com/search/result?q=' + q },
  prime: { n: 'Prime Video', c: '#00A8E1', t: '#04131c', go: q => 'https://www.amazon.com/s?i=instant-video&k=' + q },
  disney: { n: 'Disney+', c: '#0F1F63', t: '#fff', go: () => 'https://www.disneyplus.com/' },
  hulu: { n: 'Hulu', c: '#1CE783', t: '#06140c', go: q => 'https://www.hulu.com/search?q=' + q },
  apple: { n: 'Apple TV', c: '#EDEDF0', t: '#000', go: q => 'https://tv.apple.com/search?term=' + q },
  para: { n: 'Paramount+', c: '#0064FF', t: '#fff', go: q => 'https://www.paramountplus.com/search/?q=' + q },
  peacock: { n: 'Peacock', c: '#000', t: '#fff', go: q => 'https://www.peacocktv.com/watch/search?q=' + q },
  ytv: { n: 'YouTube TV', c: '#FF0033', t: '#fff', go: () => 'https://tv.youtube.com/' },
  fubo: { n: 'Fubo', c: '#FA4616', t: '#fff', go: () => 'https://www.fubo.tv/' },
};

// [service, pattern on ESPN's national network/stream name]. Order is the order shown on a card.
const NETS = [
  ['prime', /^(prime video|amazon prime video|amazon)$/i],
  ['netflix', /^netflix$/i],
  // NBCSN: every NBA game NBC Sports presents streams on Peacock, including the Monday games NBCSN simulcasts.
  ['peacock', /^(peacock|nbc|nbcsn)$/i],
  ['para', /^(paramount\+|paramount plus|cbs)$/i],
  ['max', /^(hbo max|max|tnt|tbs|trutv|tru tv)$/i],
  ['apple', /^(apple tv\+?|apple tv|mls season pass)$/i],
  // ESPN networks (and ABC) stream inside Disney+ with an ESPN plan, so they're listed as Disney+ · ESPN.
  // ESPN isn't a service of its own here (removed Dec 2026 to keep the filters to the main streamers).
  ['disney', /^(disney\+|espn|espn\+|espn2|espnu|espnews|espn deportes|abc|sec network|secn|acc network|accn|nfl net(work)?)$/i],
  ['hulu', /^hulu$/i],
  ['ytv', /^(youtube tv|abc|cbs|nbc|fox|espn|espn2|espnu|espnews|tnt|tbs|trutv|tru tv|fs1|fs2|nfl net(work)?|cbs sports net(work)?|cbssn|nba tv|golf( channel)?|big ten network|btn|sec network|secn|acc network|accn|usa( net(work)?)?|nbcsn)$/i],
  ['fubo', /^(fubo( ?tv)?|abc|cbs|nbc|fox|espn|espn2|espnu|espnews|fs1|fs2|nfl net(work)?|cbs sports net(work)?|cbssn|nba tv|big ten network|btn|sec network|secn|acc network|accn|nbcsn)$/i],
];
// When a service carries a game through a network, show that network ("Peacock · NBC").
export const VIA = {
  nbc: 'NBC', cbs: 'CBS', tnt: 'TNT', tbs: 'TBS', trutv: 'truTV', 'tru tv': 'truTV', espn: 'ESPN', espn2: 'ESPN2', espnu: 'ESPNU', espnews: 'ESPNews', abc: 'ABC', 'mls season pass': 'MLS Season Pass',
  fox: 'FOX', fs1: 'FS1', fs2: 'FS2', 'nfl net': 'NFL Network', 'nfl network': 'NFL Network', 'cbs sports net': 'CBS Sports Network', 'cbs sports network': 'CBS Sports Network', cbssn: 'CBS Sports Network',
  'nba tv': 'NBA TV', golf: 'Golf Channel', 'golf channel': 'Golf Channel', 'big ten network': 'Big Ten Network', btn: 'Big Ten Network', 'sec network': 'SEC Network', secn: 'SEC Network',
  'acc network': 'ACC Network', accn: 'ACC Network', usa: 'USA Network', 'usa net': 'USA Network', 'usa network': 'USA Network', nbcsn: 'NBCSN',
};

export const easternDay = d => new Intl.DateTimeFormat('en-CA', { timeZone: 'America/New_York', year: 'numeric', month: '2-digit', day: '2-digit' }).format(d);
export const slugify = s => String(s).normalize('NFKD').replace(/[̀-ͯ]/g, '').toLowerCase().replace(/&/g, ' and ').replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '');

const mkt = m => (m && typeof m === 'object' ? m.type : m) || '';
// National networks for a game. Reads both ESPN shapes: scoreboards ({market:'national', names:[…]}) and
// team schedules ({market:{type:'National'}, media:{shortName}}).
export function networksOf(comp) {
  const names = new Set();
  for (const b of comp.broadcasts || []) if (!mkt(b.market) || /national/i.test(mkt(b.market))) {
    for (const n of b.names || []) names.add(n.trim());
    if (b.media && b.media.shortName) names.add(b.media.shortName.trim());
  }
  for (const g of comp.geoBroadcasts || []) if (!g.market || /national/i.test(g.market.type || '')) if (g.media && g.media.shortName) names.add(g.media.shortName.trim());
  return [...names];
}

export function servicesOf(nets) {
  const out = [];
  for (const [k, re] of NETS) {
    const hits = nets.filter(n => re.test(n));
    if (!hits.length) continue;
    const direct = hits.find(n => !VIA[n.toLowerCase()]); // prefer the service's own name over a network
    out.push({ k, via: direct ? '' : VIA[hits[0].toLowerCase()] });
  }
  return out;
}

export const team = c => ({
  n: (c.team && (c.team.shortDisplayName || c.team.displayName)) || '',
  full: (c.team && c.team.displayName) || '',
  a: (c.team && c.team.abbreviation) || '',
  logo: (c.team && (c.team.logo || (c.team.logos && c.team.logos[0] && c.team.logos[0].href))) || '',
  // Team colours (ESPN gives bare hex), for the home page's sports hero.
  c: (c.team && /^[0-9a-f]{6}$/i.test(c.team.color || '') && '#' + c.team.color) || '',
  c2: (c.team && /^[0-9a-f]{6}$/i.test(c.team.alternateColor || '') && '#' + c.team.alternateColor) || '',
  // AP Top 25 rank (college), 0 if unranked. ESPN uses 99 for unranked.
  rk: (c.curatedRank && c.curatedRank.current > 0 && c.curatedRank.current <= 25) ? c.curatedRank.current : 0,
  score: c.score != null && c.score !== '' ? String(typeof c.score === 'object' ? c.score.displayValue ?? '' : c.score) : '',
});

// Which game pages ask to be indexed (and go in the sitemap): every league except the NHL, and college
// basketball only when a ranked team plays. The rest stay live and linked, noindex, so Google judges the site by
// the games people search for (bowls, the CFP, NFL, NBA, Top 25 college basketball), not a long tail of near-copies.
export const indexable = g => g.lg !== 'NHL' && (!/college basketball/i.test(g.lg) || !!((g.home && g.home.rk) || (g.away && g.away.rk)));

// National TV networks: broadcast plus the big national cable channels (not ESPNU, CBS Sports Network,
// conference networks or streaming-only games). Used to keep college basketball to the games most people look for.
const NATIONAL_TV = /^(abc|cbs|nbc|fox|espn|espn2|fs1|tnt|tbs|trutv|tru tv)$/i;

// The bowl or playoff round a college football game is ("Rose Bowl", "CFP Semifinal at the Orange Bowl"), from
// ESPN's game notes, without the sponsor. People search by that name, so game pages put it in their title. '' if none.
function eventName(comp, sport) {
  if (sport !== 'college-football') return '';
  const h = ((comp.notes || [])[0] || {}).headline || '';
  const n = h.replace(/\s+presented by .*$/i, '').replace(/^college football playoff/i, 'CFP').replace(/\s+/g, ' ').trim();
  return n.length <= 48 ? n : '';
}

async function board(path, league, sport, day, opt = {}) {
  try {
    const r = await fetch(`https://site.api.espn.com/apis/site/v2/sports/${path}/scoreboard?dates=${day.replace(/-/g, '')}${opt.q || ''}`, { headers: { accept: 'application/json' } });
    if (!r.ok) return [];
    const j = await r.json();
    const out = [];
    for (const e of j.events || []) {
      const comp = (e.competitions || [])[0];
      const state = e.status && e.status.type && e.status.type.state;
      if (!comp || state === 'post') continue;
      const nets = networksOf(comp);
      if (opt.nationalTv && !nets.some(n => NATIONAL_TV.test(n))) continue;
      const on = servicesOf(nets);
      if (!on.length) continue;
      const cs = comp.competitors || [];
      const home = cs.find(c => c.homeAway === 'home') || cs[0], away = cs.find(c => c.homeAway === 'away') || cs[1];
      if (!home || !away) continue;
      const A = team(away), H = team(home);
      const v = comp.venue || {};
      out.push({
        id: `${path}/${e.id}`, lg: league, sp: sport, at: e.date, live: state === 'in', ev: eventName(comp, sport),
        st: (e.status.type.shortDetail || '').trim(),
        slug: `${slugify(league.replace(/['’]/g, ''))}-${slugify(A.full || A.n)}-vs-${slugify(H.full || H.n)}-${easternDay(new Date(e.date))}`,
        venue: [v.fullName, v.address && [v.address.city, v.address.state].filter(Boolean).join(', ')].filter(Boolean).join(', '),
        away: A, home: H, on,
        tv: [...new Set(nets.map(n => VIA[n.toLowerCase()]).filter(Boolean))], // TV networks (NBC, ESPN…) for "what channel"
      });
    }
    return out;
  } catch (e) { return [] }
}

// A week ahead, so game pages exist (and can be crawled) days before kickoff.
// Kept in memory for a minute so one warm function doesn't refetch ~60 scoreboards per request.
const DAYS = 7, TTL = 60e3;
let memo = null;
export async function getGames() {
  const now = Date.now();
  if (memo && now - memo.t < TTL) return memo.games;
  const span = n => Array.from({ length: n }, (_, i) => easternDay(new Date(now + i * 864e5)));
  const lists = await Promise.all(LEAGUES.flatMap(([p, l, s, o]) => span((o && o.days) || DAYS).map(d => board(p, l, s, d, o))));
  const seen = new Set(), games = [];
  for (const g of lists.flat()) if (!seen.has(g.id)) { seen.add(g.id); games.push(g) }
  games.sort((a, b) => (b.live - a.live) || (new Date(a.at) - new Date(b.at)));
  if (games.length) memo = { t: now, games };
  return games;
}

// Service logo paths from TMDB (via our own cached /api/tmdb route), or {} if unavailable.
export async function logos() {
  try { const r = await fetch(`${BASE}/api/tmdb?providers=4`); return r.ok ? await r.json() : {} } catch (e) { return {} }
}

// When a sport has nothing this week: the date its next game is scheduled (any league for that sport;
// preseason and spring training skipped, so it's the real season start),
// looked up over the next ~7 months in one ranged scoreboard call per league. ISO string or ''.
// Kept for 12 hours; a failed lookup just means no date is shown.
const NEXT = new Map();
export async function nextStart(sport) {
  const hit = NEXT.get(sport);
  if (hit && Date.now() - hit.t < 432e5) return hit.at;
  const from = easternDay(new Date(Date.now() + DAYS * 864e5)).replace(/-/g, '');
  const to = easternDay(new Date(Date.now() + 210 * 864e5)).replace(/-/g, '');
  const firsts = await Promise.all(LEAGUES.filter(l => l[2] === sport).map(async ([path]) => {
    try {
      const r = await fetch(`https://site.api.espn.com/apis/site/v2/sports/${path}/scoreboard?dates=${from}-${to}&limit=1000`, { headers: { accept: 'application/json' }, signal: AbortSignal.timeout(4000) });
      if (!r.ok) return '';
      const j = await r.json();
      const ts = (j.events || []).filter(e => !(e.season && e.season.type === 1)).map(e => e.date).filter(d => d && new Date(d) > Date.now()).sort((a, b) => new Date(a) - new Date(b));
      return ts[0] || '';
    } catch (e) { return '' }
  }));
  const at = firsts.filter(Boolean).sort((a, b) => new Date(a) - new Date(b))[0] || '';
  NEXT.set(sport, { t: Date.now(), at });
  return at;
}
