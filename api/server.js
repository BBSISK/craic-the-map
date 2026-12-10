// Craic the Map server: serves the game from /public and a small county-league API.
const http = require("http");
const fs = require("fs");
const path = require("path");
const { Pool } = require("pg");
const crypto = require("crypto");

const PORT = process.env.PORT || 3000;
const MIN_PLAYERS = parseInt(process.env.MIN_PLAYERS || "1", 10);
const PUB = path.join(__dirname, "..", "public");
const COUNTIES = ["Carlow","Dublin","Kildare","Kilkenny","Laois","Longford","Louth","Meath","Offaly","Westmeath","Wexford","Wicklow","Clare","Cork","Kerry","Limerick","Tipperary","Waterford","Galway","Leitrim","Mayo","Roscommon","Sligo","Antrim","Armagh","Cavan","Donegal","Down","Fermanagh","Londonderry","Monaghan","Tyrone"];

// Database is optional: without DATABASE_URL the league lives in memory and resets on restart.
const pool = process.env.DATABASE_URL ? new Pool({ connectionString: process.env.DATABASE_URL, ssl: process.env.PGSSL === "off" ? false : { rejectUnauthorized: false }, max: 3 }) : null;
const mem = { players: new Map(), scores: [] };

async function init() {
  if (!pool) { console.log("No DATABASE_URL: league stored in memory"); }
  else {
    await pool.query(`CREATE TABLE IF NOT EXISTS players (id uuid PRIMARY KEY, county text NOT NULL, created_at timestamptz NOT NULL DEFAULT now())`);
    await pool.query(`CREATE TABLE IF NOT EXISTS scores (player_id uuid NOT NULL REFERENCES players(id), day date NOT NULL, county text NOT NULL, score int NOT NULL, created_at timestamptz NOT NULL DEFAULT now(), PRIMARY KEY (player_id, day))`);
    // v2: bonus round can lift a score to 1500; base = the five-round score out of 1000; seed = demo data
    await pool.query(`ALTER TABLE players ADD COLUMN IF NOT EXISTS seed boolean NOT NULL DEFAULT false`);
    await pool.query(`ALTER TABLE scores ADD COLUMN IF NOT EXISTS seed boolean NOT NULL DEFAULT false`);
    await pool.query(`ALTER TABLE scores ADD COLUMN IF NOT EXISTS base int`);
    await pool.query(`ALTER TABLE scores DROP CONSTRAINT IF EXISTS scores_score_check`);
    await pool.query(`ALTER TABLE scores DROP CONSTRAINT IF EXISTS scores_score_range`);
    await pool.query(`ALTER TABLE scores ADD CONSTRAINT scores_score_range CHECK (score BETWEEN 0 AND 1500)`);
    await pool.query(`CREATE INDEX IF NOT EXISTS scores_day ON scores(day)`);
  }
  await seedDemo();
}

// ---- Demo data: fake November 2026 league so the table isn't empty at launch.
// Every fake row has seed=true (and ids starting 5eed). SEED_DEMO=remove deletes it all; SEED_DEMO=off skips adding it.
const SEED_MODE = (process.env.SEED_DEMO || "on").toLowerCase();
function demoRows() {
  let s = 20261101;
  const r = () => (s = s * 16807 % 2147483647) / 2147483647;
  const gauss = () => { let u = 0; for (let i = 0; i < 6; i++) u += r(); return (u - 3) / Math.sqrt(0.5); };
  // [county, players, average skill]: rough population weighting, with some local heroes
  const plan = { Dublin: [34, 640], Antrim: [22, 625], Cork: [21, 655], Down: [14, 610], Galway: [13, 690], Kildare: [11, 630], Meath: [10, 645], Limerick: [9, 650], Londonderry: [9, 620], Tipperary: [8, 660], Armagh: [7, 615], Wexford: [7, 625], Donegal: [8, 670], Kerry: [8, 700], Tyrone: [8, 635], Wicklow: [7, 640], Louth: [6, 620], Mayo: [7, 685], Clare: [6, 675], Waterford: [6, 640], Kilkenny: [5, 650], Westmeath: [5, 630], Laois: [4, 615], Offaly: [4, 635], Cavan: [4, 625], Sligo: [4, 665], Roscommon: [3, 670], Fermanagh: [3, 645], Monaghan: [3, 620], Carlow: [3, 610], Longford: [3, 625], Leitrim: [2, 680] };
  const players = [], scores = [];
  let n = 0;
  for (const [county, [count, skill]] of Object.entries(plan)) {
    for (let i = 0; i < count; i++) {
      const id = "5eed" + (n++).toString(16).padStart(4, "0") + "-0000-4000-8000-" + Math.floor(r() * 2 ** 48).toString(16).padStart(12, "0");
      const me = skill + gauss() * 55, keen = 0.3 + r() * 0.6, gambler = r();
      players.push({ id, county });
      for (let d = 1; d <= 30; d++) {
        if (r() > keen) continue;
        const base = Math.max(0, Math.min(1000, Math.round(me + gauss() * 120)));
        if (base <= 550) continue; // same rule as real players: only over 55% counts
        let score = base;
        if (r() < gambler) { const close = Math.max(0, Math.min(100, 45 + gauss() * 30)); score = Math.min(1500, Math.round(base * (0.5 + close / 100))); }
        scores.push({ player: id, day: "2026-11-" + String(d).padStart(2, "0"), county, score, base });
      }
    }
  }
  return { players, scores };
}
async function seedDemo() {
  if (SEED_MODE === "remove") {
    if (pool) { await pool.query("DELETE FROM scores WHERE seed"); await pool.query("DELETE FROM players WHERE seed"); }
    console.log("Demo data removed");
    return;
  }
  if (SEED_MODE === "off") return;
  const { players, scores } = demoRows();
  if (!pool) {
    players.forEach(p => mem.players.set(p.id, { county: p.county, seed: true }));
    scores.forEach(x => mem.scores.push({ ...x, seed: true }));
  } else {
    const have = await pool.query("SELECT 1 FROM players WHERE seed LIMIT 1");
    if (have.rowCount) return;
    const c = await pool.connect();
    try {
      await c.query("BEGIN");
      await c.query("INSERT INTO players(id,county,seed) SELECT i,c,true FROM unnest($1::uuid[],$2::text[]) AS t(i,c)", [players.map(p => p.id), players.map(p => p.county)]);
      await c.query("INSERT INTO scores(player_id,day,county,score,base,seed) SELECT p,d,c,s,b,true FROM unnest($1::uuid[],$2::date[],$3::text[],$4::int[],$5::int[]) AS t(p,d,c,s,b)",
        [scores.map(x => x.player), scores.map(x => x.day), scores.map(x => x.county), scores.map(x => x.score), scores.map(x => x.base)]);
      await c.query("COMMIT");
    } catch (e) { await c.query("ROLLBACK"); throw e; } finally { c.release(); }
  }
  console.log(`Demo data: ${players.length} fake players, ${scores.length} November scores`);
}

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const DAY = /^\d{4}-\d{2}-\d{2}$/;
function dayOk(d) { // allow two days back to tomorrow relative to server UTC, to cover time zones
  if (!DAY.test(d)) return false;
  const t = Date.parse(d + "T00:00:00Z"), now = Date.now();
  return t >= now - 2 * 864e5 && t <= now + 864e5;
}
const iso = t => new Date(t).toISOString().slice(0, 10);
function ranges(day) { // day = the player's local date
  const t = Date.parse(day + "T00:00:00Z"), dow = (new Date(t).getUTCDay() + 6) % 7; // Monday = 0
  return { today: [day, day], wtd: [iso(t - dow * 864e5), day], mtd: [day.slice(0, 8) + "01", day], m3: [iso(t - 90 * 864e5), day] };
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
  // county can change only until the player's first counted score
  const p = await getPlayer(id);
  if (p && p.county !== county && await hasScored(id)) return { county: p.county, locked: true };
  if (!pool) mem.players.set(id, { county });
  else await pool.query("INSERT INTO players(id,county) VALUES($1,$2) ON CONFLICT (id) DO UPDATE SET county=EXCLUDED.county", [id, county]);
  return { county, locked: false };
}
// Play counting: one log line per visit and per finished daily game, read by the daily player report.
// The id is a one-way hash of the random browser id, so the log holds nothing personal.
const tag = id => crypto.createHash("sha256").update(id).digest("hex").slice(0, 12);
const THRESHOLD = 550; // only a five-round score over 55% goes into the league
async function addScore(id, day, score, base) {
  const p = await getPlayer(id);
  if (!p) return { ok: false, error: "pick a county first" };
  if (base <= THRESHOLD) return { ok: true, counted: false, county: p.county, locked: await hasScored(id) };
  if (!pool) {
    if (!mem.scores.some(s => s.player === id && s.day === day)) mem.scores.push({ player: id, day, county: p.county, score, base });
  } else {
    await pool.query("INSERT INTO scores(player_id,day,county,score,base) VALUES($1,$2,$3,$4,$5) ON CONFLICT DO NOTHING", [id, day, p.county, score, base]);
  }
  return { ok: true, counted: true, county: p.county, locked: true };
}
async function periodTable([from, to]) {
  if (!pool) {
    const by = {};
    mem.scores.filter(s => s.day >= from && s.day <= to).forEach(s => { const b = by[s.county] = by[s.county] || { sum: 0, games: 0, ps: new Set() }; b.sum += s.score; b.games++; b.ps.add(s.player); });
    return Object.entries(by).filter(([, b]) => b.ps.size >= MIN_PLAYERS).map(([c, b]) => ({ c, avg: Math.round(b.sum / b.games), games: b.games, players: b.ps.size })).sort((a, b) => b.avg - a.avg);
  }
  const r = await pool.query("SELECT county c, round(avg(score))::int avg, count(*)::int games, count(DISTINCT player_id)::int players FROM scores WHERE day BETWEEN $1 AND $2 GROUP BY county HAVING count(DISTINCT player_id) >= $3 ORDER BY avg DESC", [from, to, MIN_PLAYERS]);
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
const TYPES = { ".html": "text/html; charset=utf-8", ".json": "application/json", ".js": "text/javascript", ".jpg": "image/jpeg", ".webp": "image/webp", ".css": "text/css", ".png": "image/png", ".svg": "image/svg+xml", ".ico": "image/x-icon", ".webmanifest": "application/manifest+json" };
function serveStatic(req, res) {
  let p = decodeURIComponent(new URL(req.url, "http://x").pathname);
  if (p === "/spot") { res.writeHead(301, { Location: "/spot/" }); return res.end(); }
  if (p === "/focal") { res.writeHead(301, { Location: "/focal/" }); return res.end(); }
  if (p === "/gander") { res.writeHead(301, { Location: "/gander/" }); return res.end(); }
  if (p === "/meas") { res.writeHead(301, { Location: "/meas/" }); return res.end(); }
  if (p.endsWith("/")) p += "index.html";
  const f = path.normalize(path.join(PUB, p));
  if (!f.startsWith(PUB)) { res.writeHead(403); return res.end(); }
  fs.readFile(f, (err, data) => {
    if (err) { res.writeHead(404, { "Content-Type": "text/plain" }); return res.end("Not found"); }
    const ext = path.extname(f);
    res.writeHead(200, { "Content-Type": TYPES[ext] || "application/octet-stream", "Cache-Control": p.startsWith("/vendor/") || p === "/counties.json" ? "public, max-age=86400" : "no-cache" });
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
      const day = url.searchParams.get("day") || "";
      if (!DAY.test(day) || isNaN(Date.parse(day))) return send(res, 400, { error: "bad day" });
      const rg = ranges(day), keys = Object.keys(rg);
      const tabs = await Promise.all(keys.map(k => periodTable(rg[k])));
      return send(res, 200, { ranges: rg, tables: Object.fromEntries(keys.map((k, i) => [k, tabs[i]])), minPlayers: MIN_PLAYERS, threshold: THRESHOLD });
    }
    const m = url.pathname.match(/^\/api\/player\/([^/]+)$/);
    if (req.method === "GET" && m) {
      if (!UUID.test(m[1])) return send(res, 400, { error: "bad id" });
      console.log(`VISIT p=${tag(m[1])}`);
      const p = await getPlayer(m[1]);
      return send(res, 200, p ? { county: p.county, locked: await hasScored(m[1]) } : { county: null, locked: false });
    }
    if (req.method === "POST" && url.pathname === "/api/player") {
      const b = await body(req);
      if (!UUID.test(b.id || "") || !COUNTIES.includes(b.county)) return send(res, 400, { error: "bad input" });
      return send(res, 200, await setPlayer(b.id, b.county));
    }
    if (req.method === "POST" && url.pathname === "/api/play") {
      const b = await body(req);
      const base = Number(b.base);
      if (!UUID.test(b.id || "") || !dayOk(b.day || "") || !Number.isInteger(base) || base < 0 || base > 1000) return send(res, 400, { error: "bad input" });
      const c = COUNTIES.includes(b.county) ? b.county : "-";
      console.log(`PLAY p=${tag(b.id)} day=${b.day} base=${base} county=${c}`);
      return send(res, 200, { ok: true });
    }
    if (req.method === "POST" && url.pathname === "/api/score") {
      const b = await body(req);
      const sc = Number(b.score), base = Number(b.base);
      if (!UUID.test(b.id || "") || !dayOk(b.day || "") || !Number.isInteger(sc) || !Number.isInteger(base) || base < 0 || base > 1000 || sc < Math.floor(base * 0.5) - 1 || sc > Math.min(1500, Math.ceil(base * 1.5) + 1)) return send(res, 400, { error: "bad input" });
      return send(res, 200, await addScore(b.id, b.day, sc, base));
    }
    send(res, 404, { error: "not found" });
  } catch (e) {
    console.error(e);
    send(res, 500, { error: "server error" });
  }
});

init().then(() => server.listen(PORT, () => console.log("Craic the Map on port " + PORT))).catch(e => { console.error("DB init failed", e); process.exit(1); });
