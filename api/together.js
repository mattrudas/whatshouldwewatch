// /together (shared watchlists): serves together-shell.html with link-preview tags filled in, plus the preview image.
// An invite link (/together?join=<code>) previews as the list itself: "Join “Movie night”", who's on it, and a
// fan of its posters, so a link sent in iMessage or WhatsApp says what it is. The list is otherwise private
// (members only); anyone holding the invite link can join it anyway, so its name and posters are fine to show.
// GET /api/together?img=1[&join=<code>] -> the 1200×630 preview image.
import { readFileSync } from 'node:fs';
import { ImageResponse } from '@vercel/og';
import { fonts, CAT, h, t, img, dataUri } from './social.js';
import { BASE } from './_util.js';
import { esc } from './_layout.js';

const SHELL = readFileSync(new URL('../together-shell.html', import.meta.url), 'utf8');
const W = 1200, H = 630;

// The list behind an invite code, read with the server key (row rules keep it from everyone but members).
async function listFor(code) {
  const url = process.env.SUPABASE_URL, key = process.env.SUPABASE_SERVICE_ROLE_KEY;
  if (!url || !key || !/^[a-z0-9]{6,32}$/i.test(code || '')) return null;
  const get = p => fetch(`${url}/rest/v1/${p}`, { headers: { apikey: key, Authorization: `Bearer ${key}` }, signal: AbortSignal.timeout(4000) }).then(r => r.ok ? r.json() : null).catch(() => null);
  const l = ((await get(`lists?join_code=eq.${code}&select=id,name`)) || [])[0];
  if (!l) return null;
  const [m, it] = await Promise.all([
    get(`list_members?list_id=eq.${l.id}&select=name&order=joined_at.asc`),
    get(`list_items?list_id=eq.${l.id}&select=poster&order=created_at.desc&limit=40`),
  ]);
  return { name: l.name, members: (m || []).map(x => x.name).filter(Boolean), count: (it || []).length, posters: (it || []).map(x => x.poster).filter(Boolean).slice(0, 4) };
}

const names = ms => ms.length <= 2 ? ms.join(' and ') : ms.length === 3 ? `${ms[0]}, ${ms[1]} and ${ms[2]}` : `${ms.slice(0, 2).join(', ')} and ${ms.length - 2} more`;

async function image(L) {
  const cat = CAT;
  const posters = L ? await Promise.all(L.posters.map(p => dataUri(`https://image.tmdb.org/t/p/w342${p}`))) : [];
  const shown = posters.filter(Boolean);
  const title = L ? L.name : 'Watch together';
  const line = L ? [L.members.length ? names(L.members) : '', L.count ? `${L.count} title${L.count === 1 ? '' : 's'}` : ''].filter(Boolean).join(' · ') : 'Shared watchlists for you and your friends';
  // Posters fanned out on the right, the newest on top.
  const fan = shown.map((src, i) => {
    const n = shown.length, k = i - (n - 1) / 2;
    return img(src, { position: 'absolute', top: 115 + Math.abs(k) * 18, left: 820 + k * 90 - 105, width: 210, height: 315, objectFit: 'cover', borderRadius: 16, transform: `rotate(${k * 7}deg)`, boxShadow: '0 24px 50px rgba(0,0,0,0.55)', border: '3px solid rgba(255,255,255,0.12)' });
  }).reverse();
  const el = h({ width: W, height: H, position: 'relative', background: '#141414', fontFamily: 'Hanken Grotesk' },
    h({ position: 'absolute', top: 0, left: 0, width: W, height: H, backgroundImage: 'radial-gradient(circle at 12% 8%, #5b2be0aa 0%, #5b2be000 55%), radial-gradient(circle at 92% 100%, #e5091488 0%, #e5091400 55%)' }),
    h({ position: 'absolute', top: 56, left: 64, alignItems: 'center', gap: 16 }, img(cat, { width: 52, height: 52 }), t({ fontSize: 26, fontWeight: 600, color: '#f5f5f5' }, 'whatshouldwewatch.tv')),
    ...fan,
    h({ position: 'absolute', left: 64, bottom: 64, width: shown.length ? 560 : 1000, flexDirection: 'column', gap: 18 },
      t({ fontSize: 26, fontWeight: 600, color: 'rgba(245,245,245,0.7)', textTransform: 'uppercase', letterSpacing: 2 }, L ? 'Shared watchlist' : 'Together'),
      t({ fontSize: title.length > 22 ? 68 : 84, fontWeight: 500, lineHeight: 1, letterSpacing: -1.8, color: '#f5f5f5' }, title),
      t({ fontSize: 28, color: 'rgba(245,245,245,0.8)' }, line)));
  return new ImageResponse(el, { width: W, height: H, fonts: fonts() });
}

export default async function handler(req, res) {
  const u = new URL(req.url, BASE);
  const code = u.searchParams.get('join') || '';
  const L = code ? await listFor(code) : null;

  if (u.searchParams.get('img')) {
    const r = await image(L);
    res.setHeader('Content-Type', 'image/png');
    res.setHeader('Cache-Control', 'public, s-maxage=300, stale-while-revalidate=3600');
    res.status(200).send(Buffer.from(await r.arrayBuffer()));
    return;
  }

  const title = L ? `Join “${L.name}” on Whatshouldwewatch.tv` : 'Together | Whatshouldwewatch.tv';
  const desc = L ? `${L.members.length ? `${names(L.members)} ${L.members.length === 1 ? 'is' : 'are'}` : 'Friends are'} keeping a watchlist together. Tap to join.` : 'Shared watchlists for you and your friends.';
  const imgUrl = `${BASE}/api/together?img=1${L ? `&join=${encodeURIComponent(code)}` : ''}`;
  const og = [
    `<meta name="description" content="${esc(desc)}">`,
    '<meta property="og:type" content="website">',
    '<meta property="og:site_name" content="Whatshouldwewatch.tv">',
    `<meta property="og:title" content="${esc(title)}">`,
    `<meta property="og:description" content="${esc(desc)}">`,
    `<meta property="og:image" content="${esc(imgUrl)}">`,
    `<meta property="og:image:width" content="${W}"><meta property="og:image:height" content="${H}">`,
    '<meta name="twitter:card" content="summary_large_image">',
  ].join('\n');
  res.setHeader('Content-Type', 'text/html; charset=utf-8');
  res.setHeader('Cache-Control', 'public, s-maxage=300, stale-while-revalidate=3600');
  res.status(200).send(SHELL.replace('<!--OG-->', '\n' + og));
}
