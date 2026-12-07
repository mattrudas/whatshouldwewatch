// /game/<slug> -> "How to watch Away vs Home": time, where it's streaming, venue, and SportsEvent structured data.
// Games are only in the schedule until they finish; after that the page says so and asks not to be indexed.
import { getGames, logos, SPORTS, SVC, BASE } from './_sports.js';
import { page, card, timeEl, esc } from './_layout.js';

export default async function handler(req, res) {
  const u = new URL(req.url, BASE);
  const slug = (u.searchParams.get('slug') || '').toLowerCase().replace(/[^a-z0-9-]/g, '').slice(0, 200);
  const [games, L] = await Promise.all([getGames(), logos()]);
  const g = games.find(x => x.slug === slug);

  res.setHeader('Content-Type', 'text/html; charset=utf-8');
  if (!g) {
    res.setHeader('Cache-Control', 'public, s-maxage=600, stale-while-revalidate=600');
    res.status(404).send(page({
      title: 'This game has ended | Whatshouldwewatch.tv', desc: 'This game is over or no longer on the schedule.', robots: 'noindex',
      body: `<div class="crumbs"><a href="/">Home</a> / <a href="/sports">Sports</a></div><section class="intro"><h1>This game is over</h1><p>It's finished, or it's no longer on the streaming schedule. Here's what's on now.</p></section><p style="margin-top:24px"><a class="chip" aria-current="page" href="/sports">See live sports</a></p>`,
    }));
    return;
  }

  const A = g.away, H = g.home, sport = SPORTS[g.sp];
  const svcNames = g.on.map(o => SVC[o.k].n + (o.via ? ` (${o.via})` : ''));
  const etTime = new Date(g.at).toLocaleString('en-US', { timeZone: 'America/New_York', weekday: 'short', month: 'short', day: 'numeric', hour: 'numeric', minute: '2-digit' });
  const title = `How to watch ${A.n} vs ${H.n}: ${svcNames[0]}${g.live ? ', live now' : `, ${etTime} ET`} | Whatshouldwewatch.tv`;
  const desc = `${A.full} vs ${H.full} (${g.lg}) ${g.live ? 'is live now' : `starts ${etTime} ET`}. Stream it on ${svcNames.join(' or ')}${g.venue ? `. ${g.venue}` : ''}.`;
  const canon = `${BASE}/game/${g.slug}`;
  const q = encodeURIComponent(`${A.n} ${H.n}`);

  const ld = {
    '@context': 'https://schema.org',
    '@type': 'SportsEvent',
    name: `${A.full} vs ${H.full}`,
    url: canon,
    startDate: g.at,
    eventStatus: 'https://schema.org/EventScheduled',
    eventAttendanceMode: 'https://schema.org/OnlineEventAttendanceMode',
    sport,
    awayTeam: { '@type': 'SportsTeam', name: A.full, ...(A.logo && { logo: A.logo }) },
    homeTeam: { '@type': 'SportsTeam', name: H.full, ...(H.logo && { logo: H.logo }) },
    competitor: [{ '@type': 'SportsTeam', name: A.full }, { '@type': 'SportsTeam', name: H.full }],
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
    return `<a class="opt${i === 0 ? ' go' : ''}" style="--c:${s.c};--t:${s.t}" href="${esc(s.go(q))}" target="_blank" rel="noopener">${L[o.k] ? `<img src="https://image.tmdb.org/t/p/w92${esc(L[o.k])}" alt="">` : ''}<span><b>${i === 0 ? 'Watch on ' : ''}${esc(s.n)}</b><small>${o.via ? `Streams the ${esc(o.via)} broadcast` : 'Streaming'}${o.k === 'disney' && /ESPN/.test(o.via) ? ' with an ESPN plan' : ''}</small></span></a>`;
  }).join('');
  const more = games.filter(x => x.sp === g.sp && x.id !== g.id).slice(0, 8);

  const body = `<div class="crumbs"><a href="/">Home</a> / <a href="/sports">Sports</a> / <a href="/sports/${g.sp}">${esc(sport)}</a></div>
<section class="intro"><h1>How to watch ${esc(A.full)} vs ${esc(H.full)}</h1>
<p>${g.live ? '<span class="live">Live now</span> ' : ''}${esc(g.lg)} · ${g.live && g.st ? esc(g.st) : timeEl(g.at, 'dt')} · on ${esc(svcNames.join(', '))}</p></section>
<div class="match"><div>
<div class="teams"><div class="team">${A.logo ? `<img src="${esc(A.logo)}" alt="">` : ''}${esc(A.n)}${g.live && A.score ? `<span class="sc">${esc(A.score)}</span>` : ''}</div><span class="at">at</span><div class="team">${H.logo ? `<img src="${esc(H.logo)}" alt="">` : ''}${esc(H.n)}${g.live && H.score ? `<span class="sc">${esc(H.score)}</span>` : ''}</div></div>
<dl class="facts"><dt>${g.live ? 'Started' : 'Starts'}</dt><dd>${timeEl(g.at, 'dt')}</dd><dt>League</dt><dd>${esc(g.lg)}</dd>${g.venue ? `<dt>Venue</dt><dd>${esc(g.venue)}</dd>` : ''}<dt>Streaming on</dt><dd>${esc(svcNames.join(', '))}</dd></dl>
</div>
<aside class="watch"><h2>Where to watch</h2>${opts}<p class="note">Continuing opens ${esc(s0.n)}${o0.k === 'disney' ? "'s home page" : ' with a search for this game'}; you may need to sign in first. Channels can change, so check the service before the game.</p></aside></div>
${more.length ? `<section class="more"><h2 style="font-size:24px;margin-bottom:16px">More ${esc(sport.toLowerCase())} on streaming</h2><div class="grid">${more.map(x => card(x, L)).join('')}</div></section>` : ''}`;

  res.setHeader('Cache-Control', `public, s-maxage=${g.live ? 60 : 300}, stale-while-revalidate=600`);
  res.status(200).send(page({ title, desc, canon, ld, body }));
}
