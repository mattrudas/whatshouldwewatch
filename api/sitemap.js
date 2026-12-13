import { getGames, SPORTS } from './_sports.js';
import { KEYS, archiveWeeks } from './_week.js';
// /sitemap.xml -> home and one title page for everything in today's catalog.
// The "See more" list pages (/?list=…) are left out: they share index.html, whose canonical is the home page.
const xml = s => String(s).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');

export default async function handler(req, res) {
  const base = 'https://www.whatshouldwewatch.tv';
  const urls = [`${base}/`, `${base}/privacy`];
  try {
    const r = await fetch(`${base}/api/catalog`);
    const j = r.ok ? await r.json() : null;
    const seen = new Set();
    for (const [k, L] of Object.entries((j && j.services) || {})) for (const ty of ['movie', 'tv']) for (const x of L[ty] || []) {
      if (seen.has(x.id)) continue; seen.add(x.id);
      urls.push(`${base}/title?id=${x.id}`); // the same one-URL-per-title form as the page's canonical
    }
  } catch (e) { /* fall back to the fixed pages */ }
  // New this week: the hub, each service, and each service's recent past weeks.
  urls.push(`${base}/this-week`, ...KEYS.map(k => `${base}/this-week/${k}`), ...archiveWeeks().flatMap(w => KEYS.map(k => `${base}/this-week/${k}/${w}`)));
  // Sports: the hub, each sport with games on, and a page per upcoming game.
  try {
    const games = await getGames();
    urls.push(`${base}/sports`);
    for (const sp of Object.keys(SPORTS)) if (games.some(g => g.sp === sp)) urls.push(`${base}/sports/${sp}`);
    for (const g of games) urls.push(`${base}/game/${g.slug}`);
  } catch (e) { /* leave sports out */ }
  const day = new Date().toISOString().slice(0, 10);
  res.setHeader('Content-Type', 'application/xml; charset=utf-8');
  // Refreshed every few hours so new game pages reach Google well before kickoff.
  res.setHeader('Cache-Control', 'public, s-maxage=10800, stale-while-revalidate=10800');
  res.status(200).send(`<?xml version="1.0" encoding="UTF-8"?>\n<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">\n${urls.map(u => `<url><loc>${xml(u)}</loc><lastmod>${day}</lastmod></url>`).join('\n')}\n</urlset>\n`);
}
