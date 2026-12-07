// /api/sports -> live and upcoming games on the tracked streaming services (see _sports.js).
import { getGames } from './_sports.js';

export default async function handler(req, res) {
  const games = await getGames();
  res.setHeader('Content-Type', 'application/json; charset=utf-8');
  res.setHeader('Cache-Control', 'public, s-maxage=60, stale-while-revalidate=300');
  res.status(200).json({ updated: new Date().toISOString(), games });
}
