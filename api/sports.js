// /api/sports -> live and upcoming games (today + the next two days, US Eastern) and which tracked
// streaming services carry them, from ESPN's public scoreboards.
// A game counts for a service when ESPN lists the service itself, or a network whose games the
// service streams: NBC -> Peacock, CBS -> Paramount+, TNT/TBS/truTV -> HBO Max, ESPN/ABC -> Disney+.

const LEAGUES = [
  ['football/nfl', 'NFL'],
  ['football/college-football', 'College Football'],
  ['basketball/nba', 'NBA'],
  ['basketball/wnba', 'WNBA'],
  ['hockey/nhl', 'NHL'],
  ['baseball/mlb', 'MLB'],
  ['soccer/usa.1', 'MLS'],
  ['soccer/eng.1', 'Premier League'],
  ['soccer/uefa.champions', 'Champions League'],
];

// [service, pattern on ESPN's national network/stream name]. Order is the order shown on a card.
const NETS = [
  ['prime', /^(prime video|amazon prime video|amazon)$/i],
  ['netflix', /^netflix$/i],
  ['peacock', /^(peacock|nbc)$/i],
  ['para', /^(paramount\+|paramount plus|cbs)$/i],
  ['max', /^(hbo max|max|tnt|tbs|trutv|tru tv)$/i],
  ['apple', /^(apple tv\+?|apple tv|mls season pass)$/i],
  ['disney', /^(disney\+|espn|espn\+|espn2|espnu|abc)$/i],
  ['hulu', /^hulu$/i],
];
// When a service carries a game through a network, show that network on the card ("Peacock · NBC").
const VIA = { nbc: 'NBC', cbs: 'CBS', tnt: 'TNT', tbs: 'TBS', trutv: 'truTV', 'tru tv': 'truTV', espn: 'ESPN', espn2: 'ESPN2', espnu: 'ESPNU', abc: 'ABC', 'mls season pass': 'MLS Season Pass' };

const easternDay = (d) => new Intl.DateTimeFormat('en-CA', { timeZone: 'America/New_York', year: 'numeric', month: '2-digit', day: '2-digit' }).format(d).replace(/-/g, '');

function networksOf(comp) {
  const names = new Set();
  for (const b of comp.broadcasts || []) if (!b.market || /national/i.test(b.market)) for (const n of b.names || []) names.add(n.trim());
  for (const g of comp.geoBroadcasts || []) if (!g.market || /national/i.test(g.market.type || '')) if (g.media && g.media.shortName) names.add(g.media.shortName.trim());
  return [...names];
}

function servicesOf(nets) {
  const out = [];
  for (const [k, re] of NETS) {
    const hits = nets.filter(n => re.test(n));
    if (!hits.length) continue;
    // Prefer the service's own name over a network when ESPN lists both.
    const direct = hits.find(n => !VIA[n.toLowerCase()]);
    out.push({ k, via: direct ? '' : VIA[hits[0].toLowerCase()] });
  }
  return out;
}

const team = c => ({
  n: (c.team && (c.team.shortDisplayName || c.team.displayName)) || '',
  full: (c.team && c.team.displayName) || '',
  a: (c.team && c.team.abbreviation) || '',
  logo: (c.team && (c.team.logo || (c.team.logos && c.team.logos[0] && c.team.logos[0].href))) || '',
  score: c.score != null && c.score !== '' ? String(c.score) : '',
});

async function board(path, league, day) {
  try {
    const r = await fetch(`https://site.api.espn.com/apis/site/v2/sports/${path}/scoreboard?dates=${day}`, { headers: { accept: 'application/json' } });
    if (!r.ok) return [];
    const j = await r.json();
    const out = [];
    for (const e of j.events || []) {
      const comp = (e.competitions || [])[0];
      const state = e.status && e.status.type && e.status.type.state;
      if (!comp || state === 'post') continue;
      const on = servicesOf(networksOf(comp));
      if (!on.length) continue;
      const cs = comp.competitors || [];
      const home = cs.find(c => c.homeAway === 'home') || cs[0], away = cs.find(c => c.homeAway === 'away') || cs[1];
      if (!home || !away) continue;
      out.push({
        id: `${path}/${e.id}`, lg: league, at: e.date, live: state === 'in',
        st: (e.status.type.shortDetail || '').trim(),
        name: e.shortName || `${team(away).a} @ ${team(home).a}`,
        away: team(away), home: team(home), on,
      });
    }
    return out;
  } catch (e) { return [] }
}

export default async function handler(req, res) {
  const now = Date.now();
  const days = [0, 1, 2].map(i => easternDay(new Date(now + i * 864e5)));
  const lists = await Promise.all(LEAGUES.flatMap(([p, l]) => days.map(d => board(p, l, d))));
  const seen = new Set(), games = [];
  for (const g of lists.flat()) if (!seen.has(g.id)) { seen.add(g.id); games.push(g) }
  games.sort((a, b) => (b.live - a.live) || (new Date(a.at) - new Date(b.at)));
  res.setHeader('Content-Type', 'application/json; charset=utf-8');
  res.setHeader('Cache-Control', 'public, s-maxage=60, stale-while-revalidate=300');
  res.status(200).json({ updated: new Date(now).toISOString(), games });
}
