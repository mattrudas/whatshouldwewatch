// /api/sports -> live and upcoming games on the tracked streaming services (see _sports.js).
import { getGames } from './_sports.js';
import { TEAM_LEAGUES, leagueTeams } from './_teams.js';

export default async function handler(req, res) {
  // ?teams=1 -> every team with a schedule page, for search ("chiefs" -> Kansas City Chiefs).
  // Lives here rather than its own route: the Hobby plan allows 12 functions.
  if (/[?&]teams=1\b/.test(req.url || '')) {
    const out = [];
    for (const k of Object.keys(TEAM_LEAGUES)) for (const t of await leagueTeams(k)) out.push({ k, lg: TEAM_LEAGUES[k].lg, slug: t.slug, full: t.full, n: t.n, logo: t.logo });
    res.setHeader('Cache-Control', out.length ? 'public, s-maxage=86400, stale-while-revalidate=86400' : 'no-store');
    return res.status(200).json({ teams: out });
  }

  // The home page's sports view shows today + the next two days; search asks for the week (?days=7).
  const days = Math.min(7, Math.max(1, parseInt(req.query.days, 10) || 3));
  const until = Date.now() + days * 864e5;
  const games = (await getGames()).filter(g => g.live || new Date(g.at) < until);
  res.setHeader('Content-Type', 'application/json; charset=utf-8');
  res.setHeader('Cache-Control', 'public, s-maxage=60, stale-while-revalidate=300');
  res.status(200).json({ updated: new Date().toISOString(), games });
}
