// /api/week-data?w=YYYY-MM-DD -> everything new on the tracked services that week (see _week.js).
// No w = the current week. Cached at the edge: 6 hours for the current week (TMDB fills in late
// additions during the week), 7 days for past weeks. A Monday cron (vercel.json) warms the new week.
import { getWeek, thisMonday, isMonday, archiveWeeks } from './_week.js';

export default async function handler(req, res) {
  const token = process.env.TMDB_TOKEN;
  if (!token) { res.status(500).json({ error: 'TMDB_TOKEN is not set' }); return }
  const cur = thisMonday();
  const w = req.query.w || cur;
  if (!isMonday(w) || (w !== cur && !archiveWeeks().includes(w))) { res.status(404).json({ error: 'Unknown week' }); return }
  try {
    const data = await getWeek(w, token);
    res.setHeader('Cache-Control', w === cur ? 'public, s-maxage=21600, stale-while-revalidate=21600' : 'public, s-maxage=604800, stale-while-revalidate=604800');
    res.status(200).json(data);
  } catch (e) {
    res.setHeader('Cache-Control', 'no-store');
    res.status(502).json({ error: 'Week lookup failed' });
  }
}
