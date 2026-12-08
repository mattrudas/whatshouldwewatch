// /api/sports -> live and upcoming games on the tracked streaming services (see _sports.js).
import { getGames } from './_sports.js';

export default async function handler(req, res) {
  // The home page's sports view shows today + the next two days; game pages and the sitemap use the full week.
  const until = Date.now() + 3 * 864e5;
  const games = (await getGames()).filter(g => g.live || new Date(g.at) < until);
  res.setHeader('Content-Type', 'application/json; charset=utf-8');
  res.setHeader('Cache-Control', 'public, s-maxage=60, stale-while-revalidate=300');
  res.status(200).json({ updated: new Date().toISOString(), games });
}
