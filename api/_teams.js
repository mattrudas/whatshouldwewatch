// Team season schedules (files starting with _ are not routes on Vercel).
// Every team in a league resolves from ESPN's team list, so a new team page is one line in TEAM_PAGES.
// Each game in the season gets: date, opponent, result, and where it's on (streaming services for national
// broadcasts, or the local channel when only a regional network has it).
import { networksOf, servicesOf, team, slugify, easternDay, VIA } from './_sports.js';

// /team/<league>/<team>: the leagues team pages can come from.
export const TEAM_LEAGUES = {
  nba: { path: 'basketball/nba', lg: 'NBA', sp: 'basketball' },
  nfl: { path: 'football/nfl', lg: 'NFL', sp: 'football' },
  nhl: { path: 'hockey/nhl', lg: 'NHL', sp: 'hockey' },
  mlb: { path: 'baseball/mlb', lg: 'MLB', sp: 'baseball' },
};

// How to stream games that are only on local TV.
// In the team's home area: the regional network's own streaming service where we know it (add more as they're
// confirmed), otherwise its app or a TV provider sign-in. Outside the area: the league's out-of-market package.
// Checked Dec 2026 against each network's or league's own announcements.
export const LOCAL_STREAM = [
  [/spectrum ?sports ?net|specsn/i, 'Spectrum SportsNet+'],
  [/fanduel|fdsn|bally/i, 'the FanDuel Sports Network app'],
  [/dazn/i, 'DAZN'],
  // MSG Networks and YES: DAZN is their exclusive streaming home from the 2026-27 NBA and NHL seasons (replacing Gotham Sports).
  [/^(msg|msg ?sn|msg ?sportsnet|msg ?2|msg\+|yes|yes network)$/i, 'DAZN'],
  [/nesn/i, 'NESN 360'],
  [/monumental|mnmt/i, 'Monumental+'],
  [/nbc ?s(ports)?[ -]?(bay ?area|ba|boston|bos|b|california|ca|philadelphia|phi|p)$/i, 'Peacock with the NBC Sports regional add-on'],
];
export const OUT_OF_MARKET = { nba: 'NBA League Pass', mlb: 'MLB.TV', nhl: 'the ESPN app' };
export const localStream = net => (LOCAL_STREAM.find(([re]) => re.test(net)) || [])[1] || '';

// Every team in these leagues has a page (Dec 2026: all NBA, NFL, NHL and MLB teams).
// Team addresses are always the slug of ESPN's display name, so links can be built from a game's team name.
export const teamHref = (lgName, full) => { const k = Object.keys(TEAM_LEAGUES).find(x => TEAM_LEAGUES[x].lg === lgName); return k && full ? `/team/${k}/${slugify(full)}` : '' };

const ESPN = 'https://site.api.espn.com/apis/site/v2/sports';
const get = async u => { try { const r = await fetch(u, { headers: { accept: 'application/json' } }); return r.ok ? await r.json() : null } catch (e) { return null } };

// League team lists change rarely: kept for a day per warm function.
const TEAMS = new Map();
export async function leagueTeams(key) {
  const L = TEAM_LEAGUES[key];
  if (!L) return [];
  const hit = TEAMS.get(key);
  if (hit && Date.now() - hit.t < 864e5) return hit.list;
  const j = await get(`${ESPN}/${L.path}/teams`);
  const raw = (j && j.sports && j.sports[0] && j.sports[0].leagues && j.sports[0].leagues[0] && j.sports[0].leagues[0].teams) || [];
  const list = raw.map(x => x.team).filter(Boolean).map(t => ({
    id: t.id, a: t.abbreviation, slug: slugify(t.displayName), full: t.displayName, n: t.shortDisplayName || t.name || t.displayName,
    logo: (t.logos && t.logos[0] && t.logos[0].href) || '', c: /^[0-9a-f]{6}$/i.test(t.color || '') ? '#' + t.color : '', c2: /^[0-9a-f]{6}$/i.test(t.alternateColor || '') ? '#' + t.alternateColor : '',
  }));
  if (list.length) TEAMS.set(key, { t: Date.now(), list });
  return list;
}

// Local (regional) channels for one side of a game: SportsNet LA, Bally Sports, etc.
function localNets(comp, homeAway) {
  const out = new Set();
  for (const b of comp.broadcasts || []) {
    const m = (b.market && typeof b.market === 'object' ? b.market.type : b.market) || '';
    if (!/national/i.test(m) && (!m || new RegExp(homeAway, 'i').test(m))) {
      if (b.media && b.media.shortName) out.add(b.media.shortName.trim());
      for (const n of b.names || []) out.add(n.trim());
    }
  }
  // ESPN can list a network and its "+" streaming version separately ("Spectrum Sports Net", "Spectrum Sports Net +"): keep one.
  const all = [...out].map(n => n.replace(/\s+/g, ' '));
  return all.filter(n => !(/\s?\+$/.test(n) && all.includes(n.replace(/\s?\+$/, ''))));
}

// The season for one team, regular season plus postseason once it's scheduled. Kept for 30 minutes.
const SEASONS = new Map();
export async function teamSeason(key, t) {
  const L = TEAM_LEAGUES[key], memo = SEASONS.get(key + t.id);
  if (memo && Date.now() - memo.t < 18e5) return memo.v;
  const [reg, post] = await Promise.all([get(`${ESPN}/${L.path}/teams/${t.id}/schedule`), get(`${ESPN}/${L.path}/teams/${t.id}/schedule?seasontype=3`)]);
  const seen = new Set(), games = [];
  for (const j of [reg, post]) for (const e of (j && j.events) || []) {
    if (seen.has(e.id)) continue; seen.add(e.id);
    const comp = (e.competitions || [])[0];
    if (!comp) continue;
    const cs = comp.competitors || [];
    const me = cs.find(c => String(c.team && c.team.id) === String(t.id)), op = cs.find(c => c !== me);
    if (!me || !op) continue;
    const st = (comp.status || e.status || {}).type || {};
    const nets = networksOf(comp), on = servicesOf(nets);
    const home = cs.find(c => c.homeAway === 'home') || cs[0], away = cs.find(c => c.homeAway === 'away') || cs[1];
    const A = team(away), H = team(home), O = team(op), M = team(me);
    games.push({
      tba: comp.timeValid === false || new Date(e.date).toLocaleString('en-US', { timeZone: 'America/New_York', hour: '2-digit', minute: '2-digit', hourCycle: 'h23' }) === '00:00',
      id: e.id, at: e.date, state: st.state || '', final: st.state === 'post', live: st.state === 'in', detail: (st.shortDetail || '').trim(),
      post: e.seasonType && e.seasonType.type === 3, home: me.homeAway === 'home', opp: O, my: M.score, their: O.score,
      win: me.winner === true ? 'W' : op.winner === true ? 'L' : '',
      on, tv: [...new Set(nets.map(n => VIA[n.toLowerCase()]).filter(Boolean))], local: on.length ? [] : localNets(comp, me.homeAway),
      // Same address as the /game page (it exists while the game is in the next week's schedule).
      slug: `${slugify(L.lg)}-${slugify(A.full || A.n)}-vs-${slugify(H.full || H.n)}-${easternDay(new Date(e.date))}`,
    });
  }
  games.sort((a, b) => new Date(a.at) - new Date(b.at));
  const v = { season: (reg && reg.season && (reg.season.displayName || reg.season.year)) || '', games };
  if (games.length) SEASONS.set(key + t.id, { t: Date.now(), v });
  return v;
}
