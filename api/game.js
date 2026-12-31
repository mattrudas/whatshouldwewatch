// /game/<slug> -> "How to watch Away vs Home": time, where it's streaming, venue, and SportsEvent structured data.
// Games are only in the schedule until they finish; after that the page says so and asks not to be indexed.
import { getGames, logos, SPORTS, SVC, endOf, indexable } from './_sports.js';
import { page, card, timeEl, esc } from './_layout.js';
import { teamHref, TEAM_LEAGUES, leagueTeams } from './_teams.js';
import { BASE, list } from './_util.js';

export default async function handler(req, res) {
  const u = new URL(req.url, BASE);
  const slug = (u.searchParams.get('slug') || '').toLowerCase().replace(/[^a-z0-9-]/g, '').slice(0, 200);
  const [games, L] = await Promise.all([getGames(), logos()]);
  const g = games.find(x => x.slug === slug);

  res.setHeader('Content-Type', 'text/html; charset=utf-8');
  if (!g) {
    // Finished (or unknown) game: send people and search engines to the home team's season schedule, which
    // lives on, rather than a dead page. Slugs read <league>-<away>-vs-<home>-<yyyy-mm-dd>.
    const m = slug.match(/^([a-z0-9]+)-(.+)-vs-(.+)-\d{4}-\d{2}-\d{2}$/);
    if (m && TEAM_LEAGUES[m[1]]) {
      const ts = await leagueTeams(m[1]);
      const home = ts.find(t => t.slug === m[3]) || ts.find(t => t.slug === m[2]);
      if (home) { res.setHeader('Cache-Control', 'public, s-maxage=86400'); res.statusCode = 308; res.setHeader('Location', `/team/${m[1]}/${home.slug}`); return res.end() }
    }
    res.setHeader('Cache-Control', 'public, s-maxage=600, stale-while-revalidate=600');
    res.status(404).send(page({
      title: 'This game has ended | Whatshouldwewatch.tv', desc: 'This game is over or no longer on the schedule.', robots: 'noindex',
      body: `<div class="crumbs"><a href="/">Home</a> / <a href="/sports">Sports</a></div><section class="intro"><h1>This game is over</h1><p>It's finished, or it's no longer on the streaming schedule. Here's what's on now.</p></section><p style="margin-top:24px"><a class="chip" aria-current="page" href="/sports">See live sports</a></p>`,
    }));
    return;
  }

  const A = g.away, H = g.home, sport = SPORTS[g.sp];
  // When every service carries the same channel (all ESPN, say), name the channel once instead of after each service.
  const vias = [...new Set(g.on.map(o => o.via || ''))], oneVia = g.on.length > 1 && vias.length === 1 && vias[0] ? vias[0] : '';
  const svcNames = g.on.map(o => SVC[o.k].n + (o.via && !oneVia ? ` (${o.via})` : ''));
  const etTime = new Date(g.at).toLocaleString('en-US', { timeZone: 'America/New_York', weekday: 'short', month: 'short', day: 'numeric', hour: 'numeric', minute: '2-digit' });
  const etDay = new Date(g.at).toLocaleString('en-US', { timeZone: 'America/New_York', month: 'short', day: 'numeric' });
  const etClock = new Date(g.at).toLocaleString('en-US', { timeZone: 'America/New_York', hour: 'numeric', minute: '2-digit' });
  // TV networks first ("NBC"), then the streaming services that carry them: how people phrase the search.
  const nets = (g.tv && g.tv.length ? g.tv : [...new Set(g.on.map(o => o.via).filter(Boolean))]).filter(n => n !== 'MLS Season Pass');
  const svcs = [...new Set(g.on.map(o => SVC[o.k].n))];
  const channel = [...nets, ...svcs.filter(s => !nets.includes(s))];
  // Lead with the answer (the channel) so the result stands out next to Google's own sports box (Dec 2026, low CTR at position ~9).
  const ch = channel.length > 2 ? `${channel[0]}, ${channel[1]} & more` : channel.join(' & ');
  // Bowls and playoff games lead with their name ("Rose Bowl: Ohio State vs Oregon on ESPN…"), which is how they're searched.
  const ev = g.ev ? `${g.ev}: ` : '';
  const title = ev && ch
    ? `${ev}${A.n} vs ${H.n} on ${ch} (${etDay}) | Whatshouldwewatch.tv`
    : ch
    ? `${A.n} vs ${H.n} on ${ch} (${etDay}): where to watch | Whatshouldwewatch.tv`
    : `Where to watch ${A.n} vs ${H.n} (${etDay}): TV channel & streaming | Whatshouldwewatch.tv`;
  const desc = `${g.ev ? `${g.ev}: ` : ''}${A.full} vs ${H.full} ${g.live ? 'is live now' : `starts ${etTime} ET`} on ${list(channel)}. Here's what channel it's on, what time it starts, and how to stream the ${g.lg} game${g.venue ? ` from ${g.venue.split(', ')[0]}` : ''}.`;
  const canon = `${BASE}/game/${g.slug}`;
  const q = encodeURIComponent(`${A.n} ${H.n}`);

  const ld = {
    '@context': 'https://schema.org',
    '@type': 'SportsEvent',
    name: `${g.ev ? `${g.ev}: ` : ''}${A.full} vs ${H.full}`,
    url: canon,
    startDate: g.at,
    endDate: endOf(g.at, g.sp),
    eventStatus: 'https://schema.org/EventScheduled',
    eventAttendanceMode: 'https://schema.org/OnlineEventAttendanceMode',
    sport,
    awayTeam: { '@type': 'SportsTeam', name: A.full, ...(A.logo && { logo: A.logo }) },
    homeTeam: { '@type': 'SportsTeam', name: H.full, ...(H.logo && { logo: H.logo }) },
    competitor: [{ '@type': 'SportsTeam', name: A.full }, { '@type': 'SportsTeam', name: H.full }],
    performer: [{ '@type': 'SportsTeam', name: A.full }, { '@type': 'SportsTeam', name: H.full }],
    organizer: { '@type': 'SportsOrganization', name: g.lg },
    ...([A.logo, H.logo].some(Boolean) && { image: [A.logo, H.logo].filter(Boolean) }),
    location: g.venue ? { '@type': 'Place', name: g.venue.split(', ')[0], address: g.venue } : { '@type': 'VirtualLocation', url: canon },
    description: desc,
    subjectOf: g.on.map(o => ({
      '@type': 'BroadcastEvent', name: `${A.n} vs ${H.n} on ${SVC[o.k].n}`, isLiveBroadcast: true, startDate: g.at,
      publishedOn: { '@type': 'BroadcastService', name: SVC[o.k].n, ...(o.via && { broadcastAffiliateOf: { '@type': 'Organization', name: o.via } }) },
    })),
  };

  const o0 = g.on[0], s0 = SVC[o0.k];
  const opts = g.on.map((o, i) => {
    const s = SVC[o.k];
    return `<a class="opt${i === 0 ? ' go' : ''}" style="--c:${s.c};--t:${s.t}" href="${esc(s.go(q))}" target="_blank" rel="noopener">${L[o.k] ? `<img src="https://image.tmdb.org/t/p/w92${esc(L[o.k])}" alt="">` : ''}<span><b>${i === 0 ? 'Watch on ' : ''}${esc(s.n)}</b><small>${o.via ? `Streams the ${esc(o.via)} broadcast${o.k === 'ytv' || o.k === 'fubo' ? ' live' : ''}` : 'Streaming'}${(o.k === 'disney' || o.k === 'espn') && o.via ? ' with an ESPN plan' : ''}</small></span></a>`;
  }).join('');
  const more = games.filter(x => x.sp === g.sp && x.id !== g.id).slice(0, 8);
  // Plain-language answers to the questions people search for this game.
  const streamNote = g.on.map(o => o.via ? `${SVC[o.k].n} streams the ${o.via} broadcast${(o.k === 'disney' || o.k === 'espn') && o.via ? ' (with an ESPN plan)' : ''}` : `It streams on ${SVC[o.k].n}`).join('. ');
  const faq = [
    [`What channel is ${A.n} vs ${H.n} on?`, `${nets.length ? `The game is on ${list(nets)}, and you can stream it on ${list(svcs)}.` : `It's streaming on ${list(svcs)}.`}`],
    [`What time does ${A.n} vs ${H.n} start?`, g.live ? `It's live now${g.st ? ` (${g.st})` : ''}.` : `Kickoff is ${etClock} ET (${new Date(g.at).toLocaleString('en-US', { timeZone: 'America/Los_Angeles', hour: 'numeric', minute: '2-digit' })} PT) on ${new Date(g.at).toLocaleDateString('en-US', { timeZone: 'America/New_York', weekday: 'long', month: 'long', day: 'numeric' })}.`],
    [`How can I stream ${A.n} vs ${H.n} without cable?`, `${streamNote}.`],
    ...(g.venue ? [[`Where is ${A.n} vs ${H.n} being played?`, `${g.venue}.`]] : []),
  ];
  if (g.sp !== 'football' && g.sp !== 'college-football') faq[1][1] = faq[1][1].replace('Kickoff is', 'It starts at');

  // Each team links to its season schedule page (when its league has team pages).
  const tm = T => { const h = teamHref(g.lg, T.full); const inner = `${T.logo ? `<img src="${esc(T.logo)}" alt="">` : ''}${esc(T.n)}${g.live && T.score ? `<span class="sc">${esc(T.score)}</span>` : ''}`;
    return h ? `<a class="team" href="${esc(h)}" style="color:inherit;text-decoration:none" title="${esc(T.full)} schedule">${inner}</a>` : `<div class="team">${inner}</div>`; };
  // Desktop only: a matchup banner in the two teams' colours (the plain team row stays on phones).
  // ESPN's "-dark" logos are made for dark backgrounds; fall back to the usual logo if a team has none.
  const darkLogo = u => u && u.includes('/500/') ? u.replace('/500/', '/500-dark/') : u;
  const heroSide = (T, right) => { const h = teamHref(g.lg, T.full);
    const img = T.logo ? `<img src="${esc(darkLogo(T.logo))}" alt="${esc(T.n)}" onerror="this.onerror=null;this.src='${esc(T.logo)}'">` : `<span>${esc(T.n)}</span>`;
    const inner = img; // logos and colours only: the page is about where to watch, not the score
    return h ? `<a class="gh-s" href="${esc(h)}" title="${esc(T.full)} schedule">${inner}</a>` : `<div class="gh-s">${inner}</div>`; };
  // Team names in the title link to their schedule pages too (plain text where a league has none).
  const tl = T => { const h = teamHref(g.lg, T.full); return h ? `<a class="tl" href="${esc(h)}">${esc(T.full)}</a>` : esc(T.full); };
  const hero = `<div class="ghero" style="--a:${esc(A.c || '#3a3a3a')};--h:${esc(H.c || '#3a3a3a')}">${heroSide(A, false)}${heroSide(H, true)}</div>`;
  const body = `${hero}<div class="crumbs"><a href="/">Home</a> / <a href="/sports">Sports</a> / <a href="/sports/${g.sp}">${esc(sport)}</a></div>
<section class="intro"><h1>How to watch ${tl(A)} vs ${tl(H)}</h1>
<p>${g.live ? '<span class="live">Live now</span> ' : ''}${esc(g.ev || g.lg)} · ${g.live && g.st ? esc(g.st) : timeEl(g.at, 'dt')} · ${oneVia ? `${esc(oneVia)}, streaming on ` : 'on '}${esc(svcNames.join(', '))}</p></section>
<div class="match"><div>
<div class="teams">${tm(A)}<span class="at">at</span>${tm(H)}</div>
<dl class="facts"><dt>${g.live ? 'Started' : 'Starts'}</dt><dd>${timeEl(g.at, 'dt')}</dd><dt>League</dt><dd>${esc(g.lg)}</dd>${g.venue ? `<dt>Venue</dt><dd>${esc(g.venue)}</dd>` : ''}${oneVia ? `<dt>Channel</dt><dd>${esc(oneVia)}</dd>` : ''}<dt>Streaming on</dt><dd>${esc(svcNames.join(', '))}</dd></dl>
</div>
<aside class="watch"><h2>Where to watch</h2>${opts}<p class="note">Continuing opens ${esc(s0.n)}${o0.k === 'disney' || o0.k === 'espn' || o0.k === 'ytv' || o0.k === 'fubo' ? "'s home page" : ' with a search for this game'}; you may need to sign in first. Channels can change, so check the service before the game.</p></aside></div>
<section class="more"><details class="qa"><summary><h2 style="font-size:24px">${esc(A.n)} vs ${esc(H.n)}: quick answers</h2><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.5" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M6 9l6 6 6-6"/></svg></summary><dl>${faq.map(([q, a]) => `<dt>${esc(q)}</dt><dd>${esc(a)}</dd>`).join('')}</dl></details></section>
${more.length ? `<section class="more"><h2 style="font-size:24px;margin-bottom:16px">More ${esc(sport.toLowerCase())} on streaming</h2><div class="grid">${more.map(x => card(x, L, { time: 'day' })).join('')}</div></section>` : ''}`;

  res.setHeader('Cache-Control', `public, s-maxage=${g.live ? 60 : 300}, stale-while-revalidate=600`);
  res.status(200).send(page({ title, desc, canon, ld, body, ...(!indexable(g) && { robots: 'noindex, follow' }) }));
}
