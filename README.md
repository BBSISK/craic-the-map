# Craic the Map

A daily Irish map game. Five places a day, from easy cities to hard historic sites. Tap where you think each one is on a bare map of the island, score by distance, and play for your county in a league table.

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
| `SEASON_START` | 2026-12-01 | First day counted in the season table |
| `PORT` | 3000 | HTTP port |

## Layout

- `public/index.html` the whole game (one page, no build step)
- `public/counties.json` 32-county boundaries, built by `tools/geo.py`
- `api/server.js` static files plus a small league API (`/api/league`, `/api/player`, `/api/score`)
