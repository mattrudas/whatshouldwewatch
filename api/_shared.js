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
  35: 'Comedy', 80: 'Crime', 99: 'Documentary', 10763: 'Talk & News',
  18: 'Drama', 36: 'Drama', 10402: 'Drama', 10770: 'Drama', 10766: 'Drama', 10768: 'Drama',
  16: 'Family & Animation', 10751: 'Family & Animation', 10762: 'Family & Animation',
  27: 'Horror', 10764: 'Reality & Game', 10767: 'Talk & News', 10749: 'Romance',
  878: 'Sci-Fi & Fantasy', 14: 'Sci-Fi & Fantasy', 10765: 'Sci-Fi & Fantasy',
  53: 'Thriller', 9648: 'Thriller',
};
// Holiday: a holiday word in the title, or an unmistakable one in the overview. Overviews alone used to count
// any "holiday" (British for vacation: Benidorm), "Santa" (Santa Monica: Private Practice, Three's Company) or
// "elves" (Disenchantment), which filled the TV Holiday row with shows that have nothing to do with Christmas.
const HOLIDAY_TITLE = /\b(christmas|xmas|santa|holiday|holidays|hanukkah|noel|north pole|mistletoe|grinch|elves|elf|yuletide|kwanzaa)\b/i;
const HOLIDAY_OV = /\b(christmas|xmas|hanukkah|chanukah|kwanzaa|yuletide|mistletoe|north pole|grinch|santa claus|holiday season|the holidays)\b/i;

export function genresOf(x) {
  const out = [];
  if (HOLIDAY_TITLE.test(x.title || x.name || '') || HOLIDAY_OV.test(x.overview || '')) out.push('Holiday');
  const ids = x.genre_ids || (x.genres || []).map(g => g.id);
  for (const id of ids) { const g = GENRE[id]; if (g && !out.includes(g)) out.push(g) }
  // Talk shows and news are often also tagged reality on TMDB; keep them out of the Reality row.
  // Shows tagged both that aren't in English are usually variety or dating shows (Single's Inferno),
  // so those stay Reality instead.
  if (out.includes('Talk & News') && out.includes('Reality & Game')) {
    out.splice(out.indexOf(x.original_language && x.original_language !== 'en' ? 'Talk & News' : 'Reality & Game'), 1);
  }
  const top = out.slice(0, 3);
  // Korean titles get a Korean tag on top of their genres, for the Korean row and list.
  // Kids' and animated titles (Super Wings, Pororo) stay out: the row is for K-dramas, films and reality.
  if (x.original_language === 'ko' && !ids.some(id => id === 16 || id === 10751 || id === 10762)) top.push('Korean');
  return top;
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

// A show's next episode, from a TMDB tv detail response: { s, e, date: 'YYYY-MM-DD' } or null.
export function nextEpisode(d) {
  const n = d && d.next_episode_to_air;
  if (!n || !n.air_date) return null;
  return { s: n.season_number, e: n.episode_number, date: n.air_date };
}
