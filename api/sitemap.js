import { getGames, SPORTS, indexable } from './_sports.js';
import { KEYS, archiveWeeks, weekEnd } from './_week.js';
import { TEAM_LEAGUES, leagueTeams } from './_teams.js';
import { slugify, easternDay } from './_sports.js';
import { holidayMovies } from './_holiday.js';
// /sitemap.xml -> the pages we most want indexed: home, the titles currently charting on each service,
// sports and team pages, and new-this-week pages. Other title pages stay live and linked, just not pushed here,
// so Google spends its crawling on the strongest pages.
// The "See more" list pages (/?list=…) are left out: they share index.html, whose canonical is the home page.
const xml = s => String(s).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');

export default async function handler(req, res) {
  const base = 'https://www.whatshouldwewatch.tv';
  // lastmod is only given where it's true: pages that really change daily get today, team pages get it on game
  // days, finished weeks get the day their week ended, and pages with no reliable change date (titles, games,
  // holiday lists, privacy) get none, so Google
  // keeps trusting the dates we do send. Each entry is [address, lastmod or null].
  const day = new Date().toISOString().slice(0, 10);
  const urls = [[`${base}/`, day], [`${base}/about`, null], [`${base}/privacy`, null]];
  try {
    const r = await fetch(`${base}/api/catalog`);
    const j = r.ok ? await r.json() : null;
    const seen = new Set();
    // Top 20 movies and top 20 shows per service (what the charts show).
    for (const [k, L] of Object.entries((j && j.services) || {})) for (const ty of ['movie', 'tv']) for (const x of (L[ty] || []).slice(0, 20)) {
      if (seen.has(x.id)) continue; seen.add(x.id);
      urls.push([`${base}/title?id=${x.id}`, null]); // the same one-URL-per-title form as the page's canonical
    }
    // Holiday movies: the hub and each service with at least 3 (thinner service pages are noindex), in season only
    // (November and December). No lastmod: the list barely changes day to day.
    const mon = +easternDay(new Date()).slice(5, 7);
    if (j && mon >= 11) urls.push([`${base}/holiday-movies`, null], ...KEYS.filter(k => holidayMovies(j, k).length >= 3).map(k => [`${base}/${k}/holiday-movies`, null]));
  } catch (e) { /* fall back to the fixed pages */ }
  // New this week: the hub, each service, and last week's page for each service (older weeks are noindex).
  urls.push([`${base}/this-week`, day], ...KEYS.map(k => [`${base}/this-week/${k}`, day]), ...archiveWeeks().slice(0, 1).flatMap(w => KEYS.map(k => [`${base}/this-week/${k}/${w}`, weekEnd(w)])));
  // Sports: the hub, each sport with games on, and a page per upcoming game.
  try {
    const games = await getGames();
    urls.push([`${base}/sports`, day]);
    for (const sp of Object.keys(SPORTS)) if (games.some(g => g.sp === sp)) urls.push([`${base}/sports/${sp}`, day]);
    // Game pages for the next three days (they redirect to the team page once the game is over). Football gets
    // longer: bowls, the playoff and NFL games are searched days ahead and draw the most search traffic, and a
    // page Google first sees three days out is too late to rank, so college football goes 14 days and the NFL 7.
    const LEAD = { 'college-football': 14, football: 7 };
    for (const g of games) if (indexable(g) && new Date(g.at).getTime() <= Date.now() + (LEAD[g.sp] || 3) * 864e5) urls.push([`${base}/game/${g.slug}`, null]);
    // Team schedule pages, for leagues playing this week only: an off-season league's team pages are thin.
    // lastmod only on game days: a team's page changes when it plays (the score, then the next game), not daily.
    const today = easternDay(new Date());
    for (const k of Object.keys(TEAM_LEAGUES)) if (games.some(g => g.lg === TEAM_LEAGUES[k].lg)) {
      const playing = new Set(games.filter(g => g.lg === TEAM_LEAGUES[k].lg && easternDay(new Date(g.at)) === today).flatMap(g => [slugify(g.home.full || g.home.n), slugify(g.away.full || g.away.n)]));
      for (const t of await leagueTeams(k)) urls.push([`${base}/team/${k}/${t.slug}`, playing.has(t.slug) ? day : null]);
    }
  } catch (e) { /* leave sports out */ }
  res.setHeader('Content-Type', 'application/xml; charset=utf-8');
  // Refreshed every few hours so new game pages reach Google well before kickoff.
  res.setHeader('Cache-Control', 'public, s-maxage=10800, stale-while-revalidate=10800');
  res.status(200).send(`<?xml version="1.0" encoding="UTF-8"?>\n<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">\n${urls.map(([u, m]) => `<url><loc>${xml(u)}</loc>${m ? `<lastmod>${m}</lastmod>` : ''}</url>`).join('\n')}\n</urlset>\n`);
}
