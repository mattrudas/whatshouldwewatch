// /title -> the title page, with its <title>, description and share image filled in on the server,
// so search engines and link previews (iMessage, Slack, social) see the real movie or show.
import { readFileSync } from 'node:fs';
import { tmdb } from './_shared.js';

const SHELL = readFileSync(new URL('../title-shell.html', import.meta.url), 'utf8');
const BASE = 'https://www.whatshouldwewatch.tv';
const NAMES = { netflix: 'Netflix', max: 'HBO Max', prime: 'Prime Video', disney: 'Disney+', hulu: 'Hulu', apple: 'Apple TV', para: 'Paramount+', peacock: 'Peacock', mgm: 'MGM+', theaters: 'theaters' };
const attr = s => String(s).replace(/&/g, '&amp;').replace(/"/g, '&quot;').replace(/</g, '&lt;').replace(/>/g, '&gt;');
const clip = (s, n) => s.length <= n ? s : s.slice(0, n - 1).replace(/\s+\S*$/, '') + '…';

export default async function handler(req, res) {
  const u = new URL(req.url, BASE);
  let t = (u.searchParams.get('t') || '').slice(0, 160);
  const ty = u.searchParams.get('ty') === 'tv' ? 'tv' : 'movie';
  const s = u.searchParams.get('s') || '';
  const id = /^(movie|tv)\/\d{1,9}$/.test(u.searchParams.get('id') || '') ? u.searchParams.get('id') : '';

  let overview = '', image = `${BASE}/og.png`, year = u.searchParams.get('y') || '';
  const token = process.env.TMDB_TOKEN;
  if (id && token) {
    try {
      const d = await tmdb(`/${id}?language=en-US`, token);
      overview = d.overview || '';
      if (!t) t = (d.title || d.name || '').slice(0, 160);
      year = (d.release_date || d.first_air_date || year || '').slice(0, 4);
      if (d.backdrop_path) image = `https://image.tmdb.org/t/p/w1280${d.backdrop_path}`;
      else if (d.poster_path) image = `https://image.tmdb.org/t/p/w780${d.poster_path}`;
    } catch (e) { /* keep the defaults */ }
  }

  const where = s === 'theaters' ? 'in theaters' : NAMES[s] ? `on ${NAMES[s]}` : '';
  const title = t ? `${t}${year ? ` (${year})` : ''}: where to watch${where ? ` ${where}` : ''} | Whatshouldwewatch.tv` : 'Whatshouldwewatch.tv';
  const desc = clip(overview ? `${where ? `Watch ${t} ${where}. ` : ''}${overview}` : `Where to watch ${t || 'it'}${where ? ` (${where})` : ''}, and what it's about.`, 160);
  const canon = `${BASE}/title?${new URLSearchParams(Object.fromEntries(Object.entries({ t, ty, s, id }).filter(([, v]) => v)))}`;

  const meta = [
    `<link rel="canonical" href="${attr(canon)}">`,
    `<meta property="og:type" content="${ty === 'tv' ? 'video.tv_show' : 'video.movie'}">`,
    `<meta property="og:site_name" content="Whatshouldwewatch.tv">`,
    `<meta property="og:title" content="${attr(t ? `${t}${where ? ` ${where}` : ''}` : 'Whatshouldwewatch.tv')}">`,
    `<meta property="og:description" content="${attr(desc)}">`,
    `<meta property="og:url" content="${attr(canon)}">`,
    `<meta property="og:image" content="${attr(image)}">`,
    `<meta name="twitter:card" content="summary_large_image">`,
  ].join('\n');

  const html = SHELL
    .replace(/<title>[^<]*<\/title>/, `<title>${attr(title)}</title>`)
    .replace(/<meta name="description" content="[^"]*">/, `<meta name="description" content="${attr(desc)}">`)
    .replace('<meta name="robots" content="noindex"><!--META-->', meta);

  res.setHeader('Content-Type', 'text/html; charset=utf-8');
  res.setHeader('Cache-Control', 'public, s-maxage=604800, stale-while-revalidate=86400');
  res.status(200).send(html);
}
