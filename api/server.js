// Craic the Map server: serves the game from /public and a small county-league API.
const http = require("http");
const fs = require("fs");
const path = require("path");
const { Pool } = require("pg");

const PORT = process.env.PORT || 3000;
const MIN_PLAYERS = parseInt(process.env.MIN_PLAYERS || "1", 10);
const SEASON_START = process.env.SEASON_START || "2026-12-01";
const PUB = path.join(__dirname, "..", "public");
const COUNTIES = ["Carlow","Dublin","Kildare","Kilkenny","Laois","Longford","Louth","Meath","Offaly","Westmeath","Wexford","Wicklow","Clare","Cork","Kerry","Limerick","Tipperary","Waterford","Galway","Leitrim","Mayo","Roscommon","Sligo","Antrim","Armagh","Cavan","Donegal","Down","Fermanagh","Londonderry","Monaghan","Tyrone"];

// Database is optional: without DATABASE_URL the league lives in memory and resets on restart.
const pool = process.env.DATABASE_URL ? new Pool({ connectionString: process.env.DATABASE_URL, ssl: process.env.PGSSL === "off" ? false : { rejectUnauthorized: false }, max: 3 }) : null;
const mem = { players: new Map(), scores: [] };

async function init() {
  if (!pool) { console.log("No DATABASE_URL: league stored in memory"); return; }
  await pool.query(`CREATE TABLE IF NOT EXISTS players (id uuid PRIMARY KEY, county text NOT NULL, created_at timestamptz NOT NULL DEFAULT now())`);
  await pool.query(`CREATE TABLE IF NOT EXISTS scores (player_id uuid NOT NULL REFERENCES players(id), day date NOT NULL, county text NOT NULL, score int NOT NULL CHECK (score BETWEEN 0 AND 1000), created_at timestamptz NOT NULL DEFAULT now(), PRIMARY KEY (player_id, day))`);
  await pool.query(`CREATE INDEX IF NOT EXISTS scores_day ON scores(day)`);
}

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const DAY = /^\d{4}-\d{2}-\d{2}$/;
function dayOk(d) { // allow yesterday..tomorrow relative to server UTC, to cover time zones
  if (!DAY.test(d)) return false;
  const t = Date.parse(d + "T00:00:00Z"), now = Date.now();
  return t >= now - 2 * 864e5 && t <= now + 864e5;
}

// tiny per-IP rate limit
const hits = new Map();
function limited(ip) {
  const now = Date.now(), h = (hits.get(ip) || []).filter(t => now - t < 60000);
  h.push(now); hits.set(ip, h);
  if (hits.size > 5000) hits.clear();
  return h.length > 60;
}

async function getPlayer(id) {
  if (!pool) return mem.players.get(id) || null;
  const r = await pool.query("SELECT county FROM players WHERE id=$1", [id]);
  return r.rows[0] || null;
}
async function hasScored(id) {
  if (!pool) return mem.scores.some(s => s.player === id);
  const r = await pool.query("SELECT 1 FROM scores WHERE player_id=$1 LIMIT 1", [id]);
  return r.rowCount > 0;
}
async function setPlayer(id, county) {
  // county can change only until the player's first score
  const p = await getPlayer(id);
  if (p && p.county !== county && await hasScored(id)) return { county: p.county, locked: true };
  if (!pool) mem.players.set(id, { county });
  else await pool.query("INSERT INTO players(id,county) VALUES($1,$2) ON CONFLICT (id) DO UPDATE SET county=EXCLUDED.county", [id, county]);
  return { county, locked: false };
}
async function addScore(id, day, score) {
  const p = await getPlayer(id);
  if (!p) return { ok: false, error: "pick a county first" };
  if (!pool) {
    if (!mem.scores.some(s => s.player === id && s.day === day)) mem.scores.push({ player: id, day, county: p.county, score });
  } else {
    await pool.query("INSERT INTO scores(player_id,day,county,score) VALUES($1,$2,$3,$4) ON CONFLICT DO NOTHING", [id, day, p.county, score]);
  }
  return { ok: true, county: p.county, locked: true };
}
async function dayTable(day) {
  if (!pool) {
    const by = {};
    mem.scores.filter(s => s.day === day).forEach(s => (by[s.county] = by[s.county] || []).push(s.score));
    return Object.entries(by).filter(([, v]) => v.length >= MIN_PLAYERS).map(([c, v]) => ({ c, n: v.length, avg: Math.round(v.reduce((a, b) => a + b, 0) / v.length) })).sort((a, b) => b.avg - a.avg || b.n - a.n);
  }
  const r = await pool.query("SELECT county c, count(*)::int n, round(avg(score))::int avg FROM scores WHERE day=$1 GROUP BY county HAVING count(*)>=$2 ORDER BY avg DESC, n DESC", [day, MIN_PLAYERS]);
  return r.rows;
}
async function seasonTable(upto) {
  if (!pool) {
    const days = [...new Set(mem.scores.map(s => s.day))].filter(d => d >= SEASON_START && d <= upto);
    const tot = {};
    for (const d of days) for (const r of await dayTable(d)) { tot[r.c] = tot[r.c] || { c: r.c, pts: 0, days: 0 }; tot[r.c].pts += r.avg; tot[r.c].days++; }
    const players = {}; mem.players.forEach(p => { players[p.county] = (players[p.county] || 0) + 1; });
    return Object.values(tot).map(r => ({ ...r, n: players[r.c] || 0 })).sort((a, b) => b.pts - a.pts);
  }
  const r = await pool.query(`
    WITH daily AS (SELECT county, day, round(avg(score))::int a FROM scores WHERE day >= $1 AND day <= $2 GROUP BY county, day HAVING count(*) >= $3)
    SELECT d.county c, sum(d.a)::int pts, count(*)::int days, (SELECT count(*)::int FROM players p WHERE p.county=d.county) n
    FROM daily d GROUP BY d.county ORDER BY pts DESC`, [SEASON_START, upto, MIN_PLAYERS]);
  return r.rows;
}

function send(res, code, obj) {
  res.writeHead(code, { "Content-Type": "application/json", "Cache-Control": "no-store" });
  res.end(JSON.stringify(obj));
}
function body(req) {
  return new Promise((resolve, reject) => {
    let s = ""; req.on("data", c => { s += c; if (s.length > 2000) { reject(new Error("too big")); req.destroy(); } });
    req.on("end", () => { try { resolve(JSON.parse(s || "{}")); } catch (e) { reject(e); } });
  });
}
const TYPES = { ".html": "text/html; charset=utf-8", ".json": "application/json", ".js": "text/javascript", ".css": "text/css", ".png": "image/png", ".svg": "image/svg+xml", ".ico": "image/x-icon", ".webmanifest": "application/manifest+json" };
function serveStatic(req, res) {
  let p = decodeURIComponent(new URL(req.url, "http://x").pathname);
  if (p === "/") p = "/index.html";
  const f = path.normalize(path.join(PUB, p));
  if (!f.startsWith(PUB)) { res.writeHead(403); return res.end(); }
  fs.readFile(f, (err, data) => {
    if (err) { res.writeHead(404, { "Content-Type": "text/plain" }); return res.end("Not found"); }
    const ext = path.extname(f);
    res.writeHead(200, { "Content-Type": TYPES[ext] || "application/octet-stream", "Cache-Control": ext === ".html" ? "no-cache" : "public, max-age=86400" });
    res.end(data);
  });
}

const server = http.createServer(async (req, res) => {
  const url = new URL(req.url, "http://x");
  if (!url.pathname.startsWith("/api/")) return serveStatic(req, res);
  const ip = (req.headers["x-forwarded-for"] || req.socket.remoteAddress || "").split(",")[0].trim();
  if (limited(ip)) return send(res, 429, { error: "slow down" });
  try {
    if (url.pathname === "/api/health") return send(res, 200, { ok: true, db: !!pool });
    if (req.method === "GET" && url.pathname === "/api/league") {
      const today = url.searchParams.get("day"), yest = url.searchParams.get("yday");
      if (!DAY.test(today || "") || !DAY.test(yest || "")) return send(res, 400, { error: "bad day" });
      const [t, y, s] = await Promise.all([dayTable(today), dayTable(yest), seasonTable(today)]);
      return send(res, 200, { today: t, yesterday: y, season: s, minPlayers: MIN_PLAYERS });
    }
    const m = url.pathname.match(/^\/api\/player\/([^/]+)$/);
    if (req.method === "GET" && m) {
      if (!UUID.test(m[1])) return send(res, 400, { error: "bad id" });
      const p = await getPlayer(m[1]);
      return send(res, 200, p ? { county: p.county, locked: await hasScored(m[1]) } : { county: null, locked: false });
    }
    if (req.method === "POST" && url.pathname === "/api/player") {
      const b = await body(req);
      if (!UUID.test(b.id || "") || !COUNTIES.includes(b.county)) return send(res, 400, { error: "bad input" });
      return send(res, 200, await setPlayer(b.id, b.county));
    }
    if (req.method === "POST" && url.pathname === "/api/score") {
      const b = await body(req);
      const sc = Number(b.score);
      if (!UUID.test(b.id || "") || !dayOk(b.day || "") || !Number.isInteger(sc) || sc < 0 || sc > 1000) return send(res, 400, { error: "bad input" });
      return send(res, 200, await addScore(b.id, b.day, sc));
    }
    send(res, 404, { error: "not found" });
  } catch (e) {
    console.error(e);
    send(res, 500, { error: "server error" });
  }
});

init().then(() => server.listen(PORT, () => console.log("Craic the Map on port " + PORT))).catch(e => { console.error("DB init failed", e); process.exit(1); });
