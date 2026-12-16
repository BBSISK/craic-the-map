# Craic the Map

A daily Irish map game. Five places a day, from easy cities to hard historic sites, plus an optional bonus round. Tap where you think each one is on a satellite map of the island, score by distance, and play for your county in a league table.

## Run locally

```
npm install
npm start          # http://localhost:3000, keeps league data in memory
```

Set `DATABASE_URL` to a Postgres connection string to keep league data. Tables are created on start.

| Variable | Default | What it does |
|---|---|---|
| `DATABASE_URL` | none (memory) | Postgres for the county league |
| `MIN_PLAYERS` | 1 | Players a county needs before it shows in a daily table |
| `SEED_DEMO` | on | `on` adds fake November 2026 league data (once), `off` skips it, `remove` deletes it |
| `PORT` | 3000 | HTTP port |

## Daily places

Each daily game is five places (one per level, 1 easy to 5 hard) plus one bonus place. There are 40 places per level and 50 bonus places (cities, towns, historic sites and monuments, landscapes, lakes, GAA grounds, lighthouses and motorway service areas), and `public/schedule.js` deals them least-recently-used so no place comes back within 36 days. The window is worked out per day from the places live that day, so games before an addition don't change. Games 1 to 3 are kept exactly as they were played.

The 120 places added in December 2026 start on game #14 (14 Dec 2026). Their coordinates were checked against Wikipedia and OpenStreetMap; the Irish names and meanings still want a check against logainm.ie.

Run `npm test` after editing places. It checks every place sits in its stated county, that no place repeats within the window over the next two years, and prints the next 7 days. To add places later without changing games already played, give each new place a start day (the game number from which it may appear) as an extra last field.

## League rules

- A daily game counts for the player's county only when the five main rounds score over 550 (55%).
- The bonus round multiplies the score by x0.5 to x1.5 depending on closeness (break-even about 75 km), so it can cost points, so league scores run up to 1,500.
- Tables: today, week to date (from Monday), month to date and the last 3 months. A county's figure is the average of its counted games.

## Demo data

Fake players have `seed = true` in both tables and ids starting `5eed`. To remove them, set `SEED_DEMO=remove` on Render and redeploy, or run:

```sql
DELETE FROM scores WHERE seed; DELETE FROM players WHERE seed;
```

## Map imagery

Satellite tiles are Sentinel-2 cloudless 2020 by EOX IT Services GmbH (contains modified Copernicus Sentinel data 2020), licensed CC BY-NC-SA 4.0, which suits a non-commercial hobby game. MapLibre GL JS is bundled in `public/vendor`.

## Layout

- `public/index.html` page and styles; `public/app.js` game logic; `public/places.js` places, Irish names, name meanings and facts; `public/schedule.js` which places each day uses
- `tools/check-schedule.js` schedule and place checks (`npm test`)
- `public/counties.json` 32-county boundaries, built by `tools/geo.py`
- `api/server.js` static files plus a small league API (`/api/league`, `/api/player`, `/api/score`)

## Have a Gander (/gander/)

A daily landmark game. A photo of a famous world landmark sits under a 4×4 grid of tiles and one random tile lifts every 5 seconds. Name it early for more points (full value with one tile showing, a sixteenth less per extra tile; a wrong guess lifts a tile; three misses ends the round). Five a day, one per level, worth 100 to 300 points.

- Landmarks, alternate names, facts and photo credits: `public/gander/landmarks.js` (30 landmarks, 6 per level, so the daily set repeats every 6 days for now).
- Photos are Wikimedia Commons images resized to 1280 px, saved as `public/gander/photos/g01.jpg` … `g30.jpg` so file names don't give the answer away. Download them with `sh tools/gander-photos.sh` from the repo root. Each photographer and licence is shown after the round and on the final screen.

## Add to Home Screen (installable app)

The whole suite installs as one app, "Craic the Map", which opens on Craic the Map. Long-pressing the icon on Android shows shortcuts to the other six games.

- `public/manifest.webmanifest` name, colours, icons and the six game shortcuts. Every game page links it.
- `public/icons/` drawn by `python3 tools/make-icons.py` (the island from `counties.json`, with a pin).
- `public/sw.js` service worker. `/api/` is never cached, pages and scripts are network-first (so online players always get today's puzzles and code, and cached copies are only used with no signal), and photos, fonts and the map library are stale-while-revalidate. Bump `VERSION` to clear old caches.
- `public/pwa.js` registers the service worker and adds a small "Add to Home Screen" line to the suite's "Fancy another one?" pop-up, at most once a day. Android Chrome gets the browser's install prompt; iPhone Safari and Firefox get a one-line how-to. It never shows inside the installed app, and ✕ hides it for 30 days.

## Progress codes (/progress/)

Every game keeps its progress in the browser's localStorage, so a new phone, another browser, a cleared browser, or a Home Screen widget that opens its own web view all start from scratch. `/progress/` gives the player an 8-character code (like `XJQ9-ZKX7`) that stores a copy of all the games' saved data, including the league player id, in the `progress_backups` table.

- `public/progress.js` (on every game page) keeps the backup up to date once a code exists: when a page opens (at most every 10 minutes), 3 seconds after each finished game, and when the page is hidden (at most once a minute).
- Restoring replaces the browser's game data with the saved copy and keeps the code, so the backup carries on from the new device. `/progress/?code=XXXX-XXXX` fills in the box.
- API: `POST /api/progress {code?, data}` saves (a new code without `code`), `POST /api/progress/restore {code}` fetches. Backups are capped at 256 KB, and wrong codes are limited to 10 an hour per IP.
- Links: the suite pop-up (until the player has a code), Cúpla Focal's ladder sheet and Craic the Map's stats.
