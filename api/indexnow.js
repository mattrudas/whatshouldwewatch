// IndexNow: tells Bing (and Yandex, Seznam, Naver…) which pages are new or changed, so they crawl them right away.
// The daily cron sends the pages that change every day: home, the sports pages and each upcoming game.
// /api/indexnow?all=1 sends every URL in the sitemap (titles too), for a one-off full submit.
const KEY = 'a21481f551de1f3697ca0454a2ff5740';
const HOST = 'www.whatshouldwewatch.tv';

export default async function handler(req, res) {
  const base = `https://${HOST}`;
  // Also warms this week's "New this week" data, so the first visitor doesn't wait for TMDB.
  await fetch(`${base}/api/week-page?data=1`).catch(() => {});
  try {
    const sm = await fetch(`${base}/sitemap.xml`).then(r => r.text());
    let urls = [...sm.matchAll(/<loc>([^<]+)<\/loc>/g)].map(m => m[1].replace(/&amp;/g, '&'));
    if (!req.query.all) urls = urls.filter(u => !u.includes('/title?'));
    urls = urls.slice(0, 10000); // IndexNow's limit per request
    const r = await fetch('https://api.indexnow.org/indexnow', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json; charset=utf-8' },
      body: JSON.stringify({ host: HOST, key: KEY, keyLocation: `${base}/${KEY}.txt`, urlList: urls })
    });
    res.setHeader('Cache-Control', 'no-store');
    res.status(200).json({ submitted: urls.length, status: r.status });
  } catch (e) {
    res.status(500).json({ error: String(e) });
  }
}
