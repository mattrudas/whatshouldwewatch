// Small helpers shared by the API routes (files starting with _ are not routes on Vercel).
// Kept free of imports so any route or helper file can use them.

// The site's own address: canonicals, sitemaps, structured data, and server-side fetches of our own API.
export const BASE = 'https://www.whatshouldwewatch.tv';

// TMDB's image CDN. Add a size and the image path: `${TMDB_IMG}w342${poster}`.
export const TMDB_IMG = 'https://image.tmdb.org/t/p/';

// "a", "a and b", "a, b and c" (no Oxford comma, matching the site's copy).
export const list = xs => xs.length <= 2 ? xs.join(' and ') : `${xs.slice(0, -1).join(', ')} and ${xs[xs.length - 1]}`;

// Shorten to n characters at a word boundary, with an ellipsis.
export const clip = (s, n) => s.length <= n ? s : s.slice(0, n - 1).replace(/\s+\S*$/, '') + '…';

// Run async jobs with a cap on how many are in flight (keeps us inside TMDB's rate limit).
export async function pool(jobs, limit) {
  const out = new Array(jobs.length); let i = 0;
  await Promise.all(Array.from({ length: limit }, async () => {
    while (i < jobs.length) { const n = i++; out[n] = await jobs[n]() }
  }));
  return out;
}
