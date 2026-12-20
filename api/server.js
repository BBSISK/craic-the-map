// Craic the Map server: serves the game suite from /public plus county-league, county-accolade and family-league APIs.
const http = require("http");
const fs = require("fs");
const path = require("path");
const { Pool } = require("pg");
const crypto = require("crypto");

const PORT = process.env.PORT || 3000;
const MIN_PLAYERS = parseInt(process.env.MIN_PLAYERS || "1", 10);
const MIN_ACCOLADE_PLAYERS = 3; // minimum real players in a county for "Best in County"
const PUB = path.join(__dirname, "..", "public");
const COUNTIES = ["Carlow","Dublin","Kildare","Kilkenny","Laois","Longford","Louth","Meath","Offaly","Westmeath","Wexford","Wicklow","Clare","Cork","Kerry","Limerick","Tipperary","Waterford","Galway","Leitrim","Mayo","Roscommon","Sligo","Antrim","Armagh","Cavan","Donegal","Down","Fermanagh","Londonderry","Monaghan","Tyrone"];
const GAMES = ["craic", "meas", "focal", "gander", "spot", "penned", "ceathrar", "snap"];
const GAME_MAX = { craic: 1500, meas: 1300, focal: 1000, gander: 1000, spot: 1000, penned: 1000, ceathrar: 1000, snap: 1500 };
const cName = c => c === "Londonderry" ? "Derry" : c;

// Database is optional: without DATABASE_URL the league lives in memory and resets on restart.
const pool = process.env.DATABASE_URL ? new Pool({ connectionString: process.env.DATABASE_URL, ssl: process.env.PGSSL === "off" ? false : { rejectUnauthorized: false }, max: 4 }) : null;
const mem = { players: new Map(), scores: [], leagues: new Map(), sprints: new Map(), members: new Map(), backups: new Map() };

async function init() {
  if (!pool) { console.log("No DATABASE_URL: league stored in memory"); }
  else {
    await pool.query(`CREATE TABLE IF NOT EXISTS players (id uuid PRIMARY KEY, county text, name text, created_at timestamptz NOT NULL DEFAULT now())`);
    await pool.query(`CREATE TABLE IF NOT EXISTS scores (player_id uuid NOT NULL REFERENCES players(id), game text NOT NULL DEFAULT 'craic', day date NOT NULL, county text, score int NOT NULL, created_at timestamptz NOT NULL DEFAULT now(), PRIMARY KEY (player_id, game, day))`);
    // v2/v3 idempotent migrations for existing databases
    await pool.query(`ALTER TABLE players ALTER COLUMN county DROP NOT NULL`);
    await pool.query(`ALTER TABLE players ADD COLUMN IF NOT EXISTS name text`);
    await pool.query(`ALTER TABLE players ADD COLUMN IF NOT EXISTS seed boolean NOT NULL DEFAULT false`);
    await pool.query(`ALTER TABLE scores ALTER COLUMN county DROP NOT NULL`);
    await pool.query(`ALTER TABLE scores ADD COLUMN IF NOT EXISTS game text NOT NULL DEFAULT 'craic'`);
    await pool.query(`ALTER TABLE scores ADD COLUMN IF NOT EXISTS county_counted boolean NOT NULL DEFAULT true`);
    await pool.query(`ALTER TABLE scores ADD COLUMN IF NOT EXISTS seed boolean NOT NULL DEFAULT false`);
    await pool.query(`ALTER TABLE scores ADD COLUMN IF NOT EXISTS base int`);
    await pool.query(`ALTER TABLE scores DROP CONSTRAINT IF EXISTS scores_score_check`);
    await pool.query(`ALTER TABLE scores DROP CONSTRAINT IF EXISTS scores_score_range`);
    await pool.query(`ALTER TABLE scores ADD CONSTRAINT scores_score_range CHECK (score BETWEEN 0 AND 1500)`);
    await pool.query(`DO $$
      DECLARE pk_name text; pk_cols int;
      BEGIN
        SELECT c.conname, array_length(c.conkey, 1) INTO pk_name, pk_cols
        FROM pg_constraint c WHERE c.conrelid = 'scores'::regclass AND c.contype = 'p';
        IF pk_name IS NOT NULL AND pk_cols < 3 THEN
          EXECUTE 'ALTER TABLE scores DROP CONSTRAINT ' || quote_ident(pk_name);
          ALTER TABLE scores ADD PRIMARY KEY (player_id, game, day);
        END IF;
      END $$`);
    await pool.query(`CREATE INDEX IF NOT EXISTS scores_day ON scores(day)`);
    await pool.query(`CREATE INDEX IF NOT EXISTS scores_game_day ON scores(game, day)`);
    // Family leagues
    await pool.query(`CREATE TABLE IF NOT EXISTS leagues (
      id uuid PRIMARY KEY,
      code text UNIQUE NOT NULL,
      name text NOT NULL,
      game text NOT NULL DEFAULT 'craic',
      creator_id uuid NOT NULL REFERENCES players(id),
      created_at timestamptz NOT NULL DEFAULT now()
    )`);
    await pool.query(`CREATE TABLE IF NOT EXISTS league_sprints (
      id uuid PRIMARY KEY,
      league_id uuid NOT NULL REFERENCES leagues(id) ON DELETE CASCADE,
      sprint_no int NOT NULL,
      start_day date NOT NULL,
      end_day date NOT NULL,
      best_n int NOT NULL,
      created_at timestamptz NOT NULL DEFAULT now(),
      UNIQUE (league_id, sprint_no)
    )`);
    await pool.query(`CREATE TABLE IF NOT EXISTS league_members (
      league_id uuid NOT NULL REFERENCES leagues(id) ON DELETE CASCADE,
      player_id uuid NOT NULL REFERENCES players(id),
      display_name text NOT NULL,
      joined_at timestamptz NOT NULL DEFAULT now(),
      PRIMARY KEY (league_id, player_id)
    )`);
    await pool.query(`CREATE INDEX IF NOT EXISTS league_members_player ON league_members(player_id)`);
    // Progress backups: a copy of a player's saved game progress, found again by a short code
    await pool.query(`CREATE TABLE IF NOT EXISTS progress_backups (
      code text PRIMARY KEY,
      data text NOT NULL,
      created_at timestamptz NOT NULL DEFAULT now(),
      updated_at timestamptz NOT NULL DEFAULT now(),
      restored_at timestamptz
    )`);
  }
  await seedDemo();
}

// ---- Demo data: fake November 2026 league (Craic the Map only) so the table isn't empty at launch.
// Every fake row has seed=true (and ids starting 5eed). SEED_DEMO=remove deletes it all; SEED_DEMO=off skips adding it.
const SEED_MODE = (process.env.SEED_DEMO || "on").toLowerCase();
function demoRows() {
  let s = 20261101;
  const r = () => (s = s * 16807 % 2147483647) / 2147483647;
  const gauss = () => { let u = 0; for (let i = 0; i < 6; i++) u += r(); return (u - 3) / Math.sqrt(0.5); };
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
        if (base <= 550) continue;
        let score = base;
        if (r() < gambler) { const close = Math.max(0, Math.min(100, 45 + gauss() * 30)); score = Math.min(1500, Math.round(base * (0.5 + close / 100))); }
        scores.push({ player: id, game: "craic", day: "2026-11-" + String(d).padStart(2, "0"), county, score, base, county_counted: true });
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
    players.forEach(p => mem.players.set(p.id, { county: p.county, name: null, seed: true }));
    scores.forEach(x => mem.scores.push({ ...x, seed: true }));
  } else {
    const have = await pool.query("SELECT 1 FROM players WHERE seed LIMIT 1");
    if (have.rowCount) return;
    const c = await pool.connect();
    try {
      await c.query("BEGIN");
      await c.query("INSERT INTO players(id,county,seed) SELECT i,c,true FROM unnest($1::uuid[],$2::text[]) AS t(i,c)", [players.map(p => p.id), players.map(p => p.county)]);
      await c.query("INSERT INTO scores(player_id,game,day,county,score,base,county_counted,seed) SELECT p,'craic',d,c,s,b,true,true FROM unnest($1::uuid[],$2::date[],$3::text[],$4::int[],$5::int[]) AS t(p,d,c,s,b)",
        [scores.map(x => x.player), scores.map(x => x.day), scores.map(x => x.county), scores.map(x => x.score), scores.map(x => x.base)]);
      await c.query("COMMIT");
    } catch (e) { await c.query("ROLLBACK"); throw e; } finally { c.release(); }
  }
  console.log(`Demo data: ${players.length} fake players, ${scores.length} November scores`);
}

/* ---------- helpers ---------- */
const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const DAY = /^\d{4}-\d{2}-\d{2}$/;
const CODE_ALPHA = "ABCDEFGHJKMNPQRSTUVWXYZ23456789";
const CODE_RE = /^[A-Z2-9]{6}$/;
function dayOk(d) {
  if (!DAY.test(d)) return false;
  const t = Date.parse(d + "T00:00:00Z"), now = Date.now();
  return !isNaN(t) && t >= now - 2 * 864e5 && t <= now + 864e5;
}
function startDayOk(d) {
  if (!DAY.test(d)) return false;
  const t = Date.parse(d + "T00:00:00Z"), now = Date.now();
  return !isNaN(t) && t >= now - 2 * 864e5 && t <= now + 8 * 864e5;
}
const iso = t => new Date(t).toISOString().slice(0, 10);
const addDays = (d, n) => iso(Date.parse(d + "T00:00:00Z") + n * 864e5);
const daysBetween = (a, b) => Math.round((Date.parse(b + "T00:00:00Z") - Date.parse(a + "T00:00:00Z")) / 864e5);
const dayStr = v => v instanceof Date ? v.toISOString().slice(0, 10) : String(v).slice(0, 10);
function ranges(day) {
  const t = Date.parse(day + "T00:00:00Z"), dow = (new Date(t).getUTCDay() + 6) % 7; // Monday = 0
  return { today: [day, day], wtd: [iso(t - dow * 864e5), day], mtd: [day.slice(0, 8) + "01", day], m3: [iso(t - 90 * 864e5), day] };
}
function genCode() {
  const b = crypto.randomBytes(6);
  let out = "";
  for (let i = 0; i < 6; i++) out += CODE_ALPHA[b[i] % CODE_ALPHA.length];
  return out;
}
function cleanText(s, min, max) {
  const t = String(s || "").replace(/\s+/g, " ").trim();
  return t.length >= min && t.length <= max ? t : null;
}
function ordinal(n) { const s = ["th", "st", "nd", "rd"], v = n % 100; return n + (s[(v - 20) % 10] || s[v] || s[0]); }
function gameParam(v) { const g = (v || "craic").toLowerCase(); return GAMES.includes(g) ? g : null; }

// per-IP rate limit (generous enough for a family on shared home Wi-Fi)
const hits = new Map();
function limited(ip) {
  const now = Date.now(), h = (hits.get(ip) || []).filter(t => now - t < 60000);
  h.push(now); hits.set(ip, h);
  if (hits.size > 5000) hits.clear();
  return h.length > 240;
}

/* ---------- progress backups ---------- */
const BACKUP_MAX = 256 * 1024;
const BACKUP_KEY = /^[a-z0-9._-]{1,40}$/i;
// "ABCD-2345", "abcd2345" and "ABCD 2345" all mean the same code
const normCode = c => { const t = String(c || "").toUpperCase().replace(/[\s-]/g, ""); return /^[A-Z2-9]{8}$/.test(t) && [...t].every(ch => CODE_ALPHA.includes(ch)) ? t : null; };
const newBackupCode = () => Array.from(crypto.randomBytes(8), x => CODE_ALPHA[x % CODE_ALPHA.length]).join("");
function cleanBackup(d) {
  if (!d || typeof d !== "object" || Array.isArray(d)) return null;
  const keys = Object.keys(d);
  if (!keys.length || keys.length > 40) return null;
  for (const k of keys) if (!BACKUP_KEY.test(k) || typeof d[k] !== "string") return null;
  const txt = JSON.stringify(d);
  return txt.length <= BACKUP_MAX ? txt : null;
}
async function saveBackup(code, txt, create) {
  if (!pool) {
    if (create ? mem.backups.has(code) : !mem.backups.has(code)) return false;
    mem.backups.set(code, { data: txt, updated_at: new Date().toISOString() });
    return true;
  }
  const r = create
    ? await pool.query("INSERT INTO progress_backups(code,data) VALUES($1,$2) ON CONFLICT DO NOTHING", [code, txt])
    : await pool.query("UPDATE progress_backups SET data=$2, updated_at=now() WHERE code=$1", [code, txt]);
  return r.rowCount === 1;
}
async function loadBackup(code) {
  if (!pool) return mem.backups.get(code) || null;
  const r = await pool.query("UPDATE progress_backups SET restored_at=now() WHERE code=$1 RETURNING data, updated_at", [code]);
  return r.rows[0] || null;
}
// at most 10 wrong codes per IP an hour
const restoreFails = new Map();
const restoreLimited = ip => (restoreFails.get(ip) || []).filter(t => Date.now() - t < 36e5).length >= 10;
function restoreFail(ip) { const a = (restoreFails.get(ip) || []).filter(t => Date.now() - t < 36e5); a.push(Date.now()); restoreFails.set(ip, a); if (restoreFails.size > 5000) restoreFails.clear(); }

/* ---------- players & scores ---------- */
const tag = id => crypto.createHash("sha256").update(id).digest("hex").slice(0, 12);
const THRESHOLD = 550;

async function getPlayer(id) {
  if (!pool) return mem.players.get(id) || null;
  const r = await pool.query("SELECT county, name FROM players WHERE id=$1", [id]);
  return r.rows[0] || null;
}
async function ensurePlayer(id, name) {
  const p = await getPlayer(id);
  if (!pool) {
    if (!p) mem.players.set(id, { county: null, name: name || null });
    else if (name && p.name !== name) mem.players.set(id, { ...p, name });
    return mem.players.get(id);
  }
  if (!p) {
    await pool.query("INSERT INTO players(id,county,name) VALUES($1,NULL,$2) ON CONFLICT (id) DO NOTHING", [id, name || null]);
  } else if (name && p.name !== name) {
    await pool.query("UPDATE players SET name=$2 WHERE id=$1", [id, name]);
  }
  return getPlayer(id);
}
async function hasCountyScored(id) {
  if (!pool) return mem.scores.some(s => s.player === id && s.county_counted);
  const r = await pool.query("SELECT 1 FROM scores WHERE player_id=$1 AND county_counted LIMIT 1", [id]);
  return r.rowCount > 0;
}
async function setPlayer(id, county, name) {
  const p = await getPlayer(id);
  const locked = await hasCountyScored(id);
  const nextName = name !== undefined ? name : (p ? p.name : null);
  if (p && p.county && p.county !== county && locked) {
    if (name !== undefined && name !== p.name) await ensurePlayer(id, name);
    return { county: p.county, name: nextName, locked: true };
  }
  if (!pool) {
    mem.players.set(id, { county: county || (p && p.county) || null, name: nextName });
  } else {
    await pool.query(
      "INSERT INTO players(id,county,name) VALUES($1,$2,$3) ON CONFLICT (id) DO UPDATE SET county=COALESCE(EXCLUDED.county, players.county), name=COALESCE(EXCLUDED.name, players.name)",
      [id, county || null, name !== undefined ? name : null]
    );
  }
  return { county: county || (p && p.county) || null, name: nextName, locked };
}

function validScore(game, sc, base) {
  if (!Number.isInteger(sc) || sc < 0 || sc > GAME_MAX[game]) return false;
  if (game === "craic") {
    if (!Number.isInteger(base) || base < 0 || base > 1000) return false;
    return sc >= Math.floor(base * 0.5) - 1 && sc <= Math.min(1500, Math.ceil(base * 1.5) + 1);
  }
  if (base != null && (!Number.isInteger(base) || base < 0 || base > 1000)) return false;
  return true;
}

async function addScore(id, game, day, score, base) {
  let p = await getPlayer(id);
  if (!p) p = await ensurePlayer(id, null);
  const county = p && p.county ? p.county : null;
  const effBase = game === "craic" ? base : (base != null ? base : Math.min(1000, score));
  const checkVal = game === "craic" ? effBase : score;
  const countyCounted = Boolean(county && checkVal > THRESHOLD);
  if (!pool) {
    const ex = mem.scores.find(s => s.player === id && s.game === game && s.day === day);
    if (!ex) {
      mem.scores.push({ player: id, game, day, county, score, base: effBase, county_counted: countyCounted, seed: false });
    } else if (!ex.county && county) {
      ex.county = county;
      ex.county_counted = countyCounted;
    }
  } else {
    await pool.query(
      `INSERT INTO scores(player_id,game,day,county,score,base,county_counted,seed)
       VALUES($1,$2,$3,$4,$5,$6,$7,false)
       ON CONFLICT (player_id,game,day) DO UPDATE
       SET county = EXCLUDED.county, county_counted = EXCLUDED.county_counted
       WHERE scores.county IS NULL AND EXCLUDED.county IS NOT NULL`,
      [id, game, day, county, score, effBase, countyCounted]
    );
  }
  const locked = await hasCountyScored(id);
  const accolade = countyCounted ? await computeAccolade(id, game, day) : null;
  const myLeagues = await listPlayerLeagues(id, day, game);
  return { ok: true, counted: countyCounted, county, locked, accolade, myLeagues };
}

/* ---------- county league & accolades ---------- */
async function periodTable(game, [from, to]) {
  if (!pool) {
    const by = {};
    mem.scores.filter(s => s.game === game && s.county_counted && s.county && s.day >= from && s.day <= to).forEach(s => {
      const b = by[s.county] = by[s.county] || { sum: 0, games: 0, ps: new Set() };
      b.sum += s.score; b.games++; b.ps.add(s.player);
    });
    return Object.entries(by).filter(([, b]) => b.ps.size >= MIN_PLAYERS).map(([c, b]) => ({ c, avg: Math.round(b.sum / b.games), games: b.games, players: b.ps.size })).sort((a, b) => b.avg - a.avg);
  }
  const r = await pool.query(
    `SELECT county c, round(avg(score))::int avg, count(*)::int games, count(DISTINCT player_id)::int players
     FROM scores WHERE game=$1 AND county_counted AND county IS NOT NULL AND day BETWEEN $2 AND $3
     GROUP BY county HAVING count(DISTINCT player_id) >= $4 ORDER BY avg DESC`,
    [game, from, to, MIN_PLAYERS]
  );
  return r.rows;
}

// Compute player's highest-score standing inside a county (or nationwide if county=null) for a window, excluding seed demo data.
async function windowStats(game, county, [from, to], id, targetScore) {
  if (!pool) {
    const rows = mem.scores.filter(s => s.game === game && s.county_counted && !s.seed && s.day >= from && s.day <= to && (!county || s.county === county));
    const bestByPlayer = new Map();
    let sum = 0;
    const days = new Set();
    for (const s of rows) {
      sum += s.score;
      days.add(s.day);
      const prev = bestByPlayer.get(s.player);
      if (prev == null || s.score > prev) bestByPlayer.set(s.player, s.score);
    }
    const players = bestByPlayer.size;
    if (!players) return { players: 0, days: 0, best: 0, avg: 0, myBest: null, rank: null, joint: false, gap: 0 };
    const myBest = targetScore != null ? targetScore : (bestByPlayer.has(id) ? bestByPlayer.get(id) : null);
    let best = 0, above = 0, tiedOther = 0;
    for (const [pid, sc] of bestByPlayer.entries()) {
      if (sc > best) best = sc;
      if (myBest != null) {
        if (sc > myBest) above++;
        else if (sc === myBest && pid !== id) tiedOther++;
      }
    }
    return {
      players, days: days.size, best, avg: Math.round(sum / rows.length),
      myBest, rank: myBest != null ? above + 1 : null,
      joint: myBest != null && above === 0 && tiedOther > 0,
      gap: myBest != null ? Math.max(0, best - myBest) : 0
    };
  }
  const params = [game, from, to, id];
  const cClause = county ? " AND county = $5" : "";
  if (county) params.push(county);
  const r = await pool.query(
    `WITH per_player AS (
       SELECT player_id, max(score)::int AS pbest
       FROM scores
       WHERE game=$1 AND county_counted AND NOT seed AND day BETWEEN $2 AND $3${cClause}
       GROUP BY player_id
     ),
     summary AS (
       SELECT count(*)::int AS games, round(avg(score))::int AS avg, count(DISTINCT day)::int AS days
       FROM scores
       WHERE game=$1 AND county_counted AND NOT seed AND day BETWEEN $2 AND $3${cClause}
     )
     SELECT
       (SELECT count(*)::int FROM per_player) AS players,
       (SELECT days FROM summary) AS days,
       (SELECT coalesce(max(pbest), 0)::int FROM per_player) AS best,
       (SELECT coalesce(avg, 0)::int FROM summary) AS avg,
       (SELECT pbest FROM per_player WHERE player_id=$4) AS my_best`,
    params
  );
  const row = r.rows[0];
  if (!row || !row.players) return { players: 0, days: 0, best: 0, avg: 0, myBest: null, rank: null, joint: false, gap: 0 };
  const myBest = targetScore != null ? targetScore : row.my_best;
  if (myBest == null) return { players: row.players, days: row.days, best: row.best, avg: row.avg, myBest: null, rank: null, joint: false, gap: 0 };
  const p2 = [game, from, to, id, myBest];
  const cClause2 = county ? " AND county = $6" : "";
  if (county) p2.push(county);
  const r2 = await pool.query(
    `WITH per_player AS (
       SELECT player_id, max(score)::int AS pbest
       FROM scores
       WHERE game=$1 AND county_counted AND NOT seed AND day BETWEEN $2 AND $3${cClause2}
       GROUP BY player_id
     )
     SELECT
       count(*) FILTER (WHERE pbest > $5)::int AS above,
       count(*) FILTER (WHERE pbest = $5 AND player_id <> $4)::int AS tied_other
     FROM per_player`,
    p2
  );
  const above = r2.rows[0].above, tiedOther = r2.rows[0].tied_other;
  return {
    players: row.players, days: row.days, best: row.best, avg: row.avg,
    myBest, rank: above + 1,
    joint: above === 0 && tiedOther > 0,
    gap: Math.max(0, row.best - myBest)
  };
}

async function getTodayScore(id, game, day) {
  if (!pool) return mem.scores.find(s => s.player === id && s.game === game && s.day === day) || null;
  const r = await pool.query("SELECT score, base, county, county_counted FROM scores WHERE player_id=$1 AND game=$2 AND day=$3", [id, game, day]);
  return r.rows[0] || null;
}

async function computeAccolade(id, game, day) {
  const row = await getTodayScore(id, game, day);
  if (!row || !row.county_counted || !row.county) return null;
  const county = row.county, cn = cName(county), sc = row.score;
  const rg = ranges(day);
  const [nat, today, wtd, mtd, m3] = await Promise.all([
    windowStats(game, null, rg.today, id, sc),
    windowStats(game, county, rg.today, id, sc),
    windowStats(game, county, rg.wtd, id, sc),
    windowStats(game, county, rg.mtd, id, sc),
    windowStats(game, county, rg.m3, id, sc)
  ]);

  const isTop = (w, minP) => w.players >= minP && w.rank === 1;
  const distinctFrom = (wider, narrower) => wider.days > narrower.days || wider.players > narrower.players;
  const shortCountyTag = (joint) => (joint ? "Joint #1 Co. " : "#1 Co. ") + cn;

  // Cascade: most impressive single accolade only
  if (isTop(nat, 5)) {
    return {
      tier: "ireland_today",
      badge: "🏆",
      headline: `Congrats — ${nat.joint ? "Joint best" : "Best"} score in Ireland today!`,
      detail: `1st of ${nat.players} players so far`,
      shareTag: nat.joint ? "Joint #1 Ireland" : "#1 Ireland"
    };
  }
  if (isTop(m3, MIN_ACCOLADE_PLAYERS) && rg.m3[0] < day && distinctFrom(m3, mtd)) {
    return {
      tier: "county_m3",
      badge: "👑",
      headline: `Congrats — ${m3.joint ? "Joint best" : "Best"} in Co. ${cn} over the last 3 months!`,
      detail: `Highest score of ${m3.players} players`,
      shareTag: shortCountyTag(m3.joint)
    };
  }
  if (isTop(mtd, MIN_ACCOLADE_PLAYERS) && rg.mtd[0] < day && distinctFrom(mtd, wtd)) {
    return {
      tier: "county_mtd",
      badge: "🏆",
      headline: `Congrats — ${mtd.joint ? "Joint best" : "Best"} in Co. ${cn} this month!`,
      detail: `Highest score of ${mtd.players} players`,
      shareTag: shortCountyTag(mtd.joint)
    };
  }
  if (isTop(wtd, MIN_ACCOLADE_PLAYERS) && rg.wtd[0] < day && distinctFrom(wtd, today)) {
    return {
      tier: "county_wtd",
      badge: "🏆",
      headline: `Congrats — ${wtd.joint ? "Joint best" : "Best"} in Co. ${cn} this week!`,
      detail: `Highest score of ${wtd.players} players`,
      shareTag: shortCountyTag(wtd.joint)
    };
  }
  if (isTop(today, MIN_ACCOLADE_PLAYERS)) {
    return {
      tier: "county_today",
      badge: today.joint ? "🤝" : "🏆",
      headline: `Congrats — ${today.joint ? "Joint best" : "Best"} in Co. ${cn} today!`,
      detail: `1st of ${today.players} in Co. ${cn} so far`,
      shareTag: shortCountyTag(today.joint)
    };
  }
  if (today.players >= 5 && today.rank != null && today.rank <= 3) {
    const medal = today.rank === 2 ? "🥈" : "🥉";
    return {
      tier: "county_podium",
      badge: medal,
      headline: `${ordinal(today.rank)} in Co. ${cn} today!`,
      detail: today.gap > 0 ? `Just ${today.gap} pts off the lead (${today.players} players so far)` : `Out of ${today.players} players so far`,
      shareTag: null
    };
  }
  if (today.players >= 20 && today.rank != null && today.rank / today.players <= 0.1) {
    return {
      tier: "county_top10",
      badge: "🔥",
      headline: `Top 10% in Co. ${cn} today!`,
      detail: `${ordinal(today.rank)} of ${today.players} players so far`,
      shareTag: null
    };
  }
  if (today.players >= MIN_ACCOLADE_PLAYERS && sc > today.avg) {
    return {
      tier: "county_above_avg",
      badge: "📈",
      headline: `+${sc - today.avg} pts above Co. ${cn}'s average today!`,
      detail: `${ordinal(today.rank)} of ${today.players} players so far`,
      shareTag: null
    };
  }
  return null;
}

async function personalCountyStandings(id, game, day) {
  const p = await getPlayer(id);
  if (!p || !p.county) return null;
  const rg = ranges(day), keys = Object.keys(rg);
  const stats = await Promise.all(keys.map(k => windowStats(game, p.county, rg[k], id, null)));
  return Object.fromEntries(keys.map((k, i) => [k, {
    myBest: stats[i].myBest,
    rank: stats[i].rank,
    players: stats[i].players,
    joint: stats[i].joint,
    isBest: stats[i].players >= MIN_ACCOLADE_PLAYERS && stats[i].rank === 1
  }]));
}

/* ---------- family leagues ---------- */
async function findLeagueByCodeOrId(key) {
  if (!key) return null;
  const isUuid = UUID.test(key);
  const code = key.toUpperCase();
  if (!isUuid && !CODE_RE.test(code)) return null;
  if (!pool) {
    for (const lg of mem.leagues.values()) {
      if ((isUuid && lg.id === key) || (!isUuid && lg.code === code)) return lg;
    }
    return null;
  }
  const r = await pool.query(isUuid ? "SELECT * FROM leagues WHERE id=$1" : "SELECT * FROM leagues WHERE code=$1", [isUuid ? key : code]);
  return r.rows[0] || null;
}

async function getLeagueSprints(leagueId) {
  if (!pool) {
    return (mem.sprints.get(leagueId) || []).slice().sort((a, b) => a.sprint_no - b.sprint_no);
  }
  const r = await pool.query("SELECT id, league_id, sprint_no, start_day, end_day, best_n FROM league_sprints WHERE league_id=$1 ORDER BY sprint_no ASC", [leagueId]);
  return r.rows.map(s => ({ ...s, start_day: dayStr(s.start_day), end_day: dayStr(s.end_day) }));
}

async function getLeagueMembers(leagueId) {
  if (!pool) {
    const list = mem.members.get(leagueId) || [];
    return list.map(m => ({ ...m, county: (mem.players.get(m.player_id) || {}).county || null }));
  }
  const r = await pool.query(
    `SELECT m.league_id, m.player_id, m.display_name, m.joined_at, p.county
     FROM league_members m LEFT JOIN players p ON p.id = m.player_id
     WHERE m.league_id=$1 ORDER BY m.joined_at ASC`,
    [leagueId]
  );
  return r.rows;
}

async function getScoresForMembers(playerIds, game, from, to) {
  if (!playerIds.length) return [];
  if (!pool) {
    const set = new Set(playerIds);
    return mem.scores
      .filter(s => set.has(s.player) && s.game === game && !s.seed && s.day >= from && s.day <= to)
      .map(s => ({ player_id: s.player, day: s.day, score: s.score, base: s.base }));
  }
  const r = await pool.query(
    `SELECT player_id, day, score, base FROM scores
     WHERE player_id = ANY($1::uuid[]) AND game=$2 AND NOT seed AND day BETWEEN $3 AND $4`,
    [playerIds, game, from, to]
  );
  return r.rows.map(x => ({ ...x, day: dayStr(x.day) }));
}

function evaluateSprint(sprint, members, scoreRows, today, game) {
  const start = sprint.start_day, end = sprint.end_day, bestN = sprint.best_n;
  const totalDays = daysBetween(start, end) + 1;
  const status = today < start ? "upcoming" : today > end ? "finished" : "active";
  const dayInSprint = status === "upcoming" ? 0 : status === "finished" ? totalDays : daysBetween(start, today) + 1;
  const daysLeft = status === "active" ? daysBetween(today, end) : 0;

  const byPlayer = new Map();
  for (const r of scoreRows) {
    if (r.day < start || r.day > end) continue;
    const arr = byPlayer.get(r.player_id) || [];
    arr.push(r);
    byPlayer.set(r.player_id, arr);
  }

  // All calendar days to display in expandable detail (up to today, or full sprint if finished)
  const lastShown = status === "finished" ? end : (today >= start ? (today < end ? today : end) : start);
  const shownDays = [];
  if (status !== "upcoming") {
    for (let d = start; d <= lastShown; d = addDays(d, 1)) shownDays.push(d);
  }

  const rows = members.map(m => {
    const scs = (byPlayer.get(m.player_id) || []).slice().sort((a, b) => a.day.localeCompare(b.day));
    // Pick top bestN scores (tie-break by earlier day)
    const ranked = scs.map((x, idx) => ({ ...x, idx })).sort((a, b) => b.score - a.score || a.idx - b.idx);
    const countedIdx = new Set(ranked.slice(0, bestN).map(x => x.idx));
    let sprintTotal = 0, rawSum = 0, bestDay = null, bestGain = null;
    const byDay = new Map();
    scs.forEach((x, idx) => {
      const counted = countedIdx.has(idx);
      if (counted) sprintTotal += x.score;
      rawSum += x.score;
      if (!bestDay || x.score > bestDay.score) bestDay = { score: x.score, day: x.day };
      if ((game === "craic" || game === "meas") && x.base != null) {
        const gain = x.score - x.base;
        if (gain > 0 && (!bestGain || gain > bestGain.gain)) bestGain = { gain, score: x.score, day: x.day };
      }
      byDay.set(x.day, { day: x.day, score: x.score, counted, dropped: !counted });
    });
    const days = shownDays.map(d => byDay.get(d) || { day: d, score: null, counted: false, dropped: false });
    // Include any score on a day ahead of caller's local `today` (timezone difference)
    for (const x of scs) {
      if (!shownDays.includes(x.day)) days.push(byDay.get(x.day));
    }
    const todayRow = byDay.get(today) || null;
    return {
      playerId: m.player_id,
      name: m.display_name,
      county: m.county || null,
      total: sprintTotal,
      played: scs.length,
      counted: Math.min(scs.length, bestN),
      dropped: Math.max(0, scs.length - bestN),
      avg: scs.length ? Math.round(rawSum / scs.length) : 0,
      todayScore: todayRow ? todayRow.score : null,
      bestDay,
      bestGain,
      days
    };
  });

  rows.sort((a, b) => b.total - a.total || (b.bestDay ? b.bestDay.score : -1) - (a.bestDay ? a.bestDay.score : -1) || b.played - a.played || a.name.localeCompare(b.name));
  let prevTotal = null, curRank = 0;
  rows.forEach((r, i) => {
    if (r.total !== prevTotal) { curRank = i + 1; prevTotal = r.total; }
    r.rank = curRank;
  });

  // End-of-sprint awards
  let awards = null;
  if (status === "finished" && rows.some(r => r.played > 0)) {
    let topDay = null, topGambler = null;
    const ironWill = [];
    for (const r of rows) {
      if (r.bestDay && (!topDay || r.bestDay.score > topDay.score)) topDay = { name: r.name, score: r.bestDay.score, day: r.bestDay.day };
      if (r.played >= totalDays) ironWill.push(r.name);
      if (r.bestGain && (!topGambler || r.bestGain.gain > topGambler.gain)) topGambler = { name: r.name, gain: r.bestGain.gain, score: r.bestGain.score, day: r.bestGain.day };
    }
    awards = { bestDay: topDay, ironWill, gambler: topGambler };
  }

  return {
    sprintNo: sprint.sprint_no,
    startDay: start,
    endDay: end,
    totalDays,
    bestN,
    status,
    dayInSprint,
    daysLeft,
    rows,
    awards
  };
}

async function createLeague({ creatorId, name, displayName, game, sprintDays, bestN, startDay }) {
  await ensurePlayer(creatorId, displayName);
  const id = crypto.randomUUID();
  const sprintId = crypto.randomUUID();
  const endDay = addDays(startDay, sprintDays - 1);
  let code = genCode();
  for (let tries = 0; tries < 10; tries++) {
    if (!(await findLeagueByCodeOrId(code))) break;
    code = genCode();
  }
  if (!pool) {
    const lg = { id, code, name, game, creator_id: creatorId, created_at: new Date().toISOString() };
    mem.leagues.set(id, lg);
    mem.sprints.set(id, [{ id: sprintId, league_id: id, sprint_no: 1, start_day: startDay, end_day: endDay, best_n: bestN }]);
    mem.members.set(id, [{ league_id: id, player_id: creatorId, display_name: displayName, joined_at: new Date().toISOString() }]);
    return lg;
  }
  const c = await pool.connect();
  try {
    await c.query("BEGIN");
    await c.query("INSERT INTO leagues(id,code,name,game,creator_id) VALUES($1,$2,$3,$4,$5)", [id, code, name, game, creatorId]);
    await c.query("INSERT INTO league_sprints(id,league_id,sprint_no,start_day,end_day,best_n) VALUES($1,$2,1,$3,$4,$5)", [sprintId, id, startDay, endDay, bestN]);
    await c.query("INSERT INTO league_members(league_id,player_id,display_name) VALUES($1,$2,$3)", [id, creatorId, displayName]);
    await c.query("COMMIT");
  } catch (e) { await c.query("ROLLBACK"); throw e; } finally { c.release(); }
  return { id, code, name, game, creator_id: creatorId };
}

async function joinLeague(code, playerId, displayName) {
  const lg = await findLeagueByCodeOrId(code);
  if (!lg) return { error: "League not found. Check the code and try again.", status: 404 };
  await ensurePlayer(playerId, displayName);
  if (!pool) {
    const list = mem.members.get(lg.id) || [];
    const ex = list.find(m => m.player_id === playerId);
    if (ex) ex.display_name = displayName;
    else { list.push({ league_id: lg.id, player_id: playerId, display_name: displayName, joined_at: new Date().toISOString() }); mem.members.set(lg.id, list); }
  } else {
    await pool.query(
      "INSERT INTO league_members(league_id,player_id,display_name) VALUES($1,$2,$3) ON CONFLICT (league_id,player_id) DO UPDATE SET display_name=EXCLUDED.display_name",
      [lg.id, playerId, displayName]
    );
  }
  return { ok: true, league: lg };
}

async function startNextSprint(leagueId, playerId, { sprintDays, bestN, startDay }) {
  const lg = await findLeagueByCodeOrId(leagueId);
  if (!lg) return { error: "League not found", status: 404 };
  if (lg.creator_id !== playerId) return { error: "Only the league creator can start a new sprint", status: 403 };
  const sprints = await getLeagueSprints(lg.id);
  const nextNo = (sprints.length ? sprints[sprints.length - 1].sprint_no : 0) + 1;
  const sprintId = crypto.randomUUID();
  const endDay = addDays(startDay, sprintDays - 1);
  if (!pool) {
    const list = mem.sprints.get(lg.id) || [];
    list.push({ id: sprintId, league_id: lg.id, sprint_no: nextNo, start_day: startDay, end_day: endDay, best_n: bestN });
    mem.sprints.set(lg.id, list);
  } else {
    await pool.query(
      "INSERT INTO league_sprints(id,league_id,sprint_no,start_day,end_day,best_n) VALUES($1,$2,$3,$4,$5,$6)",
      [sprintId, lg.id, nextNo, startDay, endDay, bestN]
    );
  }
  return { ok: true, sprintNo: nextNo };
}

async function manageLeague(leagueId, playerId, action, payload) {
  const lg = await findLeagueByCodeOrId(leagueId);
  if (!lg) return { error: "League not found", status: 404 };
  if (action === "rename_me") {
    const nm = cleanText(payload.displayName, 1, 24);
    if (!nm) return { error: "Enter a name (1 to 24 characters)", status: 400 };
    await ensurePlayer(playerId, nm);
    if (!pool) {
      const m = (mem.members.get(lg.id) || []).find(x => x.player_id === playerId);
      if (m) m.display_name = nm;
    } else {
      await pool.query("UPDATE league_members SET display_name=$3 WHERE league_id=$1 AND player_id=$2", [lg.id, playerId, nm]);
    }
    return { ok: true };
  }
  if (action === "leave") {
    if (!pool) {
      mem.members.set(lg.id, (mem.members.get(lg.id) || []).filter(x => x.player_id !== playerId));
    } else {
      await pool.query("DELETE FROM league_members WHERE league_id=$1 AND player_id=$2", [lg.id, playerId]);
    }
    return { ok: true };
  }
  if (action === "rename_league") {
    if (lg.creator_id !== playerId) return { error: "Only the creator can rename the league", status: 403 };
    const nm = cleanText(payload.name, 2, 40);
    if (!nm) return { error: "League name must be 2 to 40 characters", status: 400 };
    if (!pool) lg.name = nm;
    else await pool.query("UPDATE leagues SET name=$2 WHERE id=$1", [lg.id, nm]);
    return { ok: true };
  }
  if (action === "remove_member") {
    if (lg.creator_id !== playerId) return { error: "Only the creator can remove members", status: 403 };
    if (!UUID.test(payload.targetId || "")) return { error: "bad member", status: 400 };
    if (payload.targetId === playerId) return { error: "Use leave to exit your own league", status: 400 };
    if (!pool) {
      mem.members.set(lg.id, (mem.members.get(lg.id) || []).filter(x => x.player_id !== payload.targetId));
    } else {
      await pool.query("DELETE FROM league_members WHERE league_id=$1 AND player_id=$2", [lg.id, payload.targetId]);
    }
    return { ok: true };
  }
  return { error: "unknown action", status: 400 };
}

async function getLeagueDetail(key, viewerId, today) {
  const lg = await findLeagueByCodeOrId(key);
  if (!lg) return null;
  const [sprints, members] = await Promise.all([getLeagueSprints(lg.id), getLeagueMembers(lg.id)]);
  if (!sprints.length) return null;
  const cur = sprints[sprints.length - 1];
  const minDay = sprints[0].start_day;
  const maxDay = sprints.reduce((m, s) => s.end_day > m ? s.end_day : m, cur.end_day);
  const scores = await getScoresForMembers(members.map(m => m.player_id), lg.game, minDay, maxDay);

  const current = evaluateSprint(cur, members, scores, today, lg.game);
  const todayBoard = current.rows.slice().sort((a, b) => {
    if (a.todayScore == null && b.todayScore == null) return a.name.localeCompare(b.name);
    if (a.todayScore == null) return 1;
    if (b.todayScore == null) return -1;
    return b.todayScore - a.todayScore || a.name.localeCompare(b.name);
  }).map(r => ({ playerId: r.playerId, name: r.name, county: r.county, score: r.todayScore }));

  const history = sprints.slice(0, -1).reverse().map(sp => {
    const ev = evaluateSprint(sp, members, scores, addDays(sp.end_day, 1), lg.game);
    return {
      sprintNo: sp.sprint_no,
      startDay: sp.start_day,
      endDay: sp.end_day,
      totalDays: ev.totalDays,
      bestN: sp.best_n,
      top: ev.rows.filter(r => r.played > 0).slice(0, 3).map(r => ({ name: r.name, total: r.total, rank: r.rank }))
    };
  });

  const isMember = members.some(m => m.player_id === viewerId);
  return {
    id: lg.id,
    code: lg.code,
    name: lg.name,
    game: lg.game,
    isCreator: lg.creator_id === viewerId,
    isMember,
    memberCount: members.length,
    current,
    todayBoard,
    history
  };
}

async function listPlayerLeagues(playerId, today, filterGame) {
  let leagueList = [];
  if (!pool) {
    for (const lg of mem.leagues.values()) {
      const ms = mem.members.get(lg.id) || [];
      if (ms.some(m => m.player_id === playerId) && (!filterGame || lg.game === filterGame)) leagueList.push(lg);
    }
  } else {
    const params = [playerId];
    let q = `SELECT l.* FROM leagues l JOIN league_members m ON m.league_id = l.id WHERE m.player_id=$1`;
    if (filterGame) { q += ` AND l.game=$2`; params.push(filterGame); }
    q += ` ORDER BY l.created_at DESC`;
    const r = await pool.query(q, params);
    leagueList = r.rows;
  }
  const out = [];
  for (const lg of leagueList) {
    const detail = await getLeagueDetail(lg.id, playerId, today);
    if (!detail) continue;
    const me = detail.current.rows.find(r => r.playerId === playerId);
    const leader = detail.current.rows[0] || null;
    out.push({
      id: detail.id,
      code: detail.code,
      name: detail.name,
      game: detail.game,
      memberCount: detail.memberCount,
      sprintNo: detail.current.sprintNo,
      status: detail.current.status,
      dayInSprint: detail.current.dayInSprint,
      totalDays: detail.current.totalDays,
      daysLeft: detail.current.daysLeft,
      bestN: detail.current.bestN,
      startDay: detail.current.startDay,
      endDay: detail.current.endDay,
      myRank: me ? me.rank : null,
      myTotal: me ? me.total : 0,
      leaderName: leader ? leader.name : null,
      leaderTotal: leader ? leader.total : 0,
      gapToLeader: me && leader ? Math.max(0, leader.total - me.total) : 0
    });
  }
  return out;
}

/* ---------- HTTP ---------- */
function send(res, code, obj) {
  res.writeHead(code, { "Content-Type": "application/json", "Cache-Control": "no-store" });
  res.end(JSON.stringify(obj));
}
function body(req, max = 8192) {
  return new Promise((resolve, reject) => {
    let s = ""; req.on("data", c => { s += c; if (s.length > max) { reject(new Error("too big")); req.destroy(); } });
    req.on("end", () => { try { resolve(JSON.parse(s || "{}")); } catch (e) { reject(e); } });
  });
}
const TYPES = { ".html": "text/html; charset=utf-8", ".json": "application/json", ".js": "text/javascript; charset=utf-8", ".jpg": "image/jpeg", ".webp": "image/webp", ".css": "text/css", ".png": "image/png", ".svg": "image/svg+xml", ".ico": "image/x-icon", ".webmanifest": "application/manifest+json" };
function serveStatic(req, res) {
  let p = decodeURIComponent(new URL(req.url, "http://x").pathname);
  if (p === "/spot") { res.writeHead(301, { Location: "/spot/" }); return res.end(); }
  if (p === "/focal") { res.writeHead(301, { Location: "/focal/" }); return res.end(); }
  if (p === "/gander") { res.writeHead(301, { Location: "/gander/" }); return res.end(); }
  if (p === "/meas") { res.writeHead(301, { Location: "/meas/" }); return res.end(); }
  if (p === "/penned") { res.writeHead(301, { Location: "/penned/" }); return res.end(); }
  if (p === "/progress") { res.writeHead(301, { Location: "/progress/" }); return res.end(); }
  if (p === "/ceathrar") { res.writeHead(301, { Location: "/ceathrar/" }); return res.end(); }
  if (p === "/snap") { res.writeHead(301, { Location: "/snap/" }); return res.end(); }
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

    // County league table (per game) + optional personal county standings
    if (req.method === "GET" && url.pathname === "/api/league") {
      const day = url.searchParams.get("day") || "";
      const game = gameParam(url.searchParams.get("game"));
      const id = url.searchParams.get("id") || "";
      if (!DAY.test(day) || isNaN(Date.parse(day)) || !game) return send(res, 400, { error: "bad input" });
      const rg = ranges(day), keys = Object.keys(rg);
      const tabs = await Promise.all(keys.map(k => periodTable(game, rg[k])));
      const me = UUID.test(id) ? await personalCountyStandings(id, game, day) : null;
      return send(res, 200, {
        game, ranges: rg,
        tables: Object.fromEntries(keys.map((k, i) => [k, tabs[i]])),
        me, minPlayers: MIN_PLAYERS, minAccoladePlayers: MIN_ACCOLADE_PLAYERS, threshold: THRESHOLD
      });
    }

    // Live accolade + family league summary for a finished daily game
    if (req.method === "GET" && url.pathname === "/api/accolades") {
      const day = url.searchParams.get("day") || "";
      const game = gameParam(url.searchParams.get("game"));
      const id = url.searchParams.get("id") || "";
      if (!UUID.test(id) || !DAY.test(day) || isNaN(Date.parse(day)) || !game) return send(res, 400, { error: "bad input" });
      const [accolade, myLeagues] = await Promise.all([computeAccolade(id, game, day), listPlayerLeagues(id, day, game)]);
      return send(res, 200, { accolade, myLeagues });
    }

    // ---- Progress backup & restore (levels, streaks, stats and player id, all games) ----
    // Save: { code?, data } -> { code }. Without a code a new one is made. Anyone with the code can
    // update or restore it, so codes are 8 characters (31^8) and failed restores are rate limited.
    if (req.method === "POST" && url.pathname === "/api/progress") {
      const b = await body(req, BACKUP_MAX + 2048);
      const data = cleanBackup(b.data);
      if (!data) return send(res, 400, { error: "bad data" });
      if (b.code != null) {
        const code = normCode(b.code);
        if (!code) return send(res, 400, { error: "bad code" });
        if (!(await saveBackup(code, data, false))) return send(res, 404, { error: "code not found" });
        return send(res, 200, { code });
      }
      for (let i = 0; i < 5; i++) {
        const code = newBackupCode();
        if (await saveBackup(code, data, true)) { console.log(`BACKUP new ${code.slice(0, 2)}…`); return send(res, 200, { code }); }
      }
      return send(res, 500, { error: "try again" });
    }
    if (req.method === "POST" && url.pathname === "/api/progress/restore") {
      if (restoreLimited(ip)) return send(res, 429, { error: "Too many tries. Wait a while and try again." });
      const b = await body(req);
      const code = normCode(b.code);
      const got = code ? await loadBackup(code) : null;
      if (!got) { restoreFail(ip); return send(res, 404, { error: "No saved progress for that code. Check it and try again." }); }
      console.log(`BACKUP restore ${code.slice(0, 2)}…`);
      return send(res, 200, { code, data: JSON.parse(got.data), savedAt: got.updated_at });
    }

    // Player lookup & update
    const mPlayer = url.pathname.match(/^\/api\/player\/([^/]+)$/);
    if (req.method === "GET" && mPlayer) {
      if (!UUID.test(mPlayer[1])) return send(res, 400, { error: "bad id" });
      console.log(`VISIT p=${tag(mPlayer[1])}`);
      const p = await getPlayer(mPlayer[1]);
      return send(res, 200, p ? { county: p.county || null, name: p.name || null, locked: await hasCountyScored(mPlayer[1]) } : { county: null, name: null, locked: false });
    }
    if (req.method === "POST" && url.pathname === "/api/player") {
      const b = await body(req);
      if (!UUID.test(b.id || "")) return send(res, 400, { error: "bad id" });
      const county = b.county ? (COUNTIES.includes(b.county) ? b.county : null) : null;
      if (b.county && !county) return send(res, 400, { error: "bad county" });
      const name = b.name !== undefined ? cleanText(b.name, 1, 24) : undefined;
      if (b.name !== undefined && !name) return send(res, 400, { error: "bad name" });
      return send(res, 200, await setPlayer(b.id, county, name));
    }

    // Play log & daily score submission (supports all 5 games)
    if (req.method === "POST" && url.pathname === "/api/play") {
      const b = await body(req);
      const game = gameParam(b.game);
      const base = Number(b.base);
      if (!game || !UUID.test(b.id || "") || !dayOk(b.day || "") || !Number.isInteger(base) || base < 0 || base > GAME_MAX[game]) return send(res, 400, { error: "bad input" });
      const c = COUNTIES.includes(b.county) ? b.county : "-";
      console.log(`PLAY game=${game} p=${tag(b.id)} day=${b.day} base=${base} county=${c}`);
      return send(res, 200, { ok: true });
    }
    if (req.method === "POST" && url.pathname === "/api/score") {
      const b = await body(req);
      const game = gameParam(b.game);
      const sc = Number(b.score);
      const base = b.base == null ? (game === "craic" ? NaN : Math.min(1000, sc)) : Number(b.base);
      if (!game || !UUID.test(b.id || "") || !dayOk(b.day || "") || !validScore(game, sc, base)) return send(res, 400, { error: "bad input" });
      return send(res, 200, await addScore(b.id, game, b.day, sc, base));
    }

    // ---- Family Leagues API ----
    // Preview by invite code
    const mPrev = url.pathname.match(/^\/api\/leagues\/preview\/([^/]+)$/);
    if (req.method === "GET" && mPrev) {
      const day = url.searchParams.get("day") || iso(Date.now());
      const lg = await findLeagueByCodeOrId(mPrev[1]);
      if (!lg) return send(res, 404, { error: "League not found" });
      const [sprints, members] = await Promise.all([getLeagueSprints(lg.id), getLeagueMembers(lg.id)]);
      const cur = sprints[sprints.length - 1];
      const totalDays = cur ? daysBetween(cur.start_day, cur.end_day) + 1 : 0;
      const status = !cur ? "active" : (day < cur.start_day ? "upcoming" : day > cur.end_day ? "finished" : "active");
      const dayInSprint = !cur || status === "upcoming" ? 0 : status === "finished" ? totalDays : daysBetween(cur.start_day, day) + 1;
      const creator = members.find(m => m.player_id === lg.creator_id);
      return send(res, 200, {
        id: lg.id, code: lg.code, name: lg.name, game: lg.game,
        creatorName: creator ? creator.display_name : null,
        memberCount: members.length,
        sprintNo: cur ? cur.sprint_no : 1,
        startDay: cur ? cur.start_day : day,
        endDay: cur ? cur.end_day : day,
        totalDays, bestN: cur ? cur.best_n : totalDays, status, dayInSprint
      });
    }

    // List player's leagues
    if (req.method === "GET" && url.pathname === "/api/leagues") {
      const id = url.searchParams.get("id") || "";
      const day = url.searchParams.get("day") || iso(Date.now());
      const gameQ = url.searchParams.get("game");
      const filterGame = gameQ ? gameParam(gameQ) : null;
      if (!UUID.test(id) || !DAY.test(day) || (gameQ && !filterGame)) return send(res, 400, { error: "bad input" });
      return send(res, 200, { leagues: await listPlayerLeagues(id, day, filterGame) });
    }

    // Create a family league
    if (req.method === "POST" && url.pathname === "/api/leagues") {
      const b = await body(req);
      const game = gameParam(b.game);
      const name = cleanText(b.name, 2, 40);
      const displayName = cleanText(b.displayName, 1, 24);
      const sprintDays = Number(b.sprintDays || 10);
      const defaultBestN = Math.max(1, Math.round(sprintDays * 0.8));
      const bestN = b.bestN == null ? defaultBestN : Number(b.bestN);
      const startDay = b.startDay || iso(Date.now());
      if (!game || !UUID.test(b.id || "") || !name || !displayName || !Number.isInteger(sprintDays) || sprintDays < 3 || sprintDays > 90 || !Number.isInteger(bestN) || bestN < 1 || bestN > sprintDays || !startDayOk(startDay)) {
        return send(res, 400, { error: "Please check the league details and try again." });
      }
      const lg = await createLeague({ creatorId: b.id, name, displayName, game, sprintDays, bestN, startDay });
      const detail = await getLeagueDetail(lg.id, b.id, b.today || startDay);
      return send(res, 200, { ok: true, league: detail });
    }

    // Join a family league by code
    if (req.method === "POST" && url.pathname === "/api/leagues/join") {
      const b = await body(req);
      const code = String(b.code || "").trim().toUpperCase();
      const displayName = cleanText(b.displayName, 1, 24);
      if (!UUID.test(b.id || "") || !CODE_RE.test(code) || !displayName) return send(res, 400, { error: "Enter a valid 6-letter code and your name." });
      const resJoin = await joinLeague(code, b.id, displayName);
      if (resJoin.error) return send(res, resJoin.status || 400, { error: resJoin.error });
      const today = DAY.test(b.day || "") ? b.day : iso(Date.now());
      const detail = await getLeagueDetail(resJoin.league.id, b.id, today);
      return send(res, 200, { ok: true, league: detail });
    }

    // Start next sprint (rematch)
    const mSprint = url.pathname.match(/^\/api\/leagues\/([^/]+)\/sprint$/);
    if (req.method === "POST" && mSprint) {
      const b = await body(req);
      const sprintDays = Number(b.sprintDays || 10);
      const defaultBestN = Math.max(1, Math.round(sprintDays * 0.8));
      const bestN = b.bestN == null ? defaultBestN : Number(b.bestN);
      const startDay = b.startDay || iso(Date.now());
      if (!UUID.test(b.id || "") || !Number.isInteger(sprintDays) || sprintDays < 3 || sprintDays > 90 || !Number.isInteger(bestN) || bestN < 1 || bestN > sprintDays || !startDayOk(startDay)) {
        return send(res, 400, { error: "Invalid sprint settings" });
      }
      const r = await startNextSprint(mSprint[1], b.id, { sprintDays, bestN, startDay });
      if (r.error) return send(res, r.status || 400, { error: r.error });
      const detail = await getLeagueDetail(mSprint[1], b.id, b.today || startDay);
      return send(res, 200, { ok: true, league: detail });
    }

    // Manage league (rename, leave, remove member)
    const mManage = url.pathname.match(/^\/api\/leagues\/([^/]+)\/manage$/);
    if (req.method === "POST" && mManage) {
      const b = await body(req);
      if (!UUID.test(b.id || "")) return send(res, 400, { error: "bad id" });
      const r = await manageLeague(mManage[1], b.id, b.action, b);
      if (r.error) return send(res, r.status || 400, { error: r.error });
      const today = DAY.test(b.day || "") ? b.day : iso(Date.now());
      const detail = b.action === "leave" ? null : await getLeagueDetail(mManage[1], b.id, today);
      return send(res, 200, { ok: true, league: detail });
    }

    // Get league detail by id or code
    const mDetail = url.pathname.match(/^\/api\/leagues\/([^/]+)$/);
    if (req.method === "GET" && mDetail) {
      const id = url.searchParams.get("id") || "";
      const day = url.searchParams.get("day") || iso(Date.now());
      if (!DAY.test(day)) return send(res, 400, { error: "bad day" });
      const detail = await getLeagueDetail(mDetail[1], UUID.test(id) ? id : null, day);
      if (!detail) return send(res, 404, { error: "League not found" });
      return send(res, 200, { league: detail });
    }

    send(res, 404, { error: "not found" });
  } catch (e) {
    console.error(e);
    send(res, 500, { error: "server error" });
  }
});

init().then(() => server.listen(PORT, () => console.log("Craic the Map on port " + PORT))).catch(e => { console.error("DB init failed", e); process.exit(1); });
