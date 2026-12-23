# Whatshouldwewatch.tv

Where to watch movies, shows and live sports on US streaming services: the top 10 on every service, a page per
title, game and team saying where it streams, and an account for saving services, a watchlist and ratings.

Plain JavaScript on Vercel. **No build step, no framework, no npm dependencies.** Pages are HTML strings rendered by
serverless functions in `api/`, plus a few static pages and browser scripts at the root.

## Map of the code

```
index.html          Home page (Movies / TV / Sports tabs): HTML, CSS and the page's JS in one file.
title-shell.html    Template for title pages; api/title.js fills it in on the server.
watchlist.html      /watchlist (signed-in users' saved titles).
privacy.html        /privacy

auth.js             Google sign-in (Supabase), the account menu, saved services. Every page.
library.js          Watchlist and ratings buttons and card menus. Every page with title cards.
nav.js              Page-to-page loading bar and link prefetching.
carousel.js         Previous/Next arrows on horizontal strips (mouse and trackpad only).
timer.js            The browse timer ("pick for me when time runs out").
coach.js            First-visit tooltips on the home page.

api/                Serverless functions. Files starting with _ are shared helpers, not routes.
  title.js          /title?id=movie/123  and also "/" (see "Gotchas")
  _home.js          Server-renders the home page's chart rows (used by title.js).
  sports-page.js    /sports, /sports/<sport>
  game.js           /game/<slug>
  team-page.js      /team/<league>/<team>
  week-page.js      /this-week…, and also /holiday-movies… (see "Gotchas")
  _holiday.js       Holiday movie pages (used by week-page.js).
  sitemap.js        /sitemap.xml
  catalog.js        Daily TMDB pull: the most popular titles on each service (JSON, cached 24h).
  sports.js         Live and upcoming games and team lists (JSON, used by the home Sports tab).
  tmdb.js           Artwork and details lookups for the browser (keeps the TMDB token server-side).
  similar.js        "Something like X" search.
  config.js         Public Supabase settings for the browser.
  indexnow.js       Daily ping to Bing and others with changed URLs.

  _layout.js        page(): the shared HTML shell (head, nav, footer, styles) for server-rendered pages,
                    plus esc(), game cards and time formatting.
  _util.js          BASE (site address), TMDB_IMG, list(), clip(), pool().
  _shared.js        TMDB helpers: service ids, genre mapping, tmdb() fetch.
  _sports.js        ESPN scoreboards -> games, and which services carry each network.
  _teams.js         ESPN team lists, team schedules, local TV and how to stream local games.
  _week.js          What counts as "new this week" on each service.

middleware.js       Sends "/" to the server-rendered home page.
vercel.json         Routes (rewrites), cron jobs, function settings.
data/this-week.json Hand-written Monday intros for the New this week pages.
supabase/schema.sql Database tables and row-level security (run once in Supabase).
docs/               Setup guides (Google sign-in).
scripts/check.mjs   `npm run check`, see below.
```

## How a page is served

1. `vercel.json` rewrites the public address to a function, for example `/team/nba/los-angeles-lakers` to
   `/api/team-page?lg=nba&team=los-angeles-lakers`.
2. The function fetches what it needs (TMDB, ESPN, or our own cached `/api/catalog`), builds the body as an HTML
   string, and returns `page({ title, desc, canon, ld, body })` from `_layout.js`. That adds the shared head,
   nav, footer, styles, canonical tag and JSON-LD structured data.
3. A `Cache-Control` header (`s-maxage`) lets Vercel's edge cache the page, so most visitors never run the
   function. Each route picks its own lifetime: about a minute for live games, a day for title pages.

Pages are rendered on the server so that search engines and link previews see real content. Browser scripts add
filters, sign-in and the watchlist on top.

## Data sources

- **TMDB** for titles, artwork and where-to-watch (US). Needs `TMDB_TOKEN`. Free use is non-commercial only; ads,
  affiliate revenue or payments need TMDB's commercial license first.
- **ESPN's public scoreboard and team APIs** for games, teams, logos and broadcast networks. No key. Which
  streaming service carries which network is mapped by hand in `_sports.js`.
- **Supabase** for accounts (Google sign-in), saved services and the watchlist. Row-level security means the
  browser's public key can only read and write the signed-in user's own rows.

## Environment variables (Vercel → Settings → Environment Variables)

| Name | What it's for |
| --- | --- |
| `TMDB_TOKEN` | TMDB API Read Access Token (the long `eyJ…` one) |
| `SUPABASE_URL`, `SUPABASE_ANON_KEY` | Sign-in. Without them, sign-in stays switched off. |
| `GSC_SERVICE_ACCOUNT` | Optional. A Google service account's JSON key, for the daily sitemap resubmit to Search Console. See `api/_gsc.js`. |
| `GSC_SITE` | Optional. The Search Console property, if it isn't `https://www.whatshouldwewatch.tv/` (e.g. `sc-domain:whatshouldwewatch.tv`). |

## Scheduled jobs (vercel.json)

- `/api/catalog` daily at 12:07 UTC: refreshes the service charts.
- `/api/indexnow` daily at 13:37 UTC: warms the New this week data and tells Bing about changed pages, and resubmits the sitemap to Google Search Console (when `GSC_SERVICE_ACCOUNT` is set).

## Working on it

- **Run locally:** `npm i -g vercel`, put the variables in `.env.local` (see `.env.example`), then `vercel dev`.
- **Before pushing:** `npm run check`. It confirms every browser script parses and every API module loads with
  its imports resolved. It needs no network access or keys.
- **Shipping:** branch → pull request → Vercel builds a preview for the branch → squash-merge to `main` →
  production deploys automatically.
- **Style:** match the surrounding code. Functions are small and dense, comments explain *why* in plain English,
  and copy follows the site's tone (sentence case, no Oxford comma).

## Gotchas

- **Function limit.** The code keeps to the 12 functions per deployment that Vercel's Hobby plan allows (all 12 are used), so some routes share one:
  the home page renders through `title.js` (`?page=home`), and the holiday pages through `week-page.js`
  (`?list=holiday`). Shared code goes in `_`-prefixed files, which don't count.
- **"/" goes through middleware.** Vercel serves the static `index.html` before checking rewrites, so
  `middleware.js` sends "/" to `title.js`, which returns `index.html` with today's charts filled in. List views
  (`/?list=…`) skip this and are built in the browser.
- **The team rows exist twice.** The "<league> team streaming schedules" section is built on the server in
  `sports-page.js` (for /sports) and again in the browser in `index.html` (for the home page's Sports tab).
  Change both.
- **Hand-edited data in `index.html`:** the hero slides (`FEAT`), awards season, and fallback chart lists used
  when `/api/catalog` fails.
- **Look-alike titles:** some titles share a name with older ones ("From", "Dig"). Add a release year to the
  `YEAR` list or pin the exact TMDB id in `PIN` (both in `index.html`).
- **TMDB attribution:** the footer credits TMDB, as their terms require.

## Weekly upkeep

- **Monday:** refresh the hero slides and box office in `index.html`, and write the New this week intro in
  `data/this-week.json` (keyed by that Monday's date, then `all` or a service key). Weeks without one get a
  generated intro.
- Known gap: TMDB doesn't record when a service adds an older library movie, so those don't appear in
  New this week. New seasons, new series and new digital movie releases do.
