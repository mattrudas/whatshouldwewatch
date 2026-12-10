// /api/sports -> live and upcoming games on the tracked streaming services (see _sports.js).
import { getGames } from './_sports.js';

export default async function handler(req, res) {
  // The home page's sports view shows today + the next two days; search asks for the week (?days=7).
  const days = Math.min(7, Math.max(1, parseInt(req.query.days, 10) || 3));
  const until = Date.now() + days * 864e5;
  const games = (await getGames()).filter(g => g.live || new Date(g.at) < until);
  res.setHeader('Content-Type', 'application/json; charset=utf-8');
  res.setHeader('Cache-Control', 'public, s-maxage=60, stale-while-revalidate=300');
  res.status(200).json({ updated: new Date().toISOString(), games });
}
