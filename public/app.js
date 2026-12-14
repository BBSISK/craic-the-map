/* Craic the Map: game logic. Daily game of five places plus an optional bonus round, practice, stats and the county league. */
(() => {
"use strict";
const $ = id => document.getElementById(id);
const esc = s => String(s).replace(/[&<>"']/g, c => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));
const fmt = n => Math.round(n).toLocaleString("en-IE");

/* ---------- data ---------- */
const PLACES = window.PLACES_RAW.map(([en, cat, lvl, lat, lon, county, ga, fact, ety]) => ({ en, cat, lvl, lat, lon, county, ga, fact, ety }));
const BONUS = window.BONUS_RAW.map(([en, lat, lon, county, ga, fact, ety]) => ({ en, cat: "bonus", lvl: 6, lat, lon, county, ga, fact, ety }));
const CAT = { city: "City", town: "Town", lake: "Lake", history: "Historic site", nature: "Landscape", sport: "GAA ground", lighthouse: "Lighthouse", services: "Motorway services", bonus: "Bonus round" };
const CATS_PL = { all: "Everything", city: "Cities", town: "Towns", lake: "Lakes", history: "Historic sites", nature: "Landscapes", sport: "GAA grounds", lighthouse: "Lighthouses", services: "Motorway services" };
const PROV = { Leinster: ["Carlow", "Dublin", "Kildare", "Kilkenny", "Laois", "Longford", "Louth", "Meath", "Offaly", "Westmeath", "Wexford", "Wicklow"], Munster: ["Clare", "Cork", "Kerry", "Limerick", "Tipperary", "Waterford"], Connacht: ["Galway", "Leitrim", "Mayo", "Roscommon", "Sligo"], Ulster: ["Antrim", "Armagh", "Cavan", "Donegal", "Down", "Fermanagh", "Londonderry", "Monaghan", "Tyrone"] };
const ALL_COUNTIES = Object.values(PROV).flat();
const cName = c => c === "Londonderry" ? "Derry" : c;
/* GAA county colours: [main, second] */
const COLOURS = { Antrim: ["#f6c400", "#ffffff"], Armagh: ["#f47b20", "#ffffff"], Carlow: ["#d0102b", "#0a7d3b"], Cavan: ["#1f5aa6", "#ffffff"], Clare: ["#f6c400", "#1f5aa6"], Cork: ["#d0102b", "#ffffff"], Londonderry: ["#d0102b", "#ffffff"], Donegal: ["#0a7d3b", "#f6c400"], Down: ["#d0102b", "#111111"], Dublin: ["#6cace4", "#0b2a5b"], Fermanagh: ["#0a7d3b", "#ffffff"], Galway: ["#7a1f3d", "#ffffff"], Kerry: ["#0a7d3b", "#f6c400"], Kildare: ["#ffffff", "#ffffff"], Kilkenny: ["#111111", "#f6a800"], Laois: ["#1f5aa6", "#ffffff"], Leitrim: ["#0a7d3b", "#f6c400"], Limerick: ["#0a7d3b", "#ffffff"], Longford: ["#1f5aa6", "#f6c400"], Louth: ["#d0102b", "#ffffff"], Mayo: ["#0a7d3b", "#d0102b"], Meath: ["#0a7d3b", "#f6c400"], Monaghan: ["#ffffff", "#1f5aa6"], Offaly: ["#0a7d3b", "#f6c400"], Roscommon: ["#f2dd6e", "#1f5aa6"], Sligo: ["#111111", "#ffffff"], Tipperary: ["#1f5aa6", "#f6c400"], Tyrone: ["#ffffff", "#d0102b"], Waterford: ["#ffffff", "#1f5aa6"], Westmeath: ["#7a1f3d", "#ffffff"], Wexford: ["#5b2a86", "#f6c400"], Wicklow: ["#1f5aa6", "#f6c400"] };
const DAILY_W = [1, 1, 2, 3, 3];
const K = 100;
const THRESHOLD = 550; // a five-round score over 55% counts for the county league
const GAME_URL = location.origin;
const IRL = [[-10.7, 51.38], [-5.4, 55.45]];
const TILES = "https://tiles.maps.eox.at/wmts/1.0.0/s2cloudless-2020_3857/default/g/{z}/{y}/{x}.jpg";
const ATTR = '<a href="https://s2maps.eu" target="_blank" rel="noopener">Sentinel-2 cloudless</a> by EOX IT Services GmbH (contains modified Copernicus Sentinel data 2020)';

/* ---------- dates: local calendar day, game #1 = 1 Dec 2026 ---------- */
const pad = n => String(n).padStart(2, "0");
function dayKey(off) { const d = new Date(); d.setDate(d.getDate() + (off || 0)); return d.getFullYear() + "-" + pad(d.getMonth() + 1) + "-" + pad(d.getDate()); }
function dayNoOf(key) { const [y, m, d] = key.split("-").map(Number); return Math.round((Date.UTC(y, m - 1, d) - Date.UTC(2026, 11, 1)) / 864e5) + 1; }
const TODAY = dayKey(0), YEST = dayKey(-1), dayNo = dayNoOf(TODAY);
const MONTHS = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];
const shortDate = k => { const [, m, d] = k.split("-").map(Number); return d + " " + MONTHS[m - 1]; };

/* ---------- local store ---------- */
const LS = "craicthemap.v2";
function load() { try { return JSON.parse(localStorage.getItem(LS)) || {}; } catch (e) { return {}; } }
let store = Object.assign({ hist: {}, base: {}, county: null, countyLocked: false, daily: null }, load());
function save() { try { localStorage.setItem(LS, JSON.stringify(store)); } catch (e) { } }

/* ---------- geometry and scoring ---------- */
function hav(a, b, c, d) { const R = 6371, r = Math.PI / 180, dl = (c - a) * r, dn = (d - b) * r; const h = Math.sin(dl / 2) ** 2 + Math.cos(a * r) * Math.cos(c * r) * Math.sin(dn / 2) ** 2; return 2 * R * Math.asin(Math.sqrt(h)); }
function inRing(x, y, ring) { let ins = false; for (let i = 0, j = ring.length - 1; i < ring.length; j = i++) { const [xi, yi] = ring[i], [xj, yj] = ring[j]; if (((yi > y) !== (yj > y)) && (x < (xj - xi) * (y - yi) / (yj - yi) + xi)) ins = !ins; } return ins; }
function inPoly(lon, lat, g) { const polys = g.type === "Polygon" ? [g.coordinates] : g.coordinates; return polys.some(p => inRing(lon, lat, p[0]) && !p.slice(1).some(h => inRing(lon, lat, h))); }
let COUNTIES = null;
function countyAt(lon, lat) { if (!COUNTIES) return null; const f = COUNTIES.features.find(c => inPoly(lon, lat, c.geometry)); return f ? f.properties : null; }
const provOf = c => Object.keys(PROV).find(p => PROV[p].includes(c));
const closeness = km => km <= 5 ? 100 : Math.round(100 * Math.exp(-(km - 5) / K)); // full marks within 5 km, then decay from that edge
function score(km, guessC, place) {
  let s = closeness(km), bonus = "";
  if (guessC) {
    if (guessC.n === place.county && s < 80) { const f = Math.max(s, 30); if (f > s) { bonus = "county"; s = Math.min(80, f); } }
    else if (guessC.p === provOf(place.county) && s < 10) { bonus = "province"; s = 10; }
  }
  return { s, bonus };
}
const multFor = s => Math.round((0.5 + s / 100) * 100) / 100; // bonus round: x0.5 (way off) to x1.5 (spot on); break-even about 75 km

/* ---------- game selection ---------- */
/* Daily games come from schedule.js, which stops a place coming back for at least SCHEDULE.window days. */
const SCHEDULE = window.CTM_SCHEDULE.makeSchedule(window.PLACES_RAW, window.BONUS_RAW);
const BY_NAME = new Map(PLACES.concat(BONUS).map(p => [p.en, p]));
const gameFor = n => SCHEDULE.day(n).map(en => BY_NAME.get(en));
const pickDaily = n => gameFor(n).slice(0, 5);
const pickBonus = n => gameFor(n)[5];
function pickPractice(cat) {
  const pool = PLACES.filter(p => cat === "all" || p.cat === cat).map(p => [Math.random(), p]).sort((a, b) => a[0] - b[0]).map(x => x[1]).slice(0, 5);
  return pool.sort((a, b) => a.lvl - b.lvl);
}
const catCount = c => PLACES.filter(p => c === "all" || p.cat === c).length;

/* ---------- state ---------- */
let st, ga = false;
function newDaily() { st = { mode: "daily", game: pickDaily(dayNo), bonusPlace: pickBonus(dayNo), w: DAILY_W.slice(), round: 0, guesses: [], pending: null, revealed: false, phase: "play" }; }
function newPractice(cat) { const g = pickPractice(cat); st = { mode: "practice", cat, game: g, w: g.map(() => 1), round: 0, guesses: [], pending: null, revealed: false, phase: "play" }; }
const inBonus = () => st.round === 5;
const baseScore = () => st.guesses.slice(0, 5).reduce((a, g) => a + (g ? g.pts : 0), 0);
const mult = () => (st.guesses[5] && st.guesses[5].mult) || 1;
const total = () => Math.min(1500, Math.round(baseScore() * mult()));
const maxBase = () => st.w.slice(0, 5).reduce((a, b) => a + b, 0) * 100;

/* ---------- map ---------- */
let map, mapReady = false, markers = [], tileErrors = 0;
function initMap() {
  map = new maplibregl.Map({
    container: "map",
    style: {
      version: 8,
      sources: { sat: { type: "raster", tiles: [TILES], tileSize: 256, maxzoom: 14, attribution: ATTR } },
      layers: [{ id: "bg", type: "background", paint: { "background-color": "#0b2f36" } }, { id: "sat", type: "raster", source: "sat", paint: { "raster-saturation": 0.1, "raster-contrast": 0.08 } }]
    },
    bounds: IRL, fitBoundsOptions: { padding: pad4() },
    maxBounds: [[-16, 49.5], [-1.5, 57.5]], minZoom: 4.5, maxZoom: 15,
    dragRotate: false, pitchWithRotate: false, touchPitch: false, doubleClickZoom: false,
    attributionControl: { compact: true }
  });
  map.touchZoomRotate.disableRotation();
  map.keyboard.disableRotation();
  map.addControl(new maplibregl.NavigationControl({ showCompass: false }), "bottom-right");
  map.on("load", () => {
    mapReady = true; addCounties(); drawMarks();
    if (st && st.phase === "play" && !st.revealed) resetView();
    const at = document.querySelector(".maplibregl-ctrl-attrib"); if (at) { at.classList.remove("maplibregl-compact-show"); at.removeAttribute("open"); }
  });
  map.on("click", e => tap(e.lngLat.lng, e.lngLat.lat));
  map.on("error", e => { // no satellite tiles (offline or blocked): fall back to plain green counties
    if (e && e.sourceId === "sat" && ++tileErrors === 6 && map.getLayer("cfill")) map.setPaintProperty("cfill", "fill-opacity", 0.9);
  });
}
function pad4() {
  const c = $("clue"), m = $("map"), H = m.clientHeight || 300, W = m.clientWidth || 300;
  const top = Math.min(c && c.offsetHeight ? c.offsetHeight + 16 : 80, H * 0.4), side = Math.min(48, W * 0.08);
  return { top, bottom: Math.min(48, H * 0.1), left: side, right: side };
}
function addCounties() {
  if (!mapReady || !COUNTIES || map.getSource("counties")) return;
  map.addSource("counties", { type: "geojson", data: COUNTIES });
  map.addSource("lines", { type: "geojson", data: { type: "FeatureCollection", features: [] } });
  map.addLayer({ id: "cfill", type: "fill", source: "counties", paint: { "fill-color": "#86b85a", "fill-opacity": tileErrors >= 6 ? 0.9 : 0 } });
  map.addLayer({ id: "ctarget", type: "fill", source: "counties", filter: ["==", ["get", "n"], ""], paint: { "fill-color": "#ffd166", "fill-opacity": 0.32 } });
  map.addLayer({ id: "cline", type: "line", source: "counties", paint: { "line-color": "#ffffff", "line-opacity": 0.4, "line-width": ["interpolate", ["linear"], ["zoom"], 5, 0.5, 9, 1.4] } });
  map.addLayer({ id: "glines", type: "line", source: "lines", layout: { "line-cap": "round" }, paint: { "line-color": "#ffffff", "line-width": 2.5, "line-dasharray": [1.5, 1.5] } });
}
function pinEl(label) {
  const el = document.createElement("div"); el.className = "pin";
  el.innerHTML = `<svg viewBox="0 0 30 40"><path d="M15 39C8 28 2 22 2 14a13 13 0 0 1 26 0c0 8-6 14-13 25z" fill="#fff" stroke="#10231f" stroke-width="2"/><circle cx="15" cy="14" r="${label ? 0 : 4.5}" fill="#10231f"/></svg>${label ? `<div class="pinno">${esc(label)}</div>` : ""}`;
  return el;
}
function ansEl() { const el = document.createElement("div"); el.className = "ans"; return el; }
function drawMarks() {
  if (!map || !st) return;
  markers.forEach(m => m.remove()); markers = [];
  const all = st.phase === "final" || st.phase === "offer";
  const list = all ? st.guesses.map((gs, i) => ({ gs, p: st.game[i], i })) : (st.revealed ? [{ gs: st.guesses[st.round], p: st.game[st.round], i: st.round }] : []);
  list.forEach(({ gs, p, i }) => {
    if (!gs || !p) return;
    markers.push(new maplibregl.Marker({ element: ansEl() }).setLngLat([p.lon, p.lat]).addTo(map));
    markers.push(new maplibregl.Marker({ element: pinEl(all ? (i === 5 ? "B" : String(i + 1)) : ""), anchor: "bottom" }).setLngLat([gs.lon, gs.lat]).addTo(map));
  });
  if (!st.revealed && st.pending && !all) markers.push(new maplibregl.Marker({ element: pinEl(""), anchor: "bottom" }).setLngLat([st.pending.lon, st.pending.lat]).addTo(map));
  if (mapReady && map.getSource("lines")) {
    map.getSource("lines").setData({ type: "FeatureCollection", features: list.filter(x => x.gs).map(({ gs, p }) => ({ type: "Feature", geometry: { type: "LineString", coordinates: [[gs.lon, gs.lat], [p.lon, p.lat]] } })) });
    map.setFilter("ctarget", ["==", ["get", "n"], st.revealed && !all ? st.game[st.round].county : ""]);
  }
}
let lastFit = null; // the guess and the answer, so the view can follow the layout as the panel changes
function fitTo(points, maxZoom, duration) {
  if (!map || !points.length) return;
  lastFit = { points, maxZoom };
  const b = new maplibregl.LngLatBounds(points[0], points[0]); points.forEach(p => b.extend(p));
  requestAnimationFrame(() => {
    map.resize(); if ($("map").clientHeight < 50) return;
    // extra room on top for the pin (it stands 40px above its point), and on the right for the zoom buttons
    const pd = pad4(), m = $("map"), side = Math.min(48, m.clientWidth * 0.1);
    map.fitBounds(b, { padding: { top: pd.top + 40, bottom: Math.max(pd.bottom, 28), left: side, right: side + 52 }, maxZoom: maxZoom || 9, duration: duration == null ? 700 : duration });
  });
}
function resetView() { if (map) requestAnimationFrame(() => { map.resize(); if ($("map").clientHeight < 50) return; map.fitBounds(IRL, { padding: pad4(), duration: 500 }); }); }
let touched = false; // until the player moves the map, keep the whole island in view as the layout settles
new ResizeObserver(() => {
  if (touched || !st || st.phase !== "play") return;
  if (!st.revealed) resetView(); else if (lastFit) fitTo(lastFit.points, lastFit.maxZoom, 300);
}).observe($("map"));
$("map").addEventListener("pointerdown", () => { touched = true; }, { passive: true });

/* ---------- flow ---------- */
function toast(t) { const el = $("toast"); el.textContent = t; el.hidden = !t; }
function tap(lon, lat) {
  if (!st || st.revealed || st.phase !== "play") return;
  st.pending = { lon, lat }; drawMarks(); render();
}
function lockIn() {
  if (!st.pending) return;
  const p = st.game[st.round], g = st.pending, km = hav(g.lat, g.lon, p.lat, p.lon);
  if (inBonus()) { const s = closeness(km); st.guesses[5] = { lon: g.lon, lat: g.lat, km, s, mult: multFor(s), pts: 0 }; }
  else { const { s, bonus } = score(km, countyAt(g.lon, g.lat), p); st.guesses[st.round] = { lon: g.lon, lat: g.lat, km, s, pts: s * st.w[st.round], bonus }; }
  st.revealed = true; st.pending = null; touched = false; render(); drawMarks();
  fitTo([[g.lon, g.lat], [p.lon, p.lat]], 10);
}
function next() {
  if (st.round === 4 && st.mode === "daily" && st.phase === "play") { st.phase = "offer"; render(); drawMarks(); resetView(); return; }
  if (st.round >= 4) return finish();
  st.round++; st.revealed = false; touched = false; lastFit = null; render(); drawMarks(); resetView();
}
function acceptBonus() { touched = false; lastFit = null; st.game[5] = st.bonusPlace; st.w[5] = 0; st.round = 5; st.revealed = false; st.phase = "play"; render(); drawMarks(); resetView(); }
function finish() {
  if (st.mode === "daily" && window.Suite) Suite.finish("craic", total(), 2500);
  st.phase = "final"; render(); drawMarks();
  fitTo(st.guesses.flatMap((g, i) => g ? [[g.lon, g.lat], [st.game[i].lon, st.game[i].lat]] : []), 8);
  if (st.mode !== "daily") return;
  store.hist[TODAY] = total(); store.base[TODAY] = baseScore(); store.daily = { date: TODAY, st };
  save();
  api("/api/play", { id: pid(), day: TODAY, base: Math.max(0, Math.min(1000, Math.round(baseScore()))), county: store.county || "" }).catch(() => { });
  pushScore();
  if (!store.county && baseScore() > THRESHOLD) setTimeout(() => openSheet("league"), 1200);
}
function goToday() {
  if (store.daily && store.daily.date === TODAY && store.daily.st) { st = store.daily.st; if (!st.phase) st.phase = "final"; }
  else if (!st || st.mode !== "daily") newDaily();
  closeSheet(); render(); drawMarks();
  if (st.phase === "final") fitTo(st.guesses.flatMap((g, i) => g && st.game[i] ? [[g.lon, g.lat], [st.game[i].lon, st.game[i].lat]] : []), 8); else resetView();
}
function startPractice(cat) { newPractice(cat); closeSheet(); render(); drawMarks(); resetView(); }
function streaks() {
  const days = Object.keys(store.hist).sort(); let best = 0, run = 0, prev = null;
  days.forEach(k => { run = (prev && dayNoOf(k) - dayNoOf(prev) === 1) ? run + 1 : 1; best = Math.max(best, run); prev = k; });
  let cur = 0; const last = days[days.length - 1];
  if (last === TODAY || last === YEST) { cur = 1; for (let i = days.length - 1; i > 0; i--) { if (dayNoOf(days[i]) - dayNoOf(days[i - 1]) === 1) cur++; else break; } }
  return { cur, best, played: days.length, avg: days.length ? Math.round(days.reduce((a, k) => a + store.hist[k], 0) / days.length) : 0, top: days.length ? Math.max(...days.map(k => store.hist[k])) : 0 };
}

/* ---------- league (server API) ---------- */
let league = null, leagueState = "loading", leagueTab = "wtd", geoMsg = "", geoGuess = null;
function pid() {
  if (!store.pid) { store.pid = crypto.randomUUID ? crypto.randomUUID() : "10000000-1000-4000-8000-100000000000".replace(/[018]/g, c => (c ^ crypto.getRandomValues(new Uint8Array(1))[0] & 15 >> c / 4).toString(16)); save(); }
  return store.pid;
}
async function api(path, body) {
  const r = await fetch(path, body ? { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(body) } : {});
  const j = await r.json().catch(() => ({})); if (!r.ok) throw new Error(j.error || "HTTP " + r.status); return j;
}
async function loadLeague() {
  const t = setTimeout(() => { if (leagueState === "loading") { leagueState = "slow"; refreshSheet(); } }, 10000);
  try { league = await api("/api/league?day=" + TODAY); leagueState = "ok"; } catch (e) { if (!league) leagueState = "error"; }
  clearTimeout(t); refreshSheet();
}
async function initLeague() {
  try {
    const p = await api("/api/player/" + pid());
    if (p.county) { store.county = p.county; store.countyLocked = !!p.locked; save(); }
    else if (store.county) { store.countyLocked = false; save(); await api("/api/player", { id: pid(), county: store.county }); }
    if (store.county && (TODAY in store.hist)) await pushScore();
  } catch (e) { }
  render(); loadLeague();
}
let writing = Promise.resolve();
function pushScore() {
  if (!store.county || !(TODAY in store.hist)) return writing;
  const sc = Math.max(0, Math.min(1500, Math.round(store.hist[TODAY])));
  const base = Math.max(0, Math.min(1000, Math.round(store.base[TODAY] != null ? store.base[TODAY] : Math.min(1000, sc))));
  writing = writing.then(async () => {
    try {
      await api("/api/player", { id: pid(), county: store.county });
      const r = await api("/api/score", { id: pid(), day: TODAY, score: sc, base });
      if (r.counted) store.countyLocked = true;
      save(); loadLeague(); render();
    } catch (e) { }
  });
  return writing;
}
function setCounty(c) {
  if (store.countyLocked) return;
  store.county = c; save();
  writing = writing.then(async () => {
    try { const r = await api("/api/player", { id: pid(), county: c }); if (r.locked && r.county !== c) { store.county = r.county; store.countyLocked = true; save(); refreshSheet(); render(); } } catch (e) { }
  });
  if (TODAY in store.hist) pushScore();
  refreshSheet(); render(); $("sheetBody").parentElement.scrollTop = 0;
}
function useLocation() {
  if (!navigator.geolocation) { geoMsg = "Your browser can't share its location. Pick from the list instead."; refreshSheet(); return; }
  geoMsg = "Finding you…"; refreshSheet();
  navigator.geolocation.getCurrentPosition(pos => {
    const c = countyAt(pos.coords.longitude, pos.coords.latitude);
    if (c && ALL_COUNTIES.includes(c.n)) { geoGuess = c.n; geoMsg = `Looks like you're in Co. ${cName(c.n)}. Tap it below to confirm, or pick another county.`; }
    else geoMsg = "You don't seem to be in Ireland right now. Pick your county from the list.";
    refreshSheet();
  }, () => { geoMsg = "Location wasn't shared. Pick your county from the list."; refreshSheet(); }, { timeout: 10000, maximumAge: 600000 });
}

/* ---------- sheets ---------- */
let sheet = null;
function openSheet(k) { sheet = k; $("sheet").hidden = false; refreshSheet(); $("sheetBody").parentElement.scrollTop = 0; if (k === "league") loadLeague(); }
function closeSheet() { sheet = null; $("sheet").hidden = true; }
$("sheetX").onclick = closeSheet;
$("sheet").addEventListener("click", e => { if (e.target.id === "sheet") closeSheet(); });
document.addEventListener("keydown", e => { if (e.key === "Escape" && sheet) closeSheet(); });
function refreshSheet() {
  if (!sheet) return; const b = $("sheetBody");
  b.innerHTML = ({ stats: statsHTML, yest: yestHTML, practice: practiceHTML, league: leagueHTML, menu: menuHTML, how: howHTML })[sheet]();
  b.querySelectorAll("[data-cat]").forEach(el => el.onclick = () => startPractice(el.dataset.cat));
  b.querySelectorAll("[data-county]").forEach(el => el.onclick = () => setCounty(el.dataset.county));
  b.querySelectorAll("[data-tab]").forEach(el => el.onclick = () => { leagueTab = el.dataset.tab; refreshSheet(); });
  b.querySelectorAll("[data-today]").forEach(el => el.onclick = goToday);
  b.querySelectorAll("[data-open]").forEach(el => el.onclick = () => openSheet(el.dataset.open));
  const g = b.querySelector("#geo"); if (g) g.onclick = useLocation;
  const ch = b.querySelector("#chg"); if (ch) ch.onclick = () => { store.county = null; save(); refreshSheet(); };
}
function statsHTML() {
  const s = streaks(), last = []; for (let i = 13; i >= 0; i--) { const k = dayKey(-i); last.push({ k, v: store.hist[k] }); }
  return `<h2>Your stats</h2><div class="tiles"><div class="tile"><b>${s.cur}</b><span>Day streak</span></div><div class="tile"><b>${s.best}</b><span>Best streak</span></div><div class="tile"><b>${s.played}</b><span>Games</span></div><div class="tile"><b>${s.avg ? fmt(s.avg) : "–"}</b><span>Average</span></div><div class="tile"><b>${s.top ? fmt(s.top) : "–"}</b><span>Best</span></div></div>
  <h3>Last 14 days</h3><div class="spark" aria-label="Daily scores for the last 14 days">${last.map(d => `<i class="${d.v == null ? "none" : d.k === TODAY ? "today" : ""}" style="height:${d.v == null ? 0 : Math.max(3, d.v / 15)}%" title="${d.k}: ${d.v == null ? "not played" : d.v}"></i>`).join("")}</div>
  <p class="foot">Scores include the bonus round, so the top is 1,500. Only the daily game counts towards your streak. Stats are kept on this device.</p>`;
}
const nm = p => ga ? p.ga : p.en, alt = p => ga ? p.en : p.ga;
function learnList(game, guesses) {
  return `<ul class="learn">${game.map((p, i) => {
    if (!p) return ""; const g = guesses && guesses[i], b = i === 5;
    const right = g ? (b ? "×" + g.mult.toFixed(2) : g.pts + " pts") : "Co. " + esc(cName(p.county));
    return `<li><span class="i${b ? " b" : ""}">${b ? "B" : i + 1}</span><span><b>${esc(nm(p))}</b> · <i>${esc(alt(p))}</i></span><span class="r">${right}</span><span class="d">${g ? `${Math.round(g.km)} km off · ` : ""}Co. ${esc(cName(p.county))}. ${esc(p.ety)}</span><span class="d">${esc(p.fact)}</span></li>`;
  }).join("")}</ul>`;
}
function yestHTML() {
  const g = gameFor(dayNo - 1), mine = store.hist[YEST];
  return `<h2>Yesterday's answers</h2><p class="fact">Craic the Map #${dayNo - 1}${mine != null ? ` · you scored <b>${fmt(mine)}</b>` : " · you didn't play"}</p>${learnList(g, null)}`;
}
function practiceHTML() {
  return `<h2>Practice</h2><p class="fact">Five random places from one category, easiest first. Practice doesn't count for your streak or the county league.</p><div class="cats">${Object.keys(CATS_PL).map(c => `<button class="chip" data-cat="${c}">${CATS_PL[c]} <span class="n">${catCount(c)}</span></button>`).join("")}</div>`;
}
function menuHTML() {
  return `<h2>More</h2><div class="menu">${st && st.mode !== "daily" ? `<button class="btn alt" data-today>Back to today's game</button>` : ""}<button class="btn ghost" data-open="practice">Practice by category</button><button class="btn ghost" data-open="yest">Yesterday's answers</button><button class="btn ghost" data-open="how">How to play</button><a class="btn ghost" href="/spot/">⚽ Spot the Ball (new game)</a><a class="btn ghost" href="/focal/">🗣️ Cúpla Focal (new word game)</a><a class="btn ghost" href="/gander/">👀 Have a Gander (new landmark game)</a><a class="btn ghost" href="/meas/">📏 Meas (new numbers game)</a></div><p class="foot">Satellite imagery: Sentinel-2 cloudless by EOX (contains modified Copernicus Sentinel data). Irish names from the Placenames Database of Ireland, logainm.ie.</p>`;
}
function howHTML() {
  return `<h2>How to play</h2><p>Each day there are five Irish places, from easy (cities) to hard (old forts and lakes). Find each one on the satellite map, tap to drop your pin, then press <b>Sin é</b> (that's it).</p><h3>Scoring</h3><p>Closer is better: within 5 km scores 100, 10 km about 95, 50 km about 64. Landing in the right county is worth at least 30. Rounds 3 to 5 count double and triple, for 1,000 in total.</p><h3>Bonus round</h3><p>After round 5 you can take on one very hard place. Your whole score is on the line and gets multiplied by how close you get: up to ×1.5 for a bullseye, ×1.0 at about 75 km, and down to ×0.5 if you're way off. It's optional, so only gamble if you're feeling lucky.</p><h3>County league</h3><p>Pick the county you play for. A daily game counts for your county when you score over 550 in the five main rounds. Your county's score is the average of its counted games, so a small county can beat Dublin.</p>`;
}
function rangeLabel(r) { if (!r) return ""; return r[0] === r[1] ? shortDate(r[0]) : `${shortDate(r[0])} to ${shortDate(r[1])}`; }
function leagueHTML() {
  let h = `<h2>County league</h2>`;
  if (!store.county) {
    h += `<p class="fact">Pick the county you play for. It can be where you live or where you're from. You can change it until your first counted score, then it's locked for the season.</p><button class="chip" id="geo">📍 Use my location</button>${geoMsg ? `<div class="note">${esc(geoMsg)}</div>` : ""}${pickerHTML()}`;
    return h;
  }
  const TABS = { today: "Today", wtd: "Week", mtd: "Month", m3: "3 months" };
  h += `<div class="seg" role="tablist">${Object.entries(TABS).map(([k, v]) => `<button role="tab" data-tab="${k}" aria-pressed="${leagueTab === k}">${v}</button>`).join("")}</div>`;
  if (leagueState === "loading" || leagueState === "slow") return h + `<p class="fact">${leagueState === "slow" ? "The league is waking up. This can take half a minute on the first visit." : "Loading the league…"}</p>`;
  if (leagueState === "error" || !league) return h + `<p class="fact">The league couldn't be loaded just now. Try again in a minute.</p>`;
  const rows = (league.tables && league.tables[leagueTab]) || [];
  h += `<p class="range">${rangeLabel(league.ranges && league.ranges[leagueTab])} · average score per counted game</p>`;
  const have = new Map(rows.map(r => [r.c, r]));
  const ranked = rows.slice().sort((a, b) => b.avg - a.avg);
  const rest = ALL_COUNTIES.filter(c => !have.has(c)).sort((a, b) => cName(a).localeCompare(cName(b)));
  const top = ranked.length ? ranked[0].avg : 1, low = ranked.length ? Math.max(0, ranked[ranked.length - 1].avg - 120) : 0;
  const myRank = ranked.findIndex(r => r.c === store.county), mine = have.get(store.county);
  h += `<div class="mine"><div style="flex:1"><div class="fact" style="margin:0">You play for</div><b style="font-size:18px">Co. ${esc(cName(store.county))}</b>${store.countyLocked ? "" : ` <button class="chip" id="chg" style="min-height:32px;padding:2px 10px;margin-left:4px">Change</button>`}</div><div class="big" style="text-align:right">${mine ? `${ordinal(myRank + 1)}<small> of ${ranked.length}</small>` : `<small>No scores yet</small>`}</div></div>`;
  if (!ranked.length) h += `<p class="fact">No counted scores ${leagueTab === "today" ? "yet today" : "in this period yet"}. Score over 550 in today's game to get your county on the board.</p>`;
  h += `<ol class="lt">` + ranked.map((r, i) => barRow(r.c, i + 1, r, top, low)).join("") + rest.map(c => barRow(c, "", null, top, low)).join("") + `</ol>`;
  if (!(TODAY in store.hist)) h += `<div class="sticky"><button class="btn wide" data-today>Play today's game</button></div>`;
  h += `<p class="foot">A game counts for your county when you score over 550 in the five main rounds. The bonus round can lift a score to 1,500. November figures are sample data for testing.</p>`;
  return h;
}
function ordinal(n) { const s = ["th", "st", "nd", "rd"], v = n % 100; return n + (s[(v - 20) % 10] || s[v] || s[0]); }
function barRow(c, rank, r, top, low) {
  const [c1, c2] = COLOURS[c] || ["#888", "#ccc"];
  const w = r ? Math.max(6, Math.round(100 * (r.avg - low) / Math.max(1, top - low))) : 100;
  return `<li class="${c === store.county ? "me" : ""}"><span class="rk">${rank}</span><span class="nm">${esc(cName(c))}${r ? `<span>${r.players} player${r.players === 1 ? "" : "s"}</span>` : ""}</span><span class="v">${r ? fmt(r.avg) : "–"}</span><span class="bar${r ? "" : " none"}" style="--c1:${c1};--c2:${c2};width:${w}%" aria-hidden="true"></span></li>`;
}
function pickerHTML() {
  return Object.entries(PROV).map(([p, cs]) => `<h3>${p}</h3><div class="prov">${cs.map(c => `<button class="chip" data-county="${c}" aria-pressed="${store.county === c || (!store.county && geoGuess === c)}" ${store.countyLocked ? "disabled" : ""}>${esc(cName(c))}</button>`).join("")}</div>`).join("");
}

/* ---------- render ---------- */
const emo = s => s >= 95 ? "🎯" : s >= 80 ? "🟢" : s >= 60 ? "🟡" : s >= 30 ? "🟠" : "🔴";
function verdict(t) { return t >= 900 ? "Savage. You know every boreen." : t >= 750 ? "Grand job, a proper local." : t >= 550 ? "Not bad at all." : t >= 300 ? "Bit of a tourist today." : "Were you looking at the right island?"; }
const HEART = { "#f6c400": "💛", "#ffffff": "🤍", "#f47b20": "🧡", "#d0102b": "❤️", "#0a7d3b": "💚", "#1f5aa6": "💙", "#111111": "🖤", "#6cace4": "🩵", "#0b2a5b": "💙", "#7a1f3d": "🤎", "#f6a800": "💛", "#f2dd6e": "💛", "#5b2a86": "💜" };
const hearts = c => { const [a, b] = COLOURS[c] || []; return (HEART[a] || "") + (b && b !== a ? HEART[b] || "" : ""); };
const bonusDelta = () => total() - baseScore();
const signed = n => (n >= 0 ? "+" : "−") + fmt(Math.abs(n));
function verdictEmoji(t) { return t >= 900 ? "🤩" : t >= 750 ? "😎" : t >= 550 ? "🙂" : t >= 300 ? "🧳" : "🙈"; }
function shareText() {
  const s = streaks(), b = st.guesses[5], d = bonusDelta();
  const lines = [`☘️ Craic the Map #${dayNo} 🇮🇪`, st.guesses.slice(0, 5).map(g => emo(g.s)).join("")];
  if (b) lines.push(`🎲 Bonus ×${b.mult.toFixed(2)} ${d >= 0 ? "📈" : "📉"} ${signed(d)}`);
  lines.push(`🏆 ${fmt(total())} points`);
  if (store.county) lines.push(`${hearts(store.county)} Playing for Co. ${cName(store.county)}`);
  if (s.cur > 1) lines.push(`🔥 ${s.cur}-day streak`);
  lines.push(`${verdictEmoji(baseScore())} ${verdict(baseScore())}`, `👉 Can you beat me? ${GAME_URL}`);
  return lines.join("\n");
}
// wa.me mangles emoji on its redirect, so go straight to the app on phones and to api.whatsapp.com elsewhere
const isPhone = /Android|iPhone|iPad|iPod/i.test(navigator.userAgent);
const waLink = () => (isPhone ? "whatsapp://send?text=" : "https://api.whatsapp.com/send?text=") + encodeURIComponent(shareText());
const stars = l => "★".repeat(Math.min(5, l)) + "☆".repeat(Math.max(0, 5 - l));
// On phones the place info starts folded so the map keeps room for your pin and the answer;
// on a laptop it sits open beside the map. Either way the player can open or close it.
const wide = () => matchMedia("(min-width:860px)").matches;
let infoOpen = null; // the player's own choice this game, once they've toggled it
function info(p) {
  const open = infoOpen == null ? wide() : infoOpen;
  return `<details class="info" id="info"${open ? " open" : ""}><summary><span class="ga" lang="ga">${esc(p.ga)}</span><span class="more">${open ? "Hide" : "The name &amp; a fact"}</span></summary><p><b>The name:</b> ${esc(p.ety)}</p><p><b>Did you know?</b> ${esc(p.fact)}</p><a href="https://www.logainm.ie/en/s?txt=${encodeURIComponent(p.ga)}" target="_blank" rel="noopener">More about this name on logainm.ie</a></details>`;
}
function clueHTML() {
  if (st.phase !== "play") return "";
  const p = st.game[st.round], b = inBonus();
  return `<div class="cluecard drop"><div class="num${b ? " b" : ""}">${b ? "<div><small>BONUS</small>🎲</div>" : `<div><small>Q</small>${st.round + 1}</div>`}</div><div style="flex:1"><div class="name">${esc(nm(p))}</div><div class="sub"><span class="tag${b ? " b" : ""}">${CAT[p.cat]}</span>${b ? "×0.5 to ×1.5" : `<span class="stars" aria-label="Difficulty ${p.lvl} of 5">${stars(p.lvl)}</span> · up to ${100 * st.w[st.round]}`}</div></div><div class="pips" aria-hidden="true">${pipsHTML()}</div></div>`;
}
function scoreLine() {
  return `<div class="score">${fmt(st.round === 5 ? baseScore() : baseScore())} <span>/ ${fmt(maxBase())} · ${st.mode === "daily" ? "Day " + dayNo : "Practice"}</span></div>`;
}
function panelHTML() {
  const daily = st.mode === "daily";
  if (st.phase === "offer") {
    return `<div class="offer drop"><h2>🎲 Bonus round?</h2><p>One very hard place, and your <b>${fmt(baseScore())}</b> is on the line. Land within about 75 km to win points. Miss by more and you lose them, down to half your score.</p><div class="scale"><span>Way off ×0.5</span><span>~75 km ×1.0</span><span>Spot on ×1.5</span></div><div class="scalebar"></div><div class="end" style="margin-top:12px"><button class="btn" id="bonusYes">Risk it 🎲</button><button class="btn ghost" id="bonusNo">No thanks, keep ${fmt(baseScore())}</button></div></div>`;
  }
  if (st.phase === "final") return finalHTML();
  const p = st.game[st.round], g = st.guesses[st.round];
  if (!st.revealed) {
    return `<div class="row">${scoreLine()}<button class="btn sine" id="go" ${st.pending ? "" : "disabled"} aria-label="Sin é: lock in your guess">Sin é</button></div><p class="fact" style="font-size:13px">${st.pending ? "Happy with that? Press Sin é (that's it), or tap again to move your pin." : "Tap the map to drop your pin. Pinch or use + and − to zoom."}</p>${daily ? "" : `<p class="foot" style="margin-top:4px">Practice: ${esc(CATS_PL[st.cat])} · <a href="#" id="toToday" style="color:inherit">back to today's game</a></p>`}`;
  }
  const lastLabel = st.round < 4 ? "Next place" : (st.round === 4 && daily ? "Next" : "See my score");
  if (inBonus()) {
    return `<div class="drop"><div class="row"><div><div class="mult"${bonusDelta() < 0 ? ' style="color:#d64545"' : ""}>×${g.mult.toFixed(2)}</div><p style="margin:2px 0 0"><b>${g.km < 1 ? "Under 1 km" : fmt(g.km) + " km"}</b> off. ${bonusDelta() >= 0 ? "Nice gamble!" : "Ouch, that cost you."}</p></div><div style="text-align:right"><div class="pts">${fmt(total())}</div><div class="fact" style="font-weight:800;color:${bonusDelta() < 0 ? "#d64545" : "var(--good)"}">${signed(bonusDelta())} points</div></div></div><p>${esc(p.en)} is in Co. ${esc(cName(p.county))}.</p>${info(p)}<div class="sticky"><button class="btn wide" id="go">See my score</button></div></div>`;
  }
  const w = st.w[st.round];
  return `<div class="drop"><div class="row"><div class="pts">${g.pts} <small>points${w > 1 ? ` (${g.s} × ${w})` : ""}</small></div>${scoreLine()}</div><p><b>${g.km < 1 ? "Under 1 km" : fmt(g.km) + " km"}</b> off. ${esc(p.en)} is in Co. ${esc(cName(p.county))}.${g.bonus ? ` You got the ${g.bonus} bonus.` : ""}</p>${info(p)}<div class="sticky"><button class="btn wide" id="go">${lastLabel}</button></div></div>`;
}
// The after-game pop-up now lives in suite.js: it sends the player on to the next game
// they haven't played today, and shows the full set when all five are done.
function finalHTML() {
  const daily = st.mode === "daily", s = streaks(), b = st.guesses[5], base = baseScore();
  let h = `<div class="drop"><div class="row" style="align-items:flex-end"><div class="pts" style="font-size:46px">${fmt(daily ? total() : base)} <small>/ ${daily ? (b ? "1,500" : "1,000") : fmt(maxBase())}</small></div>${b ? `<div class="mult" style="font-size:26px${bonusDelta() < 0 ? ";color:#d64545" : ""}">${signed(bonusDelta())}</div>` : ""}</div><p>${daily ? verdict(base) : `Practice: ${esc(CATS_PL[st.cat])}`}${b ? ` ${fmt(base)} before the bonus (×${b.mult.toFixed(2)}).` : ""}${daily && s.cur > 0 ? ` · 🔥 ${s.cur}-day streak` : ""}</p>`;
  if (daily) {
    const counts = base > THRESHOLD;
    h += store.county
      ? `<div class="status${counts ? "" : " no"}">${counts ? `✓ Counts for Co. ${esc(cName(store.county))} in the league.` : `You needed over 550 in the five main rounds for this to count for Co. ${esc(cName(store.county))}. Next time!`}</div>`
      : `<div class="status${counts ? "" : " no"}">${counts ? "Over 550, so this can count for your county." : "Score over 550 in the main rounds to count for a county."} <a href="#" id="toLeague2" style="color:inherit;font-weight:800">Pick your county</a></div>`;
    h += `<div class="share" id="sharetxt">${esc(shareText())}</div><div class="end"><a class="btn wa" id="wa" href="${waLink()}" target="_blank" rel="noopener">WhatsApp</a>${navigator.share ? `<button class="btn alt" id="nshare">Share…</button>` : ""}<button class="btn alt" id="copy">Copy</button></div><div class="end" style="margin-top:8px"><button class="chip" id="toLeague">County league</button><button class="chip" id="toPractice">Practice</button><button class="chip" id="toStats">Stats</button>${window.Suite ? Suite.chipHTML() : ""}<a class="chip spot" href="/spot/">⚽ Spot the Ball</a><a class="chip spot" href="/focal/">🗣️ Cúpla Focal</a><a class="chip spot" href="/gander/">👀 Have a Gander</a><a class="chip spot" href="/meas/">📏 Meas</a></div><p class="foot">Next game at midnight.</p>`;
  } else {
    h += `<div class="end" style="margin-top:10px"><button class="btn" id="again">Another round</button><button class="btn ghost" id="toToday">Today's game</button></div>`;
  }
  return h + `<h3>What you learned</h3>${learnList(st.game, st.guesses)}</div>`;
}
function pipsHTML() {
  const n = st.mode === "daily" ? 5 : st.game.length; let pips = "";
  for (let i = 0; i < n; i++) pips += `<i class="${i < st.round || (i === st.round && st.revealed) || st.phase !== "play" ? "done" : i === st.round ? "now" : ""}"></i>`;
  if (st.game[5]) pips += `<i class="bonus"></i>`;
  return pips;
}
function render() {
  if (!st) return;
  $("pips").innerHTML = pipsHTML();
  $("ga").setAttribute("aria-pressed", String(ga));
  $("clue").innerHTML = clueHTML();
  const pnl = $("panel"); pnl.innerHTML = panelHTML();
  pnl.classList.toggle("tall", st.phase === "final");
  if (!st.revealed) pnl.scrollTop = 0;
  toast(st.phase === "play" && !st.revealed && !st.pending && st.round === 0 && st.mode === "daily" ? "Tap where you think it is" : "");
  const on = (id, f) => { const el = $(id); if (el) el.onclick = e => { e.preventDefault(); f(); }; };
  on("go", () => st.revealed ? next() : lockIn());
  const inf = $("info"); if (inf) inf.ontoggle = () => { infoOpen = inf.open; const m = inf.querySelector(".more"); if (m) m.textContent = inf.open ? "Hide" : "The name & a fact"; if (inf.open && !wide()) inf.scrollIntoView({ block: "nearest", behavior: "smooth" }); };
  on("bonusYes", acceptBonus); on("bonusNo", finish);
  on("again", () => startPractice(st.cat)); on("toToday", goToday);
  on("toLeague", () => openSheet("league")); on("toLeague2", () => openSheet("league")); on("toPractice", () => openSheet("practice")); on("toStats", () => openSheet("stats"));
  const ns = $("nshare"); if (ns) ns.onclick = () => navigator.share({ text: shareText() }).catch(() => { });
  const cp = $("copy"); if (cp) cp.onclick = async () => { try { await navigator.clipboard.writeText(shareText()); cp.textContent = "Copied"; } catch (e) { cp.textContent = "Select the text above"; } };
}
$("ga").onclick = () => { ga = !ga; render(); refreshSheet(); };
$("navLeague").onclick = () => openSheet("league");
$("navStats").onclick = () => openSheet("stats");
$("navMenu").onclick = () => openSheet("menu");

/* ---------- boot ---------- */
initMap();
if (window.Suite && store.hist && store.hist[TODAY] != null) Suite.mark("craic", store.hist[TODAY]);
goToday();
fetch("counties.json").then(r => r.json()).then(j => { COUNTIES = j; addCounties(); drawMarks(); }).catch(() => { });
initLeague();
setInterval(() => { if (sheet === "league") loadLeague(); }, 60000);
})();
