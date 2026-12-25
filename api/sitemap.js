import { getGames, SPORTS } from './_sports.js';
import { KEYS, archiveWeeks, weekEnd } from './_week.js';
import { TEAM_LEAGUES, leagueTeams } from './_teams.js';
import { holidayMovies } from './_holiday.js';
// /sitemap.xml -> the pages we most want indexed: home, the titles charting on each service, each genre's top
// titles per service, trending and rising titles, this week's new arrivals,
// sports and team pages, and new-this-week pages. Other title pages stay live and linked, just not pushed here,
// so Google spends its crawling on the strongest pages.
// The "See more" list pages (/?list=…) are left out: they share index.html, whose canonical is the home page.
const xml = s => String(s).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');

export default async function handler(req, res) {
  const base = 'https://www.whatshouldwewatch.tv';
  // lastmod is only given where it's true: pages that really change daily get today, finished weeks get the
  // day their week ended, and pages with no reliable change date (titles, games, privacy) get none, so Google
  // keeps trusting the dates we do send. Each entry is [address, lastmod or null].
  const day = new Date().toISOString().slice(0, 10);
  const urls = [[`${base}/`, day], [`${base}/privacy`, null]];
  try {
    const r = await fetch(`${base}/api/catalog`);
    const j = r.ok ? await r.json() : null;
    const seen = new Set();
    const add = id => { if (!id || seen.has(id)) return; seen.add(id); urls.push([`${base}/title?id=${id}`, null]) }; // the page's canonical form
    // Top 20 movies and top 20 shows per service (what the charts show).
    for (const L of Object.values((j && j.services) || {})) for (const ty of ['movie', 'tv']) for (const x of (L[ty] || []).slice(0, 20)) add(x.id);
    // Smaller and international titles: the top 8 in each genre on each service (Korean included). Big hits are
    // hard to outrank, but these have less competition, and they're where the site already gets its best click rate.
    for (const L of Object.values((j && j.services) || {})) for (const ty of ['movie', 'tv']) {
      const per = {};
      for (const x of L[ty] || []) for (const g of x.g || []) if ((per[g] = (per[g] || 0) + 1) <= 8) add(x.id);
    }
    // What people are searching for right now: this week's trending titles and today's risers.
    for (const ty of ['movie', 'tv']) { for (const id of ((j && j.trending && j.trending[ty]) || []).slice(0, 40)) add(id); for (const id of (j && j.rising && j.rising[ty]) || []) add(id) }
    // New arrivals: every title on this week's new-this-week pages (the hub and each service), found in the first
    // days after it lands, before the bigger sites catch up. The pages are cached, so this costs little.
    const pages = await Promise.allSettled(['', ...KEYS.map(k => `/${k}`)].map(p => fetch(`${base}/this-week${p}`, { signal: AbortSignal.timeout(8000) }).then(r => r.ok ? r.text() : '')));
    for (const p of pages) if (p.status === 'fulfilled') for (const m of p.value.matchAll(/href="\/title\?id=((?:movie|tv)\/\d+)"/g)) add(m[1]);
    // Holiday movies: the hub and each service with at least 3 (thinner service pages are noindex).
    if (j) urls.push([`${base}/holiday-movies`, day], ...KEYS.filter(k => holidayMovies(j, k).length >= 3).map(k => [`${base}/${k}/holiday-movies`, day]));
  } catch (e) { /* fall back to the fixed pages */ }
  // New this week: the hub, each service, and each service's recent past weeks.
  urls.push([`${base}/this-week`, day], ...KEYS.map(k => [`${base}/this-week/${k}`, day]), ...archiveWeeks().slice(0, 4).flatMap(w => KEYS.map(k => [`${base}/this-week/${k}/${w}`, weekEnd(w)])));
  // Sports: the hub, each sport with games on, and a page per upcoming game.
  try {
    const games = await getGames();
    urls.push([`${base}/sports`, day]);
    for (const sp of Object.keys(SPORTS)) if (games.some(g => g.sp === sp)) urls.push([`${base}/sports/${sp}`, day]);
    // Game pages for the next three days (they redirect to the team page once the game is over). Football gets
    // longer: bowls, the playoff and NFL games are searched days ahead and draw the most search traffic, and a
    // page Google first sees three days out is too late to rank, so college football goes 14 days and the NFL 7.
    const LEAD = { 'college-football': 14, football: 7 };
    for (const g of games) if (new Date(g.at).getTime() <= Date.now() + (LEAD[g.sp] || 3) * 864e5) urls.push([`${base}/game/${g.slug}`, null]);
    // Team schedule pages: every team in each league (schedules and channels change through the season).
    for (const k of Object.keys(TEAM_LEAGUES)) for (const t of await leagueTeams(k)) urls.push([`${base}/team/${k}/${t.slug}`, day]);
  } catch (e) { /* leave sports out */ }
  res.setHeader('Content-Type', 'application/xml; charset=utf-8');
  // Refreshed every few hours so new game pages reach Google well before kickoff.
  res.setHeader('Cache-Control', 'public, s-maxage=10800, stale-while-revalidate=10800');
  res.status(200).send(`<?xml version="1.0" encoding="UTF-8"?>\n<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">\n${urls.map(([u, m]) => `<url><loc>${xml(u)}</loc>${m ? `<lastmod>${m}</lastmod>` : ''}</url>`).join('\n')}\n</urlset>\n`);
}
