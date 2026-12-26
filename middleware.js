// "/" is served by api/_home.js (through api/title.js), which fills in today's chart rows on the server.
// Needed because Vercel serves the static index.html before vercel.json rewrites are checked.
// The Top 50 and genre views (/?list=…) and search results (/?q=…) are left alone: the page builds those itself.
export const config = { matcher: '/' };

export default function middleware(req) {
  const u = new URL(req.url);
  if (u.searchParams.has('list') || u.searchParams.has('q')) return;
  const to = new URL('/api/title', u);
  u.searchParams.forEach((v, k) => to.searchParams.set(k, v));
  to.searchParams.set('page', 'home');
  return new Response(null, { headers: { 'x-middleware-rewrite': to.toString() } });
}
