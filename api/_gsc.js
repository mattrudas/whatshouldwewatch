// Google Search Console: resubmits /sitemap.xml once a day, so Google re-reads it soon after game pages and
// lastmod dates change. Google's only supported way to ask for a crawl from code (the Indexing API is for job
// posts and livestreams only, and "Request indexing" has no API).
// Needs a Google Cloud service account with the Search Console API turned on, added as an Owner of the property in
// Search Console (Settings → Users and permissions). Put its JSON key in GSC_SERVICE_ACCOUNT. Without it, this skips.
// GSC_SITE is the property as Search Console names it: "https://www.whatshouldwewatch.tv/" for a URL-prefix
// property (the default) or "sc-domain:whatshouldwewatch.tv" for a domain property.
import { createSign } from 'node:crypto';
import { BASE } from './_util.js';

const b64url = s => Buffer.from(s).toString('base64url');

// Trade the service account's key for a short-lived access token (a signed JWT, no SDK needed).
async function accessToken(sa) {
  const now = Math.floor(Date.now() / 1000);
  const claims = { iss: sa.client_email, scope: 'https://www.googleapis.com/auth/webmasters', aud: 'https://oauth2.googleapis.com/token', iat: now, exp: now + 3600 };
  const unsigned = `${b64url(JSON.stringify({ alg: 'RS256', typ: 'JWT' }))}.${b64url(JSON.stringify(claims))}`;
  const sig = createSign('RSA-SHA256').update(unsigned).sign(sa.private_key, 'base64url');
  const r = await fetch('https://oauth2.googleapis.com/token', {
    method: 'POST',
    headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
    body: new URLSearchParams({ grant_type: 'urn:ietf:params:oauth:grant-type:jwt-bearer', assertion: `${unsigned}.${sig}` })
  });
  const j = await r.json().catch(() => ({}));
  if (!r.ok || !j.access_token) throw new Error(`token ${r.status} ${j.error || ''}`.trim());
  return j.access_token;
}

// Returns { status } from Google (204 means accepted), { skipped } when not set up, or { error }.
export async function resubmitSitemap() {
  const raw = process.env.GSC_SERVICE_ACCOUNT;
  if (!raw) return { skipped: 'GSC_SERVICE_ACCOUNT not set' };
  try {
    const sa = JSON.parse(raw);
    const site = process.env.GSC_SITE || `${BASE}/`;
    const url = `https://www.googleapis.com/webmasters/v3/sites/${encodeURIComponent(site)}/sitemaps/${encodeURIComponent(`${BASE}/sitemap.xml`)}`;
    const r = await fetch(url, { method: 'PUT', headers: { Authorization: `Bearer ${await accessToken(sa)}` } });
    return r.ok ? { status: r.status } : { error: `${r.status} ${(await r.text()).slice(0, 200)}` };
  } catch (e) {
    return { error: String(e.message || e) };
  }
}
