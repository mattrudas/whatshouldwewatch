// /sitemap.xml -> home, the "See more" list pages, and a title page for everything in today's catalog.
const GENRES = ['Action', 'Comedy', 'Crime', 'Documentary', 'Drama', 'Family & Animation', 'Holiday', 'Horror', 'Reality & Game', 'Romance', 'Sci-Fi & Fantasy', 'Thriller'];
const xml = s => String(s).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');

export default async function handler(req, res) {
  const base = 'https://www.whatshouldwewatch.tv';
  const urls = [`${base}/`, `${base}/?list=top`, ...GENRES.map(g => `${base}/?list=${encodeURIComponent(g)}`)];
  try {
    const r = await fetch(`${base}/api/catalog`);
    const j = r.ok ? await r.json() : null;
    const seen = new Set();
    for (const [k, L] of Object.entries((j && j.services) || {})) for (const ty of ['movie', 'tv']) for (const x of L[ty] || []) {
      if (seen.has(x.id)) continue; seen.add(x.id);
      const q = new URLSearchParams({ t: x.t, ty: x.ty, s: k, ...(x.y ? { y: x.y } : {}), id: x.id });
      urls.push(`${base}/title?${q}`);
    }
  } catch (e) { /* fall back to the fixed pages */ }
  const day = new Date().toISOString().slice(0, 10);
  res.setHeader('Content-Type', 'application/xml; charset=utf-8');
  res.setHeader('Cache-Control', 'public, s-maxage=86400, stale-while-revalidate=86400');
  res.status(200).send(`<?xml version="1.0" encoding="UTF-8"?>\n<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">\n${urls.map(u => `<url><loc>${xml(u)}</loc><lastmod>${day}</lastmod></url>`).join('\n')}\n</urlset>\n`);
}
