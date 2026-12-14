// The home page is served by api/home.js, which fills in today's chart rows on the server.
// Runs only for "/". List views (/?list=…) skip it, since the page builds those itself.
export const config = { matcher: '/' };

export default function middleware(req) {
  const u = new URL(req.url);
  if (u.searchParams.has('list')) return;
  return new Response(null, { headers: { 'x-middleware-rewrite': new URL('/api/home' + u.search, u).toString() } });
}
