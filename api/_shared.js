// Shared TMDB helpers for the API routes (files starting with _ are not routes on Vercel).
export const API = 'https://api.themoviedb.org/3';

// Our service keys, TMDB watch-provider ids (US) and name fallbacks.
export const SERVICES = {
  netflix: [8, /^netflix$/i],
  max: [1899, /^(hbo )?max$/i],
  prime: [9, /^amazon prime video$/i],
  disney: [337, /^disney (plus|\+)$/i],
  hulu: [15, /^hulu$/i],
  apple: [350, /^apple tv\+?$/i],
  para: [531, /^paramount(\+| plus)/i],
  peacock: [386, /^peacock( premium)?/i],
};

// TMDB genre ids -> the site's genres.
export const GENRE = {
  28: 'Action', 12: 'Action', 10759: 'Action', 10752: 'Action', 37: 'Action',
  35: 'Comedy', 80: 'Crime', 99: 'Documentary', 10763: 'Documentary',
  18: 'Drama', 36: 'Drama', 10402: 'Drama', 10770: 'Drama', 10766: 'Drama', 10768: 'Drama',
  16: 'Family & Animation', 10751: 'Family & Animation', 10762: 'Family & Animation',
  27: 'Horror', 10764: 'Reality & Game', 10767: 'Reality & Game', 10749: 'Romance',
  878: 'Sci-Fi & Fantasy', 14: 'Sci-Fi & Fantasy', 10765: 'Sci-Fi & Fantasy',
  53: 'Thriller', 9648: 'Thriller',
};
const HOLIDAY = /\b(christmas|xmas|santa|holiday|holidays|hanukkah|noel|north pole|mistletoe|grinch|elves|elf)\b/i;
// TMDB has no sports genre, so sports titles are picked out by their title and synopsis, like Holiday.
const SPORTS = /\b(sports?|football|nfl|super bowl|quarterback|basketball|nba|wnba|baseball|mlb|world series|soccer|world cup|premier league|hockey|nhl|boxing|boxer|ufc|mma|wrestl(er|ers|ing)|tennis|golf(er|ers|ing)?|formula (1|one)|f1|nascar|olymp(ic|ics|ian|ians)|athletes?|skateboard(er|ers|ing)?|surf(er|ers|ing))\b/i;

export function genresOf(x) {
  const out = [];
  const text = `${x.title || x.name || ''} ${x.overview || ''}`;
  if (HOLIDAY.test(text)) out.push('Holiday');
  if (SPORTS.test(text)) out.push('Sports');
  const ids = x.genre_ids || (x.genres || []).map(g => g.id);
  for (const id of ids) { const g = GENRE[id]; if (g && !out.includes(g)) out.push(g) }
  return out.slice(0, 3);
}

export async function tmdb(path, token) {
  const r = await fetch(API + path, { headers: { Authorization: `Bearer ${token}`, accept: 'application/json' } });
  if (!r.ok) throw new Error(`TMDB ${r.status} ${path}`);
  return r.json();
}

// Resolve our service keys to the provider ids TMDB uses today.
export async function providerIds(token) {
  const [m, t] = await Promise.all([
    tmdb('/watch/providers/movie?watch_region=US&language=en-US', token),
    tmdb('/watch/providers/tv?watch_region=US&language=en-US', token),
  ]);
  const all = [...(m.results || []), ...(t.results || [])];
  const ids = {}, logos = {};
  for (const [k, [id, re]] of Object.entries(SERVICES)) {
    const hit = all.find(p => p.provider_id === id) || all.find(p => re.test(p.provider_name || ''));
    ids[k] = hit ? hit.provider_id : id;
    logos[k] = hit && hit.logo_path ? hit.logo_path : null;
  }
  return { ids, logos };
}
