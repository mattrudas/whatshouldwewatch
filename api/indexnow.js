// IndexNow: tells Bing (and Yandex, Seznam, Naver…) which pages are new or changed, so they crawl them right away.
// The daily cron sends the pages that change every day: home, the sports pages and each upcoming game.
// /api/indexnow?all=1 sends every URL in the sitemap (titles too), for a one-off full submit.
// When the daily cron runs it, it also resubmits the sitemap to Google Search Console (see _gsc.js).
import { snapshot } from './_arrivals.js';
import { resubmitSitemap } from './_gsc.js';
import { KEYS } from './_week.js';

const KEY = 'a21481f551de1f3697ca0454a2ff5740';
const HOST = 'www.whatshouldwewatch.tv';

export default async function handler(req, res) {
  const base = `https://${HOST}`;
  const secret = process.env.CRON_SECRET, auth = req.headers.authorization || '';
  const fromCron = secret ? auth === `Bearer ${secret}` : /vercel-cron/i.test(req.headers['user-agent'] || '');
  // /api/indexnow?arrivals=1 (its own daily cron): walk each service's catalog and record new arrivals.
  // Only Vercel's cron may run it (it's a few thousand TMDB requests).
  if (req.query.arrivals) {
    res.setHeader('Cache-Control', 'no-store');
    if (!fromCron) return res.status(401).json({ error: 'Cron only' });
    const only = String(req.query.svc || '').split(',').filter(k => KEYS.includes(k));
    try { return res.status(200).json(await snapshot(process.env.TMDB_TOKEN, only.length ? only : KEYS)) }
    catch (e) { return res.status(500).json({ error: String(e) }) }
  }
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
    // Google: only from the cron, so a visitor hitting this URL can't use up the Search Console API quota.
    const google = fromCron ? await resubmitSitemap() : { skipped: 'not the cron' };
    res.setHeader('Cache-Control', 'no-store');
    res.status(200).json({ submitted: urls.length, status: r.status, google });
  } catch (e) {
    res.status(500).json({ error: String(e) });
  }
}
