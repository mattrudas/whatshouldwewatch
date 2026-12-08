// /sports and /sports/<sport> -> live and upcoming games on the streaming services, rendered on the server
// so search engines see the full schedule.
import { getGames, logos, SPORTS, SVC, BASE } from './_sports.js';
import { page, card, sportTabs, timeEl, esc } from './_layout.js';

const list = arr => arr.length <= 2 ? arr.join(' and ') : `${arr.slice(0, -1).join(', ')} and ${arr[arr.length - 1]}`;

export default async function handler(req, res) {
  const u = new URL(req.url, BASE);
  const sport = (u.searchParams.get('sport') || '').toLowerCase();
  if (sport && !SPORTS[sport]) { res.statusCode = 308; res.setHeader('Location', '/sports'); res.end(); return }

  const [all, L] = await Promise.all([getGames(), logos()]);
  const games = sport ? all.filter(g => g.sp === sport) : all;
  const name = sport ? SPORTS[sport] : '';
  const svcs = [...new Set(games.flatMap(g => g.on.map(o => SVC[o.k].n)))];
  const leagues = [...new Set(games.map(g => g.lg))];

  // Dated like the daily "what's on today" roundups people search for. Eastern time, since US schedules are.
  const today = new Date().toLocaleDateString('en-US', { timeZone: 'America/New_York', weekday: 'short', month: 'short', day: 'numeric' });
  const title = sport ? `${name} on TV today (${today}): every game, channel & how to stream | Whatshouldwewatch.tv`
    : `Sports on TV today (${today}): every game, channel & how to stream | Whatshouldwewatch.tv`;
  const desc = games.length
    ? `${games.length} ${name ? name.toLowerCase() + ' ' : ''}game${games.length > 1 ? 's' : ''} streaming this week${leagues.length ? ` (${list(leagues.slice(0, 4))})` : ''}, on ${list(svcs.slice(0, 4))}. See what's live now and where to watch each game.`
    : `Which ${name ? name.toLowerCase() : 'sports'} games are streaming today, and on which service: Peacock, Prime Video, Paramount+, HBO Max, Disney+, Netflix, Apple TV, YouTube TV and Fubo.`;
  const canon = `${BASE}/sports${sport ? '/' + sport : ''}`;

  // Group: live now, then one section per day (Eastern).
  const groups = [];
  const live = games.filter(g => g.live);
  if (live.length) groups.push(['Live now', '', live]);
  const byDay = new Map();
  for (const g of games.filter(g => !g.live)) {
    const k = new Date(g.at).toLocaleDateString('en-CA', { timeZone: 'America/New_York' });
    if (!byDay.has(k)) byDay.set(k, []); byDay.get(k).push(g);
  }
  for (const [, xs] of byDay) groups.push(['', xs[0].at, xs]);

  const body = `<div class="crumbs"><a href="/">Home</a> / ${sport ? `<a href="/sports">Sports</a> / ${esc(name)}` : 'Sports'}</div>
<section class="intro"><h1>${sport ? `${esc(name)} on TV today` : 'Sports on TV today'}<span class="hd"> · ${esc(today)}</span></h1>
<p>${sport ? `Every ${esc(name.toLowerCase())} game` : 'The games'} on Peacock, Prime Video, Paramount+, HBO Max, Disney+, Hulu, Netflix, Apple TV, YouTube TV and Fubo this week, including games on NBC, CBS, FOX, TNT and ESPN that stream on those services.</p></section>
${sportTabs(sport)}
${groups.length ? groups.map(([h, at, xs]) => `<section class="day"><h2>${h ? esc(h) : timeEl(at, 'd')}</h2><div class="grid">${xs.map(g => card(g, L)).join('')}</div></section>`).join('')
    : `<p class="empty">No ${name ? esc(name.toLowerCase()) + ' ' : ''}games on these services this week. ${sport === 'baseball' ? 'MLB is in its off-season.' : ''}</p>`}`;

  const ld = {
    '@context': 'https://schema.org', '@type': 'CollectionPage', name: title.split(' | ')[0], url: canon, description: desc,
    breadcrumb: { '@type': 'BreadcrumbList', itemListElement: [
      { '@type': 'ListItem', position: 1, name: 'Home', item: BASE + '/' },
      { '@type': 'ListItem', position: 2, name: 'Sports', item: BASE + '/sports' },
      ...(sport ? [{ '@type': 'ListItem', position: 3, name, item: canon }] : []),
    ] },
  };

  res.setHeader('Content-Type', 'text/html; charset=utf-8');
  res.setHeader('Cache-Control', 'public, s-maxage=300, stale-while-revalidate=600');
  res.status(200).send(page({ title, desc, canon, ld, body }));
}
