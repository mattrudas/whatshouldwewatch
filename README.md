# Whatshouldwewatch.tv

The top movies and shows on every streaming service, in one place, with real posters and backdrops from TMDB.

```
index.html      the whole site (HTML, CSS and JS in one file)
api/tmdb.js     a small server function that looks up artwork on TMDB
api/home.js     serves the home page with today's chart rows already filled in (middleware.js routes "/" to it)
package.json    tells Vercel to use modern Node
```

No build step and no dependencies to install.

## How the images work

The page asks `/api/tmdb?title=…&type=movie|tv` for each title. That function searches TMDB with your token (kept secret on the server) and returns the poster and backdrop paths. The browser then loads the images straight from TMDB's image CDN (`image.tmdb.org`).

- Results are cached at Vercel's edge for a week, so each title is looked up roughly once a week no matter how many people visit.
- Images load lazily as you scroll. The featured slides and the trending row load right away.
- If TMDB has no match, or the API isn't reachable, the title keeps its genre-pattern cover, so nothing ever looks broken.

## Setup (about 10 minutes)

### 1. Get a TMDB token

1. Create a free account at https://www.themoviedb.org/signup
2. Go to **Settings → API** and request an API key (choose "Developer"; describe it as a personal, non-commercial site).
3. Copy the **API Read Access Token** (the long one that starts with `eyJ…`). That's the one this project uses, not the shorter "API Key".

### 2. Put the project on GitHub

Create a new repository (for example `whatshouldwewatch`) and upload these files to it. Keep the `api` folder as a folder.

### 3. Deploy on Vercel

1. In Vercel, click **Add New → Project** and import the repository.
2. Leave **Framework Preset** as "Other". There's no build command or output directory.
3. Under **Environment Variables**, add:
   - Name: `TMDB_TOKEN`
   - Value: the Read Access Token from step 1
4. Click **Deploy**.

If you add the variable after the first deploy, redeploy once so the function picks it up.

### 4. Connect the domain (optional)

Buy `whatshouldwewatch.tv` from any registrar (or through Vercel), then in the Vercel project go to **Settings → Domains**, add it, and follow the DNS instructions it shows.

### Running it locally

Install the Vercel CLI (`npm i -g vercel`), put `TMDB_TOKEN=…` in a `.env.local` file (see `.env.example`), and run `vercel dev`. Opening `index.html` directly from your computer also works, but without the API it shows the pattern covers instead of artwork.

## Fixing a wrong image

Some titles share a name with older ones ("From", "Dig", "Sunshine"). The page sends a release year for known look-alikes (the `YEAR` list in `index.html`). If a title still shows the wrong artwork:

1. Find the right title on themoviedb.org. Its address ends in something like `/tv/123456` or `/movie/987654`.
2. In `index.html`, add it to the `PIN` list:
   ```js
   const PIN={'Dig':'tv/123456'};
   ```

## Updating the charts

The chart data lives in `index.html` (`D` for each service's lists, `X`, `XM` and `XT` for the cross-service top 10s, `FEAT` for the featured slides (each slide's `w` is the short "when" line phones show in place of the blurb, like `Out Dec 10` or `New episodes Tuesdays`), and `G` for genres). Ask Claude to refresh it, or edit the lists by hand.

## TMDB terms

- The footer credits TMDB as their terms require. TMDB also asks sites to show their logo; download an approved one from https://www.themoviedb.org/about/logos-attribution and add it next to the credit.
- TMDB's free API is for **non-commercial** use. If the site ever runs ads, takes payment, or becomes part of a business, you'll need TMDB's commercial license first: https://www.themoviedb.org/api-terms-of-use

## Daily refresh

`/api/catalog` pulls the most popular titles on each service, movies now in theaters and this week's trending titles from TMDB. Vercel caches the result for 24 hours, and a daily cron job (`vercel.json`, 12:07 UTC) calls it each morning. The home page loads it on every visit and falls back to the hand-entered lists in `index.html` if it fails. Awards season and the hero slides are still edited by hand.

## New this week

`/this-week` (every service), `/this-week/<service>` (netflix, max, prime, disney, hulu, apple, para, peacock) and
`/this-week/<service>/<monday>` (the last 8 weeks) list what's new, day by day, rendered on the server for search.
Data comes from `/api/week-page?data=1` (see `api/_week.js` for what counts as new). The daily IndexNow cron
warms it and pings search engines with the pages from the sitemap.

**Each Monday:** write a 2–3 sentence intro in your own words in `data/this-week.json`, keyed by that Monday's date
and `all` or the service key. Weeks without one get a short generated intro.

Known gap: TMDB doesn't record when a service adds an older library movie, so those arrivals aren't listed.
Shows (new seasons and series) and new digital movie releases are.
