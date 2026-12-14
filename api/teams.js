// /api/teams -> every team that has a schedule page, for search ("chiefs" -> Kansas City Chiefs).
import { TEAM_LEAGUES, leagueTeams } from './_teams.js';

export default async function handler(req, res) {
  const out = [];
  for (const k of Object.keys(TEAM_LEAGUES)) for (const t of await leagueTeams(k)) out.push({ k, lg: TEAM_LEAGUES[k].lg, slug: t.slug, full: t.full, n: t.n, logo: t.logo });
  res.setHeader('Cache-Control', out.length ? 'public, s-maxage=86400, stale-while-revalidate=86400' : 'no-store');
  res.status(200).json({ teams: out });
}
