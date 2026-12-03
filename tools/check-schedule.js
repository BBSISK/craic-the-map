/* Checks the daily schedule: every place resolves, sits in its stated county, and no place repeats
   within the no-repeat window. Run with `npm test`. */
"use strict";
const path = require("path");
const pub = p => path.join(__dirname, "..", "public", p);
global.window = {};
require(pub("places.js"));
const { makeSchedule, PLAYED } = require(pub("schedule.js"));
const counties = require(pub("counties.json"));

const MIN_DAYS = 7; // the promise: no place twice within 7 days
const CHECK_DAYS = 730; // two years of games
let fails = 0;
const fail = m => { fails++; console.log("FAIL " + m); };

const P = window.PLACES_RAW, B = window.BONUS_RAW;
const names = P.map(p => p[0]).concat(B.map(b => b[0]));
new Set(names).size === names.length || fail("duplicate place names");

/* county check (coastal points can fall outside the simplified boundaries; those are allowed) */
function inRing(x, y, r) { let i = false; for (let a = 0, b = r.length - 1; a < r.length; b = a++) { const [xa, ya] = r[a], [xb, yb] = r[b]; if (((ya > y) !== (yb > y)) && (x < (xb - xa) * (y - ya) / (yb - ya) + xa)) i = !i; } return i; }
function inPoly(lon, lat, g) { const ps = g.type === "Polygon" ? [g.coordinates] : g.coordinates; return ps.some(p => inRing(lon, lat, p[0]) && !p.slice(1).some(h => inRing(lon, lat, h))); }
const countyAt = (lat, lon) => { const f = counties.features.find(c => inPoly(lon, lat, c.geometry)); return f ? f.properties.n : null; };
for (const [en, , , lat, lon, county] of P) { const c = countyAt(lat, lon); if (c && c !== county) fail(`${en} is listed in ${county} but its point is in ${c}`); }
for (const [en, lat, lon, county] of B) { const c = countyAt(lat, lon); if (c && c !== county) fail(`${en} (bonus) is listed in ${county} but its point is in ${c}`); }

const s = makeSchedule(P, B);
const last = new Map(), firstNew = Math.max(...Object.keys(PLAYED).map(Number)) + 1;
let minGap = Infinity;
for (let d = 1; d <= CHECK_DAYS; d++) {
  const g = s.day(d);
  if (g.length !== 6 || g.some(n => !names.includes(n))) fail(`day ${d} has a bad game: ${g}`);
  if (new Set(g).size !== 6) fail(`day ${d} repeats a place within the game`);
  for (const n of g) {
    if (last.has(n) && d >= firstNew) minGap = Math.min(minGap, d - last.get(n));
    last.set(n, d);
  }
}
for (const d of Object.keys(PLAYED)) if (JSON.stringify(s.day(+d)) !== JSON.stringify(PLAYED[d])) fail(`played day ${d} changed`);
if (minGap <= MIN_DAYS) fail(`a place came back after only ${minGap} days`);

const pool = l => P.filter(p => p[2] === l).length;
console.log(`places per level: ${[1, 2, 3, 4, 5].map(pool).join(", ")}; bonus: ${B.length}`);
console.log(`no-repeat window: ${s.window} days; shortest gap seen over ${CHECK_DAYS} days: ${minGap} days`);
console.log("next 7 days:");
const now = new Date(), today = Math.round((Date.UTC(now.getFullYear(), now.getMonth(), now.getDate()) - Date.UTC(2026, 11, 1)) / 864e5) + 1;
for (let d = today; d < today + 7; d++) console.log(`  #${d}: ${s.day(d).join(" · ")}`);
if (fails) { console.log(`${fails} problem(s)`); process.exit(1); }
console.log("OK");
