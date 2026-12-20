/* Shared County League, County Accolades and Family Leagues module for all 5 Craic the Map suite games.
   Drop-in, self-styled (matching suite.js), sharing one player identity across:
   craic (/), meas (/meas/), focal (/focal/), gander (/gander/), spot (/spot/). */
(function () {
  "use strict";

  const GAMES = {
    craic: { icon: "🗺️", name: "Craic the Map", url: "/", max: 1500, threshold: 550 },
    meas: { icon: "📏", name: "Meas", url: "/meas/", max: 1300, threshold: 550 },
    focal: { icon: "🗣️", name: "Cúpla Focal", url: "/focal/", max: 1000, threshold: 550 },
    gander: { icon: "👀", name: "Have a Gander", url: "/gander/", max: 1000, threshold: 550 },
    spot: { icon: "⚽", name: "Spot the Ball", url: "/spot/", max: 1000, threshold: 550 },
    penned: { icon: "🐑", name: "Penned In", url: "/penned/", max: 1000, threshold: 550 },
    ceathrar: { icon: "🧩", name: "Ceathrar", url: "/ceathrar/", max: 1000, threshold: 550 },
    snap: { icon: "🗾", name: "Snap-the-Map", url: "/snap/", max: 1500, threshold: 550 }
  };
  const GAME_KEYS = ["craic", "meas", "focal", "gander", "snap", "penned", "ceathrar"];
  const PROV = {
    Leinster: ["Carlow", "Dublin", "Kildare", "Kilkenny", "Laois", "Longford", "Louth", "Meath", "Offaly", "Westmeath", "Wexford", "Wicklow"],
    Munster: ["Clare", "Cork", "Kerry", "Limerick", "Tipperary", "Waterford"],
    Connacht: ["Galway", "Leitrim", "Mayo", "Roscommon", "Sligo"],
    Ulster: ["Antrim", "Armagh", "Cavan", "Donegal", "Down", "Fermanagh", "Londonderry", "Monaghan", "Tyrone"]
  };
  const ALL_COUNTIES = Object.values(PROV).flat();
  const cName = c => c === "Londonderry" ? "Derry" : c;
  const COLOURS = {
    Antrim: ["#f6c400", "#ffffff"], Armagh: ["#f47b20", "#ffffff"], Carlow: ["#d0102b", "#0a7d3b"],
    Cavan: ["#1f5aa6", "#ffffff"], Clare: ["#f6c400", "#1f5aa6"], Cork: ["#d0102b", "#ffffff"],
    Londonderry: ["#d0102b", "#ffffff"], Donegal: ["#0a7d3b", "#f6c400"], Down: ["#d0102b", "#111111"],
    Dublin: ["#6cace4", "#0b2a5b"], Fermanagh: ["#0a7d3b", "#ffffff"], Galway: ["#7a1f3d", "#ffffff"],
    Kerry: ["#0a7d3b", "#f6c400"], Kildare: ["#ffffff", "#ffffff"], Kilkenny: ["#111111", "#f6a800"],
    Laois: ["#1f5aa6", "#ffffff"], Leitrim: ["#0a7d3b", "#f6c400"], Limerick: ["#0a7d3b", "#ffffff"],
    Longford: ["#1f5aa6", "#f6c400"], Louth: ["#d0102b", "#ffffff"], Mayo: ["#0a7d3b", "#d0102b"],
    Meath: ["#0a7d3b", "#f6c400"], Monaghan: ["#ffffff", "#1f5aa6"], Offaly: ["#0a7d3b", "#f6c400"],
    Roscommon: ["#f2dd6e", "#1f5aa6"], Sligo: ["#111111", "#ffffff"], Tipperary: ["#1f5aa6", "#f6c400"],
    Tyrone: ["#ffffff", "#d0102b"], Waterford: ["#ffffff", "#1f5aa6"], Westmeath: ["#7a1f3d", "#ffffff"],
    Wexford: ["#5b2a86", "#f6c400"], Wicklow: ["#1f5aa6", "#f6c400"]
  };
  const MONTHS = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];
  const esc = s => String(s == null ? "" : s).replace(/[&<>"']/g, c => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));
  const fmt = n => Math.round(Number(n) || 0).toLocaleString("en-IE");
  const pad = n => String(n).padStart(2, "0");
  function dayKey(off) { const d = new Date(); d.setDate(d.getDate() + (off || 0)); return d.getFullYear() + "-" + pad(d.getMonth() + 1) + "-" + pad(d.getDate()); }
  const TODAY = dayKey(0), TOMORROW = dayKey(1);
  const shortDate = k => { if (!k) return ""; const [, m, d] = k.split("-").map(Number); return d + " " + MONTHS[m - 1]; };
  const rangeLabel = r => !r ? "" : (r[0] === r[1] ? shortDate(r[0]) : `${shortDate(r[0])} to ${shortDate(r[1])}`);
  const ordinal = n => { const s = ["th", "st", "nd", "rd"], v = n % 100; return n + (s[(v - 20) % 10] || s[v] || s[0]); };
  const defaultBestN = days => Math.max(1, Math.round(days * 0.8));
  const isPhone = /Android|iPhone|iPad|iPod/i.test(navigator.userAgent);
  const waHref = text => (isPhone ? "whatsapp://send?text=" : "https://api.whatsapp.com/send?text=") + encodeURIComponent(text);

  /* ---------- shared player identity (migrates seamlessly from craicthemap.v2) ---------- */
  const PLAYER_KEY = "craic-player-v1";
  const CRAIC_KEY = "craicthemap.v2";
  function readJSON(k) { try { return JSON.parse(localStorage.getItem(k)) || {}; } catch (e) { return {}; } }
  function writeJSON(k, v) { try { localStorage.setItem(k, JSON.stringify(v)); } catch (e) { } }

  let player = (() => {
    const p = readJSON(PLAYER_KEY);
    const c = readJSON(CRAIC_KEY);
    const out = {
      pid: p.pid || c.pid || null,
      county: p.county || c.county || null,
      countyLocked: !!(p.countyLocked || c.countyLocked),
      name: p.name || null
    };
    if (!out.pid) {
      out.pid = crypto.randomUUID
        ? crypto.randomUUID()
        : "10000000-1000-4000-8000-100000000000".replace(/[018]/g, ch => (ch ^ crypto.getRandomValues(new Uint8Array(1))[0] & 15 >> ch / 4).toString(16));
    }
    writeJSON(PLAYER_KEY, out);
    if (c && Object.keys(c).length) { c.pid = out.pid; c.county = out.county; c.countyLocked = out.countyLocked; writeJSON(CRAIC_KEY, c); }
    return out;
  })();

  function savePlayer() {
    writeJSON(PLAYER_KEY, player);
    const c = readJSON(CRAIC_KEY);
    if (c && Object.keys(c).length) {
      c.pid = player.pid; c.county = player.county; c.countyLocked = player.countyLocked;
      writeJSON(CRAIC_KEY, c);
    }
  }

  /* ---------- state ---------- */
  let cfg = { game: "craic", getTodayScore: () => null, getPersonalBest: () => false, onUpdate: () => { }, countyAt: null, onPlayToday: null };
  let countyData = null, countyState = "loading", countyTab = "wtd";
  let geoMsg = "", geoGuess = null, geoCounties = null;
  let accolade = null, myLeagues = [], allLeagues = null, allLeaguesState = "idle";
  let sheetOpen = false, section = "county"; // "county" | "family"
  let famView = "list"; // "list" | "create" | "join" | "detail" | "invite" | "manage" | "rematch"
  let activeDetail = null, detailTab = "standings", expandedMember = null;
  let joinPreview = null, joinCodePrefill = "", formErr = "", formBusy = false;
  let createDraft = { name: "", displayName: "", game: "craic", sprintDays: 10, bestN: 8, bestNTouched: false, start: "today", customDays: "" };
  let rematchDraft = { sprintDays: 10, bestN: 8, bestNTouched: false, start: "today" };
  let writing = Promise.resolve();

  /* ---------- API ---------- */
  async function api(path, body) {
    const r = await fetch(path, body ? { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(body) } : {});
    const j = await r.json().catch(() => ({}));
    if (!r.ok) throw new Error(j.error || "HTTP " + r.status);
    return j;
  }

  /* ---------- lazy geo fallback for sister games ---------- */
  function inRing(x, y, ring) { let ins = false; for (let i = 0, j = ring.length - 1; i < ring.length; j = i++) { const [xi, yi] = ring[i], [xj, yj] = ring[j]; if (((yi > y) !== (yj > y)) && (x < (xj - xi) * (y - yi) / (yj - yi) + xi)) ins = !ins; } return ins; }
  function inPoly(lon, lat, g) { const polys = g.type === "Polygon" ? [g.coordinates] : g.coordinates; return polys.some(p => inRing(lon, lat, p[0]) && !p.slice(1).some(h => inRing(lon, lat, h))); }
  async function resolveCounty(lon, lat) {
    if (cfg.countyAt) return cfg.countyAt(lon, lat);
    if (!geoCounties) {
      try { geoCounties = await fetch("/counties.json").then(r => r.json()); } catch (e) { return null; }
    }
    const f = geoCounties && geoCounties.features.find(c => inPoly(lon, lat, c.geometry));
    return f ? f.properties : null;
  }

  /* ---------- CSS ---------- */
  function ensureCSS() {
    if (document.getElementById("lgCss")) return;
    const st = document.createElement("style");
    st.id = "lgCss";
    st.textContent = `
.lg-sheet{position:fixed;inset:0;background:rgba(6,20,22,.58);display:flex;align-items:flex-end;justify-content:center;z-index:50;font:16px/1.45 Figtree,system-ui,sans-serif;color:var(--ink,#10231f)}
.lg-sheet[hidden]{display:none!important}
.lg-in{background:var(--panel,#fff);width:100%;max-width:620px;max-height:92dvh;overflow:auto;border-radius:20px 20px 0 0;position:relative;padding:18px max(16px,env(safe-area-inset-right,0px)) max(24px,env(safe-area-inset-bottom,0px)) max(16px,env(safe-area-inset-left,0px));box-shadow:0 -10px 40px rgba(0,0,0,.3)}
.lg-grab{width:44px;height:5px;border-radius:3px;background:var(--line,#d5e0d2);margin:-8px auto 10px}
.lg-x{position:absolute;right:10px;top:10px;width:40px;height:40px;border-radius:12px;border:1px solid var(--line,#d5e0d2);background:var(--panel,#fff);color:var(--ink,#10231f);font:800 18px Figtree,sans-serif;cursor:pointer}
.lg-in h2{font:800 22px/1.15 Figtree,sans-serif;letter-spacing:-.02em;margin:0 44px 10px 0}
.lg-in h3{font:800 15px Figtree,sans-serif;margin:14px 0 6px}
.lg-topseg{display:grid;grid-template-columns:1fr 1fr;background:var(--bg,#f4f7ef);border-radius:12px;padding:4px;gap:4px;margin:2px 0 12px}
.lg-topseg button{border:0;background:transparent;border-radius:9px;min-height:40px;font:800 15px Figtree,sans-serif;cursor:pointer;color:var(--soft,#4d6359);display:inline-flex;align-items:center;justify-content:center;gap:6px}
.lg-topseg button[aria-pressed=true]{background:var(--panel,#fff);color:var(--ink,#10231f);box-shadow:0 1px 4px rgba(0,0,0,.15)}
.lg-badge{background:var(--hi,#ff6a2b);color:#fff;border-radius:999px;padding:1px 7px;font:800 11px Figtree,sans-serif}
.lg-seg{display:grid;grid-template-columns:repeat(4,1fr);background:var(--bg,#f4f7ef);border-radius:12px;padding:4px;gap:4px;margin:4px 0 8px}
.lg-seg.n3{grid-template-columns:repeat(3,1fr)}.lg-seg.n2{grid-template-columns:repeat(2,1fr)}
.lg-seg button{border:0;background:transparent;border-radius:9px;min-height:38px;font:700 14px Figtree,sans-serif;cursor:pointer;color:var(--soft,#4d6359)}
.lg-seg button[aria-pressed=true]{background:var(--panel,#fff);color:var(--ink,#10231f);box-shadow:0 1px 4px rgba(0,0,0,.15)}
.lg-range,.lg-soft{color:var(--soft,#4d6359);font-size:13px;margin:0 0 8px}
.lg-mine{display:flex;align-items:center;gap:12px;border-radius:14px;padding:10px 14px;background:var(--bg,#f4f7ef);margin-bottom:10px}
.lg-mine .big{font:800 28px/1 Figtree,sans-serif}.lg-mine .big small{font-size:13px;color:var(--soft,#4d6359);font-weight:600}
.lg-me-sub{font-size:13px;color:var(--ink,#10231f);margin-top:4px;font-weight:600}
.lg-lt{list-style:none;margin:0;padding:0}
.lg-lt li{display:grid;grid-template-columns:28px 1fr auto;gap:3px 10px;align-items:center;padding:8px 8px;border-radius:10px}
.lg-lt li.me{background:color-mix(in srgb,var(--hi,#ff6a2b) 13%,transparent)}
.lg-lt li.tap{cursor:pointer}.lg-lt li.tap:hover{background:color-mix(in srgb,var(--ink,#10231f) 5%,transparent)}
.lg-lt .rk{grid-row:span 2;font:800 15px Figtree,sans-serif;color:var(--soft,#4d6359);text-align:right;font-variant-numeric:tabular-nums}
.lg-lt .nm{font-weight:800;font-size:15px;display:flex;align-items:center;gap:6px;flex-wrap:wrap}
.lg-lt .nm span{font-weight:500;color:var(--soft,#4d6359);font-size:12px}
.lg-lt .v{grid-row:span 2;font:800 17px Figtree,sans-serif;font-variant-numeric:tabular-nums;text-align:right;min-width:2.8em}
.lg-lt .v small{display:block;font-size:11px;font-weight:600;color:var(--soft,#4d6359)}
.lg-lt .bar{height:11px;border-radius:6px;background:var(--c1,var(--good,#2f9e55));box-shadow:inset -9px 0 0 var(--c2,var(--sea,#0e4a52)),inset 0 0 0 1px rgba(0,0,0,.22);min-width:12px}
.lg-lt .bar.none{background:none;box-shadow:inset 0 0 0 1px var(--line,#d5e0d2);width:100%!important;background-image:repeating-linear-gradient(90deg,var(--line,#d5e0d2) 0 4px,transparent 4px 8px);opacity:.6}
.lg-dot{display:inline-block;width:11px;height:11px;border-radius:50%;background:linear-gradient(135deg,var(--c1) 50%,var(--c2) 50%);border:1px solid rgba(0,0,0,.28);flex:none}
.lg-days{grid-column:1/-1;display:flex;flex-wrap:wrap;gap:5px;padding:6px 0 2px 34px}
.lg-dp{font:700 12px Figtree,sans-serif;padding:3px 8px;border-radius:8px;background:var(--bg,#f4f7ef);border:1px solid var(--line,#d5e0d2);font-variant-numeric:tabular-nums}
.lg-dp.drop{opacity:.55;text-decoration:line-through}
.lg-dp.miss{opacity:.45;border-style:dashed}
.lg-dp b{font-weight:800}
.lg-prov{display:grid;grid-template-columns:repeat(auto-fill,minmax(7em,1fr));gap:6px}
.lg-chip{border:1px solid var(--line,#d5e0d2);background:var(--panel,#fff);color:var(--ink,#10231f);border-radius:999px;padding:6px 12px;font:600 13px Figtree,sans-serif;cursor:pointer;min-height:36px;display:inline-flex;align-items:center;justify-content:center;gap:5px;text-decoration:none}
.lg-prov .lg-chip{border-radius:10px}
.lg-chip[aria-pressed=true]{background:var(--ink,#10231f);color:var(--bg,#f4f7ef);border-color:var(--ink,#10231f)}
.lg-chip:disabled{opacity:.45;cursor:default}
.lg-btn{border:0;border-radius:12px;padding:11px 18px;font:800 15px Figtree,sans-serif;background:var(--hi,#ff6a2b);color:#fff;cursor:pointer;min-height:46px;text-decoration:none;display:inline-flex;align-items:center;justify-content:center;gap:6px}
.lg-btn:disabled{background:var(--line,#d5e0d2);color:var(--soft,#4d6359);cursor:default}
.lg-btn.alt{background:var(--sea,#0e4a52)}
.lg-btn.wa{background:#25d366;color:#08331a}
.lg-btn.ghost{background:transparent;color:var(--ink,#10231f);border:1px solid var(--line,#d5e0d2)}
.lg-btn.danger{background:transparent;color:#c8402f;border:1px solid color-mix(in srgb,#c8402f 40%,transparent)}
.lg-btn.sm{min-height:36px;padding:6px 12px;font-size:13px;border-radius:10px}
.lg-btn.wide{width:100%}
.lg-row{display:flex;gap:8px;flex-wrap:wrap;align-items:center}
.lg-row .lg-btn{flex:1 1 8em}
.lg-note{background:color-mix(in srgb,var(--good,#2f9e55) 12%,transparent);border-radius:10px;padding:10px 12px;font-size:14px;margin:8px 0}
.lg-err{background:color-mix(in srgb,#c8402f 14%,transparent);color:#c8402f;border-radius:10px;padding:9px 12px;font:600 14px Figtree,sans-serif;margin:8px 0}
.lg-card{border:1px solid var(--line,#d5e0d2);background:var(--bg,#f4f7ef);border-radius:14px;padding:12px 14px;margin:8px 0}
.lg-fcard{display:flex;align-items:center;justify-content:space-between;gap:10px;width:100%;text-align:left;border:1px solid var(--line,#d5e0d2);background:var(--bg,#f4f7ef);border-radius:14px;padding:12px 14px;margin:8px 0;cursor:pointer;color:inherit}
.lg-fcard:hover{border-color:var(--hi,#ff6a2b)}
.lg-fcard b{display:block;font:800 16px Figtree,sans-serif}
.lg-fcard small{color:var(--soft,#4d6359);font-size:13px}
.lg-fcard .rkbox{text-align:right;flex:none}.lg-fcard .rkbox b{font-size:20px;line-height:1.1}
.lg-field{margin:10px 0}.lg-field label{display:block;font:700 13px Figtree,sans-serif;color:var(--soft,#4d6359);margin-bottom:5px}
.lg-in input[type=text],.lg-in input[type=number]{width:100%;font:600 16px Figtree,sans-serif;padding:10px 12px;border-radius:12px;border:2px solid var(--line,#d5e0d2);background:var(--panel,#fff);color:var(--ink,#10231f);min-height:46px}
.lg-in input:focus{outline:none;border-color:var(--hi,#ff6a2b)}
.lg-step{display:flex;align-items:center;gap:10px}
.lg-step button{width:40px;height:40px;border-radius:10px;border:1px solid var(--line,#d5e0d2);background:var(--panel,#fff);font:800 20px Figtree,sans-serif;cursor:pointer}
.lg-step span{font:800 17px Figtree,sans-serif;min-width:5.5em;text-align:center}
.lg-code{font:800 26px/1.1 ui-monospace,Menlo,monospace;letter-spacing:.18em;text-align:center;padding:12px;border-radius:12px;background:var(--bg,#f4f7ef);border:1px dashed var(--line,#d5e0d2);margin:8px 0}
.lg-share{white-space:pre-wrap;overflow-wrap:anywhere;font:600 14px/1.45 Figtree,sans-serif;background:var(--bg,#f4f7ef);border:1px dashed var(--line,#d5e0d2);border-radius:10px;padding:10px 12px;margin:8px 0}
.lg-podium{border:2px solid var(--gold,#e0a400);background:color-mix(in srgb,var(--gold,#e0a400) 12%,transparent);border-radius:14px;padding:12px 14px;margin:8px 0 12px}
.lg-podium h3{margin:0 0 6px;font-size:17px}
.lg-awards{display:grid;gap:6px;margin-top:8px;font-size:14px}
.lg-back{border:0;background:none;color:var(--sea,#0e4a52);font:700 14px Figtree,sans-serif;cursor:pointer;padding:2px 0;margin-bottom:6px;display:inline-flex;align-items:center;gap:4px}
.lg-pill{display:inline-block;font:700 12px Figtree,sans-serif;padding:2px 9px;border-radius:999px;background:color-mix(in srgb,var(--sea,#0e4a52) 15%,transparent);color:var(--ink,#10231f);margin-right:4px}
.lg-pill.fin{background:color-mix(in srgb,var(--gold,#e0a400) 35%,transparent)}
/* end-screen banners embedded into all 5 games */
.lg-end{margin:10px 0 4px;display:grid;gap:8px}
.lg-acc{border:2px solid var(--gold,#e0a400);background:color-mix(in srgb,var(--gold,#e0a400) 14%,transparent);border-radius:12px;padding:10px 12px;display:flex;gap:10px;align-items:center}
.lg-acc .em{font-size:26px;line-height:1;flex:none}
.lg-acc b{display:block;font:800 15px/1.25 Figtree,sans-serif}
.lg-acc span{display:block;font:600 13px Figtree,sans-serif;color:var(--soft,#4d6359);margin-top:2px}
.lg-stat{border-radius:10px;padding:8px 12px;font-size:14px;background:color-mix(in srgb,var(--good,#2f9e55) 14%,transparent);display:flex;justify-content:space-between;align-items:center;gap:8px;flex-wrap:wrap}
.lg-stat.no{background:color-mix(in srgb,var(--hi,#ff6a2b) 14%,transparent)}
.lg-stat a{color:inherit;font-weight:800;white-space:nowrap}
.lg-fam-snip{border:1px solid var(--line,#d5e0d2);background:var(--bg,#f4f7ef);border-radius:12px;padding:9px 12px;display:flex;justify-content:space-between;align-items:center;gap:8px;cursor:pointer;width:100%;text-align:left;color:inherit;font:600 14px Figtree,sans-serif}
.lg-fam-snip:hover{border-color:var(--hi,#ff6a2b)}
.lg-fam-snip b{font-weight:800}
.lg-fam-snip span{color:var(--soft,#4d6359);font-size:13px}
.lg-navfam{position:relative}
.lg-navbadge{display:inline-grid;place-items:center;min-width:16px;height:16px;padding:0 4px;border-radius:999px;background:var(--hi,#ff6a2b);color:#fff;font:800 10px/1 Figtree,sans-serif;margin-left:4px}
.lg-navdot{position:absolute;top:-2px;right:-2px;width:9px;height:9px;border-radius:50%;background:var(--hi,#ff6a2b);box-shadow:0 0 0 2px var(--panel,#fff)}
.ib .lg-navbadge{position:absolute;top:-5px;right:-5px;margin:0;box-shadow:0 0 0 2px var(--panel,#fff)}
@media(min-width:860px){.ib .lg-navbadge{position:static;margin-left:2px;box-shadow:none}}
@media(min-width:860px){.lg-sheet{align-items:center}.lg-in{border-radius:20px;max-height:86vh}.lg-grab{display:none}}
`;
    document.head.appendChild(st);
  }

  function ensureSheetEl() {
    ensureCSS();
    let el = document.getElementById("lgSheet");
    if (!el) {
      el = document.createElement("div");
      el.id = "lgSheet";
      el.className = "lg-sheet";
      el.hidden = true;
      el.innerHTML = `<div class="lg-in" role="dialog" aria-modal="true" aria-label="Leagues"><div class="lg-grab"></div><button class="lg-x" id="lgX" aria-label="Close">✕</button><div id="lgBody"></div></div>`;
      document.body.appendChild(el);
      el.addEventListener("click", e => { if (e.target === el) close(); });
      document.getElementById("lgX").onclick = close;
      document.addEventListener("keydown", e => { if (e.key === "Escape" && sheetOpen) close(); });
    }
    return el;
  }

  /* ---------- data loaders ---------- */
  async function loadCounty() {
    const t = setTimeout(() => { if (countyState === "loading") { countyState = "slow"; renderSheet(); } }, 10000);
    try {
      countyData = await api(`/api/league?day=${TODAY}&game=${cfg.game}&id=${encodeURIComponent(player.pid)}`);
      countyState = "ok";
    } catch (e) { if (!countyData) countyState = "error"; }
    clearTimeout(t);
    renderSheet();
  }

  function syncNavBadge() {
    const btn = document.getElementById("navFamily");
    if (!btn) return;
    btn.classList.add("lg-navfam");
    btn.querySelectorAll(".lg-navbadge,.lg-navdot").forEach(el => el.remove());
    const count = allLeagues ? allLeagues.length : myLeagues.length;
    if (count > 0) {
      const sp = document.createElement("span");
      sp.className = "lg-navbadge";
      sp.textContent = String(count);
      btn.appendChild(sp);
    } else {
      let seen = false;
      try { seen = !!localStorage.getItem("craic-fam-seen"); } catch (e) { }
      if (!seen) {
        const dot = document.createElement("span");
        dot.className = "lg-navdot";
        dot.setAttribute("aria-hidden", "true");
        btn.appendChild(dot);
      }
    }
  }

  async function loadAllLeagues() {
    allLeaguesState = "loading";
    renderSheet();
    try {
      const r = await api(`/api/leagues?id=${encodeURIComponent(player.pid)}&day=${TODAY}`);
      allLeagues = r.leagues || [];
      myLeagues = allLeagues.filter(l => l.game === cfg.game);
      allLeaguesState = "ok";
    } catch (e) { allLeaguesState = "error"; }
    syncNavBadge();
    renderSheet();
    cfg.onUpdate();
  }

  async function loadDetail(codeOrId) {
    formErr = "";
    try {
      const r = await api(`/api/leagues/${encodeURIComponent(codeOrId)}?id=${encodeURIComponent(player.pid)}&day=${TODAY}`);
      activeDetail = r.league;
      expandedMember = null;
      renderSheet();
    } catch (e) {
      formErr = e.message || "Couldn't load that league.";
      famView = "list";
      renderSheet();
    }
  }

  async function refreshAccolades() {
    try {
      const r = await api(`/api/accolades?id=${encodeURIComponent(player.pid)}&day=${TODAY}&game=${cfg.game}`);
      accolade = r.accolade || null;
      myLeagues = r.myLeagues || [];
      cfg.onUpdate();
    } catch (e) { }
  }

  function pushScore(scObj) {
    const cur = scObj || (cfg.getTodayScore && cfg.getTodayScore());
    if (!cur || cur.score == null) return writing;
    const g = GAMES[cfg.game];
    const score = Math.max(0, Math.min(g.max, Math.round(cur.score)));
    const base = cur.base != null ? Math.max(0, Math.min(1000, Math.round(cur.base))) : Math.min(1000, score);
    writing = writing.then(async () => {
      try {
        if (player.county) await api("/api/player", { id: player.pid, county: player.county });
        const r = await api("/api/score", { id: player.pid, game: cfg.game, day: TODAY, score, base });
        if (r.locked) { player.countyLocked = true; savePlayer(); }
        accolade = r.accolade || null;
        if (Array.isArray(r.myLeagues)) myLeagues = r.myLeagues;
        cfg.onUpdate();
        loadCounty();
      } catch (e) { }
    });
    return writing;
  }

  function setCounty(c) {
    if (player.countyLocked) return;
    player.county = c;
    savePlayer();
    writing = writing.then(async () => {
      try {
        const r = await api("/api/player", { id: player.pid, county: c });
        if (r.locked && r.county && r.county !== c) { player.county = r.county; player.countyLocked = true; savePlayer(); }
      } catch (e) { }
    });
    if (cfg.getTodayScore && cfg.getTodayScore()) pushScore();
    renderSheet();
    cfg.onUpdate();
    const box = document.querySelector("#lgSheet .lg-in");
    if (box) box.scrollTop = 0;
  }

  function useLocation() {
    if (!navigator.geolocation) { geoMsg = "Your browser can't share its location. Pick from the list instead."; renderSheet(); return; }
    geoMsg = "Finding you…"; renderSheet();
    navigator.geolocation.getCurrentPosition(async pos => {
      const c = await resolveCounty(pos.coords.longitude, pos.coords.latitude);
      if (c && ALL_COUNTIES.includes(c.n)) { geoGuess = c.n; geoMsg = `Looks like you're in Co. ${cName(c.n)}. Tap it below to confirm, or pick another county.`; }
      else geoMsg = "You don't seem to be in Ireland right now. Pick your county from the list.";
      renderSheet();
    }, () => { geoMsg = "Location wasn't shared. Pick your county from the list."; renderSheet(); }, { timeout: 10000, maximumAge: 600000 });
  }

  /* ---------- WhatsApp 3-line helpers ---------- */
  function inviteShareText(lg) {
    const g = GAMES[lg.game] || GAMES.craic;
    const sp = lg.current || lg;
    return [
      `${g.icon} Join "${lg.name}" on ${g.name}`,
      `${sp.totalDays}-day sprint · best ${sp.bestN} of ${sp.totalDays} count`,
      `${location.origin}${g.url}?join=${lg.code}`
    ].join("\n");
  }

  function standingsShareText(lg) {
    const g = GAMES[lg.game] || GAMES.craic;
    const sp = lg.current;
    const medals = ["🥇", "🥈", "🥉"];
    const head = sp.status === "finished"
      ? `${g.icon} ${lg.name} · Final (Sprint #${sp.sprintNo})`
      : sp.status === "upcoming"
        ? `${g.icon} ${lg.name} · Starts ${shortDate(sp.startDay)}`
        : `${g.icon} ${lg.name} · Day ${sp.dayInSprint}/${sp.totalDays}`;
    const top = sp.rows.slice(0, 3).map((r, i) => `${medals[i] || (r.rank + ".")} ${r.name} ${fmt(r.total)}`).join(" · ");
    return [head, top || "No scores yet — play today!", `${location.origin}${g.url}?league=${lg.code}`].join("\n");
  }

  /* ---------- rendering: County tab ---------- */
  function pickerHTML() {
    return Object.entries(PROV).map(([p, cs]) => `<h3>${p}</h3><div class="lg-prov">${cs.map(c => `<button class="lg-chip" data-lg-county="${c}" aria-pressed="${player.county === c || (!player.county && geoGuess === c)}" ${player.countyLocked ? "disabled" : ""}>${esc(cName(c))}</button>`).join("")}</div>`).join("");
  }
  function barRow(c, rank, r, top, low) {
    const [c1, c2] = COLOURS[c] || ["#888", "#ccc"];
    const w = r ? Math.max(6, Math.round(100 * (r.avg - low) / Math.max(1, top - low))) : 100;
    return `<li class="${c === player.county ? "me" : ""}"><span class="rk">${rank}</span><span class="nm">${esc(cName(c))}${r ? `<span>${r.players} player${r.players === 1 ? "" : "s"}</span>` : ""}</span><span class="v">${r ? fmt(r.avg) : "–"}</span><span class="bar${r ? "" : " none"}" style="--c1:${c1};--c2:${c2};width:${w}%" aria-hidden="true"></span></li>`;
  }
  function countyHTML() {
    const g = GAMES[cfg.game];
    if (!player.county) {
      return `<p class="lg-soft" style="font-size:14px">Pick the county you play for across all five games. You can change it until your first counted score, then it's locked for the season.</p>
      <button class="lg-chip" id="lgGeo">📍 Use my location</button>${geoMsg ? `<div class="lg-note">${esc(geoMsg)}</div>` : ""}${pickerHTML()}`;
    }
    const TABS = { today: "Today", wtd: "Week", mtd: "Month", m3: "3 months" };
    let h = `<div class="lg-seg" role="tablist">${Object.entries(TABS).map(([k, v]) => `<button role="tab" data-lg-ctab="${k}" aria-pressed="${countyTab === k}">${v}</button>`).join("")}</div>`;
    if (countyState === "loading" || countyState === "slow") return h + `<p class="lg-soft">${countyState === "slow" ? "The league is waking up. This can take half a minute on the first visit." : "Loading the league…"}</p>`;
    if (countyState === "error" || !countyData) return h + `<p class="lg-soft">The league couldn't be loaded just now. Try again in a minute.</p>`;
    const rows = (countyData.tables && countyData.tables[countyTab]) || [];
    h += `<p class="lg-range">${g.icon} ${esc(g.name)} · ${rangeLabel(countyData.ranges && countyData.ranges[countyTab])} · average score per counted game</p>`;
    const have = new Map(rows.map(r => [r.c, r]));
    const ranked = rows.slice().sort((a, b) => b.avg - a.avg);
    const rest = ALL_COUNTIES.filter(c => !have.has(c)).sort((a, b) => cName(a).localeCompare(cName(b)));
    const top = ranked.length ? ranked[0].avg : 1, low = ranked.length ? Math.max(0, ranked[ranked.length - 1].avg - 120) : 0;
    const myRank = ranked.findIndex(r => r.c === player.county), mine = have.get(player.county);
    const meTab = countyData.me && countyData.me[countyTab];
    let meLine = "";
    if (meTab && meTab.myBest != null) {
      if (meTab.isBest) meLine = `<div class="lg-me-sub">🏆 Your best: ${fmt(meTab.myBest)} · ${meTab.joint ? "Joint #1" : "#1"} of ${meTab.players} in Co. ${esc(cName(player.county))}</div>`;
      else if (meTab.players >= 2) meLine = `<div class="lg-me-sub">Your best: ${fmt(meTab.myBest)} · ${ordinal(meTab.rank)} of ${meTab.players} in Co. ${esc(cName(player.county))}</div>`;
      else meLine = `<div class="lg-me-sub">Your best: ${fmt(meTab.myBest)}</div>`;
    }
    h += `<div class="lg-mine"><div style="flex:1"><div class="lg-soft" style="margin:0">You play for</div><b style="font-size:18px">Co. ${esc(cName(player.county))}</b>${player.countyLocked ? "" : ` <button class="lg-chip" id="lgChgCounty" style="min-height:30px;padding:2px 10px;margin-left:4px">Change</button>`}${meLine}</div><div class="big" style="text-align:right">${mine ? `${ordinal(myRank + 1)}<small> of ${ranked.length}</small>` : `<small>No scores yet</small>`}</div></div>`;
    if (!ranked.length) h += `<p class="lg-soft" style="font-size:14px">No counted scores ${countyTab === "today" ? "yet today" : "in this period yet"}. Score over ${g.threshold} in today's game to get your county on the board.</p>`;
    h += `<ol class="lg-lt">` + ranked.map((r, i) => barRow(r.c, i + 1, r, top, low)).join("") + rest.map(c => barRow(c, "", null, top, low)).join("") + `</ol>`;
    if (!(cfg.getTodayScore && cfg.getTodayScore()) && cfg.onPlayToday) h += `<div style="margin-top:12px"><button class="lg-btn wide" id="lgPlayToday">Play today's game</button></div>`;
    h += `<p class="lg-soft" style="margin-top:10px">A game counts for your county when you score over ${g.threshold}${cfg.game === "craic" ? " in the five main rounds" : ""}. Personal "Best in County" uses your highest single-day score (min 3 real players).</p>`;
    return h;
  }

  /* ---------- rendering: Family tab ---------- */
  function sprintBadge(sp) {
    if (sp.status === "finished") return `<span class="lg-pill fin">🏁 Finished</span>`;
    if (sp.status === "upcoming") return `<span class="lg-pill">Starts ${shortDate(sp.startDay)}</span>`;
    return `<span class="lg-pill">Day ${sp.dayInSprint}/${sp.totalDays}</span>`;
  }

  function familyListHTML() {
    let h = `<div class="lg-row" style="margin-bottom:10px"><button class="lg-btn" id="lgGoCreate">+ Create a league</button><button class="lg-btn ghost" id="lgGoJoin">Join with code</button></div>`;
    if (allLeaguesState === "loading" && !allLeagues) return h + `<p class="lg-soft">Loading your family leagues…</p>`;
    if (allLeaguesState === "error") return h + `<p class="lg-soft">Couldn't load your leagues just now. Try again in a minute.</p>`;
    const list = allLeagues || [];
    if (!list.length) {
      return h + `<div class="lg-card"><b>Family &amp; Friends Leagues</b><p class="lg-soft" style="margin:4px 0 0;font-size:14px">Set a sprint (e.g. 10 days, best 8 count), invite your group on WhatsApp, and track live daily scores together. Every completed game counts.</p></div>`;
    }
    const here = list.filter(l => l.game === cfg.game);
    const other = list.filter(l => l.game !== cfg.game);
    const renderCard = l => {
      const g = GAMES[l.game] || GAMES.craic;
      const meta = `${g.icon} ${esc(g.name)} · ${l.memberCount} player${l.memberCount === 1 ? "" : "s"} · best ${l.bestN}/${l.totalDays}`;
      const statusTxt = l.status === "finished" ? "Finished" : l.status === "upcoming" ? `Starts ${shortDate(l.startDay)}` : `Day ${l.dayInSprint}/${l.totalDays}`;
      return `<button class="lg-fcard" data-lg-open-detail="${esc(l.id)}"><div><b>${esc(l.name)}</b><small>${meta} · ${statusTxt}</small></div><div class="rkbox"><b>${l.myRank ? ordinal(l.myRank) : "–"}</b><small>${fmt(l.myTotal)} pts</small></div></button>`;
    };
    if (here.length) h += `<h3>${GAMES[cfg.game].icon} ${esc(GAMES[cfg.game].name)}</h3>` + here.map(renderCard).join("");
    if (other.length) h += `<h3>Other games</h3>` + other.map(renderCard).join("");
    return h;
  }

  function createFormHTML() {
    const d = createDraft;
    const presets = [7, 10, 14, 30];
    const isCustom = !presets.includes(d.sprintDays);
    const drops = d.sprintDays - d.bestN;
    return `<button class="lg-back" id="lgBackList">← My family leagues</button>
    <h3 style="margin-top:2px">Create a family league</h3>
    ${formErr ? `<div class="lg-err">${esc(formErr)}</div>` : ""}
    <div class="lg-field"><label for="lgName">League name</label><input id="lgName" type="text" maxlength="40" placeholder="e.g. The Sisk Clan" value="${esc(d.name)}"></div>
    <div class="lg-field"><label for="lgMeName">Your display name</label><input id="lgMeName" type="text" maxlength="24" placeholder="e.g. Barry" value="${esc(d.displayName)}"></div>
    <div class="lg-field"><label>Game</label><div class="lg-row">${GAME_KEYS.map(k => `<button type="button" class="lg-chip" data-lg-game="${k}" aria-pressed="${d.game === k}">${GAMES[k].icon} ${esc(GAMES[k].name)}</button>`).join("")}</div></div>
    <div class="lg-field"><label>Sprint length</label><div class="lg-row">${presets.map(n => `<button type="button" class="lg-chip" data-lg-days="${n}" aria-pressed="${!isCustom && d.sprintDays === n}">${n} days</button>`).join("")}<button type="button" class="lg-chip" data-lg-days="custom" aria-pressed="${isCustom}">Custom</button></div>${isCustom ? `<input id="lgCustomDays" type="number" min="3" max="90" value="${d.sprintDays}" style="margin-top:8px" placeholder="Days (3–90)">` : ""}</div>
    <div class="lg-field"><label>Counting days (default 80%)</label><div class="lg-step"><button type="button" id="lgBestDn" aria-label="Fewer counting days">−</button><span>Best ${d.bestN} of ${d.sprintDays}</span><button type="button" id="lgBestUp" aria-label="More counting days">+</button></div><p class="lg-soft" style="margin:6px 0 0">${drops > 0 ? `Miss up to ${drops} day${drops === 1 ? "" : "s"} or drop your ${drops} lowest score${drops === 1 ? "" : "s"} with no penalty.` : "Every single day counts."}</p></div>
    <div class="lg-field"><label>Starts</label><div class="lg-seg n2"><button type="button" data-lg-start="today" aria-pressed="${d.start === "today"}">Today (${shortDate(TODAY)})</button><button type="button" data-lg-start="tomorrow" aria-pressed="${d.start === "tomorrow"}">Tomorrow (${shortDate(TOMORROW)})</button></div></div>
    <button class="lg-btn wide" id="lgDoCreate" ${formBusy ? "disabled" : ""}>${formBusy ? "Creating…" : "Create league & get WhatsApp invite"}</button>`;
  }

  function joinFormHTML() {
    const p = joinPreview;
    const g = p ? (GAMES[p.game] || GAMES.craic) : null;
    return `<button class="lg-back" id="lgBackList">← My family leagues</button>
    <h3 style="margin-top:2px">${p ? `Join "${esc(p.name)}"` : "Join a family league"}</h3>
    ${p ? `<div class="lg-card"><b>${g.icon} ${esc(g.name)}</b><p class="lg-soft" style="margin:4px 0 0;font-size:14px">${p.creatorName ? `Created by ${esc(p.creatorName)} · ` : ""}${p.memberCount} player${p.memberCount === 1 ? "" : "s"} · ${p.totalDays}-day sprint (best ${p.bestN} count)</p></div>` : ""}
    ${formErr ? `<div class="lg-err">${esc(formErr)}</div>` : ""}
    ${p ? "" : `<div class="lg-field"><label for="lgJoinCode">6-letter invite code</label><input id="lgJoinCode" type="text" maxlength="6" placeholder="e.g. K7M4XP" value="${esc(joinCodePrefill)}" style="text-transform:uppercase;letter-spacing:.14em;font-weight:800"></div>`}
    <div class="lg-field"><label for="lgJoinName">Your display name</label><input id="lgJoinName" type="text" maxlength="24" placeholder="e.g. Mam, Barry, Uncle Pat" value="${esc(player.name || "")}"></div>
    <button class="lg-btn wide" id="lgDoJoin" ${formBusy ? "disabled" : ""}>${formBusy ? "Joining…" : "Join league"}</button>`;
  }

  function inviteViewHTML() {
    const lg = activeDetail;
    if (!lg) return familyListHTML();
    const txt = inviteShareText(lg);
    return `<button class="lg-back" id="lgBackDetail">← Back to ${esc(lg.name)}</button>
    <h3 style="margin-top:2px">Invite players to ${esc(lg.name)}</h3>
    <p class="lg-soft" style="font-size:14px">Send this on WhatsApp — tapping the link opens the game straight to the join screen.</p>
    <div class="lg-code">${esc(lg.code)}</div>
    <div class="lg-share">${esc(txt)}</div>
    <div class="lg-row"><a class="lg-btn wa" href="${waHref(txt)}" target="_blank" rel="noopener">WhatsApp invite</a><button class="lg-btn alt" id="lgCopyInv">Copy invite</button></div>
    <button class="lg-btn ghost wide" id="lgOpenTable" style="margin-top:8px">View league table</button>`;
  }

  function rematchFormHTML() {
    const lg = activeDetail, d = rematchDraft;
    const presets = [7, 10, 14, 30];
    const drops = d.sprintDays - d.bestN;
    return `<button class="lg-back" id="lgBackDetail">← Back to ${esc(lg.name)}</button>
    <h3 style="margin-top:2px">Start Sprint #${lg.current.sprintNo + 1}</h3>
    <p class="lg-soft" style="font-size:14px">All ${lg.memberCount} members stay in the league automatically. Sprint #${lg.current.sprintNo} is saved in History.</p>
    ${formErr ? `<div class="lg-err">${esc(formErr)}</div>` : ""}
    <div class="lg-field"><label>Sprint length</label><div class="lg-row">${presets.map(n => `<button type="button" class="lg-chip" data-lg-rdays="${n}" aria-pressed="${d.sprintDays === n}">${n} days</button>`).join("")}</div></div>
    <div class="lg-field"><label>Counting days (default 80%)</label><div class="lg-step"><button type="button" id="lgRBestDn">−</button><span>Best ${d.bestN} of ${d.sprintDays}</span><button type="button" id="lgRBestUp">+</button></div><p class="lg-soft" style="margin:6px 0 0">${drops > 0 ? `Miss up to ${drops} day${drops === 1 ? "" : "s"} or drop ${drops} bad score${drops === 1 ? "" : "s"}.` : "Every day counts."}</p></div>
    <div class="lg-field"><label>Starts</label><div class="lg-seg n2"><button type="button" data-lg-rstart="today" aria-pressed="${d.start === "today"}">Today (${shortDate(TODAY)})</button><button type="button" data-lg-rstart="tomorrow" aria-pressed="${d.start === "tomorrow"}">Tomorrow (${shortDate(TOMORROW)})</button></div></div>
    <button class="lg-btn wide" id="lgDoRematch" ${formBusy ? "disabled" : ""}>${formBusy ? "Starting…" : `Start Sprint #${lg.current.sprintNo + 1}`}</button>`;
  }

  function manageViewHTML() {
    const lg = activeDetail;
    const me = lg.current.rows.find(r => r.playerId === player.pid);
    let h = `<button class="lg-back" id="lgBackDetail">← Back to ${esc(lg.name)}</button>
    <h3 style="margin-top:2px">Manage league</h3>
    ${formErr ? `<div class="lg-err">${esc(formErr)}</div>` : ""}
    <div class="lg-field"><label for="lgMyNewName">Your display name in this league</label><div class="lg-row"><input id="lgMyNewName" type="text" maxlength="24" value="${esc(me ? me.name : (player.name || ""))}" style="flex:2 1 10em"><button class="lg-btn alt" id="lgSaveMyName" style="flex:0 0 auto">Save</button></div></div>`;
    if (lg.isCreator) {
      h += `<div class="lg-field"><label for="lgNewTitle">League name (creator)</label><div class="lg-row"><input id="lgNewTitle" type="text" maxlength="40" value="${esc(lg.name)}" style="flex:2 1 10em"><button class="lg-btn alt" id="lgSaveTitle" style="flex:0 0 auto">Rename</button></div></div>`;
      const others = lg.current.rows.filter(r => r.playerId !== player.pid);
      if (others.length) {
        h += `<h3>Members</h3><ul class="lg-lt">${others.map(m => `<li><span class="rk"></span><span class="nm">${esc(m.name)}</span><button class="lg-btn danger sm" data-lg-kick="${esc(m.playerId)}">Remove</button></li>`).join("")}</ul>`;
      }
    }
    h += `<div style="margin-top:16px"><button class="lg-btn danger wide" id="lgLeave">Leave this league</button></div>`;
    return h;
  }

  function detailViewHTML() {
    const lg = activeDetail;
    if (!lg) return `<p class="lg-soft">Loading league…</p>`;
    const g = GAMES[lg.game] || GAMES.craic;
    const sp = lg.current;
    const medals = ["🥇", "🥈", "🥉"];
    const shareTxt = standingsShareText(lg);

    let h = `<button class="lg-back" id="lgBackList">← My family leagues</button>
    <div style="display:flex;align-items:baseline;justify-content:space-between;gap:8px;flex-wrap:wrap">
      <h3 style="margin:0;font-size:20px">${esc(lg.name)}</h3>
      <div>${sprintBadge(sp)}<span class="lg-pill">${g.icon} ${esc(g.name)}</span></div>
    </div>
    <p class="lg-range" style="margin-top:4px">Sprint #${sp.sprintNo} · ${shortDate(sp.startDay)} to ${shortDate(sp.endDay)} · best ${sp.bestN} of ${sp.totalDays} days count</p>`;

    if (!lg.isMember) {
      h += `<div class="lg-card"><p style="margin:0 0 8px;font-weight:700">You're viewing this league. Want to join in?</p><button class="lg-btn wide" id="lgJoinThis">Join ${esc(lg.name)}</button></div>`;
    } else {
      h += `<div class="lg-row" style="margin-bottom:10px">
        <a class="lg-btn wa sm" href="${waHref(shareTxt)}" target="_blank" rel="noopener">WhatsApp table</a>
        <button class="lg-btn alt sm" id="lgShowInv">+ Invite (${esc(lg.code)})</button>
        <button class="lg-btn ghost sm" id="lgShowManage" style="flex:0 0 auto">⚙</button>
      </div>`;
    }

    if (lg.game !== cfg.game) {
      h += `<div class="lg-note" style="display:flex;justify-content:space-between;align-items:center;gap:8px"><span>This league is for <b>${esc(g.name)}</b>.</span><a class="lg-btn sm" href="${g.url}">Play ${esc(g.name)} →</a></div>`;
    }

    // End-of-sprint podium & awards
    if (sp.status === "finished") {
      const top3 = sp.rows.filter(r => r.played > 0).slice(0, 3);
      h += `<div class="lg-podium"><h3>🏁 Sprint #${sp.sprintNo} Final Podium</h3>`;
      if (top3.length) {
        h += top3.map((r, i) => `<div>${medals[i] || ""} <b>${esc(r.name)}</b> — ${fmt(r.total)} pts</div>`).join("");
      } else {
        h += `<p class="lg-soft" style="margin:0">No scores were recorded in this sprint.</p>`;
      }
      if (sp.awards) {
        h += `<div class="lg-awards">`;
        if (sp.awards.bestDay) h += `<div>🎯 <b>Best Single Day:</b> ${esc(sp.awards.bestDay.name)} (${fmt(sp.awards.bestDay.score)} on ${shortDate(sp.awards.bestDay.day)})</div>`;
        if (sp.awards.ironWill && sp.awards.ironWill.length) h += `<div>🔥 <b>Every-Day Legend:</b> ${sp.awards.ironWill.map(esc).join(", ")} (${sp.totalDays}/${sp.totalDays} days)</div>`;
        if (sp.awards.gambler) h += `<div>🎲 <b>Boldest Gambler:</b> ${esc(sp.awards.gambler.name)} (+${fmt(sp.awards.gambler.gain)} bonus on ${shortDate(sp.awards.gambler.day)})</div>`;
        h += `</div>`;
      }
      if (lg.isCreator) h += `<button class="lg-btn wide" id="lgStartRematch" style="margin-top:10px">Start Sprint #${sp.sprintNo + 1} (Rematch)</button>`;
      h += `</div>`;
    }

    const tabs = [["standings", "Standings"], ["today", "Today"]];
    if (lg.history && lg.history.length) tabs.push(["history", "History"]);
    h += `<div class="lg-seg n${tabs.length}" role="tablist">${tabs.map(([k, v]) => `<button role="tab" data-lg-dtab="${k}" aria-pressed="${detailTab === k}">${v}</button>`).join("")}</div>`;

    if (detailTab === "standings") {
      const topScore = sp.rows.length ? Math.max(1, sp.rows[0].total) : 1;
      h += `<ol class="lg-lt">` + sp.rows.map(r => {
        const isMe = r.playerId === player.pid;
        const cols = r.county && COLOURS[r.county] ? COLOURS[r.county] : null;
        const dot = cols ? `<span class="lg-dot" style="--c1:${cols[0]};--c2:${cols[1]}" title="Co. ${esc(cName(r.county))}"></span>` : "";
        const rk = r.played > 0 ? (r.rank <= 3 ? medals[r.rank - 1] : r.rank) : "–";
        const todayBit = sp.status === "active" ? (r.todayScore != null ? `✓ ${fmt(r.todayScore)} today` : "⏳ yet to play") : "";
        const sub = `${r.played}/${sp.status === "upcoming" ? 0 : Math.min(sp.dayInSprint, sp.totalDays)} played${r.dropped ? ` · ${r.dropped} dropped` : ""}${todayBit ? ` · ${todayBit}` : ""}`;
        const w = r.total > 0 ? Math.max(8, Math.round(100 * r.total / topScore)) : 100;
        const open = expandedMember === r.playerId;
        const daysRow = open ? `<div class="lg-days">${r.days.length ? r.days.map(d => `<span class="lg-dp${d.dropped ? " drop" : d.score == null ? " miss" : ""}">${shortDate(d.day)}: <b>${d.score == null ? "–" : fmt(d.score)}</b></span>`).join("") : `<span class="lg-soft">Sprint hasn't started yet.</span>`}</div>` : "";
        return `<li class="${isMe ? "me " : ""}tap" data-lg-exp="${esc(r.playerId)}"><span class="rk">${rk}</span><span class="nm">${dot}${esc(r.name)}${isMe ? " <span>(you)</span>" : ""}<span>${sub}</span></span><span class="v">${fmt(r.total)}<small>${r.played ? `avg ${fmt(r.avg)}` : "no games"}</small></span><span class="bar${r.total > 0 ? "" : " none"}" style="--c1:${cols ? cols[0] : "var(--good)"};--c2:${cols ? cols[1] : "var(--sea)"};width:${w}%" aria-hidden="true"></span>${daysRow}</li>`;
      }).join("") + `</ol><p class="lg-soft" style="margin-top:8px">Tap any player to see their day-by-day scores and dropped rounds.</p>`;
    } else if (detailTab === "today") {
      const tb = lg.todayBoard || [];
      const topT = tb.find(r => r.score != null);
      const maxT = topT ? Math.max(1, topT.score) : 1;
      h += `<p class="lg-range">Live scores for ${shortDate(TODAY)}</p><ol class="lg-lt">` + tb.map((r, i) => {
        const isMe = r.playerId === player.pid;
        const cols = r.county && COLOURS[r.county] ? COLOURS[r.county] : null;
        const dot = cols ? `<span class="lg-dot" style="--c1:${cols[0]};--c2:${cols[1]}"></span>` : "";
        const w = r.score != null ? Math.max(8, Math.round(100 * r.score / maxT)) : 100;
        return `<li class="${isMe ? "me" : ""}"><span class="rk">${r.score != null ? (i < 3 ? medals[i] : i + 1) : "⏳"}</span><span class="nm">${dot}${esc(r.name)}${isMe ? " <span>(you)</span>" : ""}</span><span class="v">${r.score != null ? fmt(r.score) : "–"}</span><span class="bar${r.score != null ? "" : " none"}" style="--c1:${cols ? cols[0] : "var(--good)"};--c2:${cols ? cols[1] : "var(--sea)"};width:${w}%" aria-hidden="true"></span></li>`;
      }).join("") + `</ol>`;
    } else if (detailTab === "history") {
      h += lg.history.map(spH => `<div class="lg-card"><b>Sprint #${spH.sprintNo}</b> <span class="lg-soft">${shortDate(spH.startDay)} to ${shortDate(spH.endDay)} · best ${spH.bestN}/${spH.totalDays}</span><div style="margin-top:6px">${spH.top.length ? spH.top.map((t, i) => `${medals[i] || ""} <b>${esc(t.name)}</b> ${fmt(t.total)}`).join(" · ") : "No scores"}</div></div>`).join("");
    }
    return h;
  }

  function familyHTML() {
    if (famView === "create") return createFormHTML();
    if (famView === "join") return joinFormHTML();
    if (famView === "invite") return inviteViewHTML();
    if (famView === "manage") return manageViewHTML();
    if (famView === "rematch") return rematchFormHTML();
    if (famView === "detail") return detailViewHTML();
    return familyListHTML();
  }

  /* ---------- render & bind sheet ---------- */
  function renderSheet() {
    if (!sheetOpen) return;
    const body = document.getElementById("lgBody");
    if (!body) return;
    const famCount = allLeagues ? allLeagues.length : myLeagues.length;
    body.innerHTML = `<h2>Leagues</h2>
    <div class="lg-topseg" role="tablist">
      <button role="tab" data-lg-sec="county" aria-pressed="${section === "county"}">County</button>
      <button role="tab" data-lg-sec="family" aria-pressed="${section === "family"}">Family${famCount ? ` <span class="lg-badge">${famCount}</span>` : ""}</button>
    </div>
    ${section === "county" ? countyHTML() : familyHTML()}`;

    const on = (sel, fn) => { const el = body.querySelector(sel); if (el) el.onclick = fn; };
    body.querySelectorAll("[data-lg-sec]").forEach(b => b.onclick = () => {
      section = b.dataset.lgSec; formErr = "";
      if (section === "county") loadCounty();
      else { if (famView !== "join") famView = "list"; loadAllLeagues(); }
      renderSheet();
    });
    // County handlers
    body.querySelectorAll("[data-lg-ctab]").forEach(b => b.onclick = () => { countyTab = b.dataset.lgCtab; renderSheet(); });
    body.querySelectorAll("[data-lg-county]").forEach(b => b.onclick = () => setCounty(b.dataset.lgCounty));
    on("#lgGeo", useLocation);
    on("#lgChgCounty", () => { player.county = null; savePlayer(); renderSheet(); cfg.onUpdate(); });
    on("#lgPlayToday", () => { close(); if (cfg.onPlayToday) cfg.onPlayToday(); });

    // Family navigation
    on("#lgGoCreate", () => {
      formErr = "";
      createDraft = { name: "", displayName: player.name || "", game: cfg.game, sprintDays: 10, bestN: defaultBestN(10), bestNTouched: false, start: "today" };
      famView = "create"; renderSheet();
    });
    on("#lgGoJoin", () => { formErr = ""; joinPreview = null; joinCodePrefill = ""; famView = "join"; renderSheet(); });
    on("#lgBackList", () => { formErr = ""; famView = "list"; loadAllLeagues(); renderSheet(); });
    on("#lgBackDetail", () => { formErr = ""; famView = "detail"; renderSheet(); });
    on("#lgOpenTable", () => { formErr = ""; famView = "detail"; detailTab = "standings"; renderSheet(); });
    body.querySelectorAll("[data-lg-open-detail]").forEach(b => b.onclick = () => {
      famView = "detail"; detailTab = "standings"; activeDetail = null; renderSheet();
      loadDetail(b.dataset.lgOpenDetail);
    });

    // Create form bindings
    const syncCreateInputs = () => {
      const n = body.querySelector("#lgName"), m = body.querySelector("#lgMeName");
      if (n) createDraft.name = n.value;
      if (m) createDraft.displayName = m.value;
    };
    body.querySelectorAll("[data-lg-game]").forEach(b => b.onclick = () => { syncCreateInputs(); createDraft.game = b.dataset.lgGame; renderSheet(); });
    body.querySelectorAll("[data-lg-days]").forEach(b => b.onclick = () => {
      syncCreateInputs();
      const v = b.dataset.lgDays;
      createDraft.sprintDays = v === "custom" ? (([7, 10, 14, 30].includes(createDraft.sprintDays)) ? 21 : createDraft.sprintDays) : Number(v);
      createDraft.bestN = defaultBestN(createDraft.sprintDays);
      createDraft.bestNTouched = false;
      renderSheet();
    });
    const cust = body.querySelector("#lgCustomDays");
    if (cust) cust.onchange = () => {
      syncCreateInputs();
      const n = Math.max(3, Math.min(90, Math.round(Number(cust.value) || 10)));
      createDraft.sprintDays = n;
      if (!createDraft.bestNTouched) createDraft.bestN = defaultBestN(n);
      else createDraft.bestN = Math.min(n, createDraft.bestN);
      renderSheet();
    };
    on("#lgBestDn", () => { syncCreateInputs(); createDraft.bestN = Math.max(1, createDraft.bestN - 1); createDraft.bestNTouched = true; renderSheet(); });
    on("#lgBestUp", () => { syncCreateInputs(); createDraft.bestN = Math.min(createDraft.sprintDays, createDraft.bestN + 1); createDraft.bestNTouched = true; renderSheet(); });
    body.querySelectorAll("[data-lg-start]").forEach(b => b.onclick = () => { syncCreateInputs(); createDraft.start = b.dataset.lgStart; renderSheet(); });
    on("#lgDoCreate", async () => {
      syncCreateInputs();
      formErr = ""; formBusy = true; renderSheet();
      try {
        const startDay = createDraft.start === "tomorrow" ? TOMORROW : TODAY;
        const r = await api("/api/leagues", {
          id: player.pid, name: createDraft.name, displayName: createDraft.displayName,
          game: createDraft.game, sprintDays: createDraft.sprintDays, bestN: createDraft.bestN,
          startDay, today: TODAY
        });
        player.name = createDraft.displayName.trim(); savePlayer();
        if (cfg.getTodayScore && cfg.getTodayScore()) await pushScore();
        activeDetail = r.league;
        famView = "invite";
        loadAllLeagues();
      } catch (e) { formErr = e.message || "Could not create league."; }
      formBusy = false; renderSheet();
    });

    // Join form bindings
    on("#lgDoJoin", async () => {
      const cEl = body.querySelector("#lgJoinCode"), nEl = body.querySelector("#lgJoinName");
      const code = (joinPreview ? joinPreview.code : (cEl ? cEl.value : "")).trim().toUpperCase();
      const displayName = (nEl ? nEl.value : "").trim();
      formErr = ""; formBusy = true; renderSheet();
      try {
        const r = await api("/api/leagues/join", { id: player.pid, code, displayName, day: TODAY });
        player.name = displayName; savePlayer();
        if (cfg.getTodayScore && cfg.getTodayScore()) await pushScore();
        activeDetail = r.league;
        joinPreview = null;
        famView = "detail"; detailTab = "standings";
        // Re-fetch detail so any newly pushed today score shows immediately
        await loadDetail(r.league.id);
        loadAllLeagues();
      } catch (e) { formErr = e.message || "Could not join league."; }
      formBusy = false; renderSheet();
    });

    // Invite copy
    on("#lgCopyInv", async () => {
      const btn = body.querySelector("#lgCopyInv");
      try { await navigator.clipboard.writeText(inviteShareText(activeDetail)); if (btn) btn.textContent = "Copied ✓"; } catch (e) { }
    });

    // Detail view bindings
    body.querySelectorAll("[data-lg-dtab]").forEach(b => b.onclick = () => { detailTab = b.dataset.lgDtab; renderSheet(); });
    body.querySelectorAll("[data-lg-exp]").forEach(li => li.onclick = () => {
      const pid = li.dataset.lgExp;
      expandedMember = expandedMember === pid ? null : pid;
      renderSheet();
    });
    on("#lgShowInv", () => { famView = "invite"; renderSheet(); });
    on("#lgShowManage", () => { formErr = ""; famView = "manage"; renderSheet(); });
    on("#lgJoinThis", () => {
      joinPreview = { code: activeDetail.code, name: activeDetail.name, game: activeDetail.game, memberCount: activeDetail.memberCount, totalDays: activeDetail.current.totalDays, bestN: activeDetail.current.bestN };
      famView = "join"; renderSheet();
    });
    on("#lgStartRematch", () => {
      const sp = activeDetail.current;
      rematchDraft = { sprintDays: sp.totalDays, bestN: sp.bestN, bestNTouched: false, start: "today" };
      formErr = ""; famView = "rematch"; renderSheet();
    });

    // Rematch bindings
    body.querySelectorAll("[data-lg-rdays]").forEach(b => b.onclick = () => {
      rematchDraft.sprintDays = Number(b.dataset.lgRdays);
      rematchDraft.bestN = defaultBestN(rematchDraft.sprintDays);
      renderSheet();
    });
    on("#lgRBestDn", () => { rematchDraft.bestN = Math.max(1, rematchDraft.bestN - 1); renderSheet(); });
    on("#lgRBestUp", () => { rematchDraft.bestN = Math.min(rematchDraft.sprintDays, rematchDraft.bestN + 1); renderSheet(); });
    body.querySelectorAll("[data-lg-rstart]").forEach(b => b.onclick = () => { rematchDraft.start = b.dataset.lgRstart; renderSheet(); });
    on("#lgDoRematch", async () => {
      formErr = ""; formBusy = true; renderSheet();
      try {
        const startDay = rematchDraft.start === "tomorrow" ? TOMORROW : TODAY;
        const r = await api(`/api/leagues/${activeDetail.id}/sprint`, {
          id: player.pid, sprintDays: rematchDraft.sprintDays, bestN: rematchDraft.bestN, startDay, today: TODAY
        });
        activeDetail = r.league; famView = "detail"; detailTab = "standings";
        loadAllLeagues();
      } catch (e) { formErr = e.message || "Could not start sprint."; }
      formBusy = false; renderSheet();
    });

    // Manage bindings
    on("#lgSaveMyName", async () => {
      const v = (body.querySelector("#lgMyNewName") || {}).value || "";
      formErr = "";
      try {
        const r = await api(`/api/leagues/${activeDetail.id}/manage`, { id: player.pid, action: "rename_me", displayName: v, day: TODAY });
        player.name = v.trim(); savePlayer();
        activeDetail = r.league; famView = "detail"; loadAllLeagues();
      } catch (e) { formErr = e.message; }
      renderSheet();
    });
    on("#lgSaveTitle", async () => {
      const v = (body.querySelector("#lgNewTitle") || {}).value || "";
      formErr = "";
      try {
        const r = await api(`/api/leagues/${activeDetail.id}/manage`, { id: player.pid, action: "rename_league", name: v, day: TODAY });
        activeDetail = r.league; famView = "detail"; loadAllLeagues();
      } catch (e) { formErr = e.message; }
      renderSheet();
    });
    body.querySelectorAll("[data-lg-kick]").forEach(b => b.onclick = async () => {
      if (!confirm("Remove this member from the league?")) return;
      try {
        const r = await api(`/api/leagues/${activeDetail.id}/manage`, { id: player.pid, action: "remove_member", targetId: b.dataset.lgKick, day: TODAY });
        activeDetail = r.league; loadAllLeagues();
      } catch (e) { formErr = e.message; }
      renderSheet();
    });
    on("#lgLeave", async () => {
      if (!confirm("Leave this family league?")) return;
      try {
        await api(`/api/leagues/${activeDetail.id}/manage`, { id: player.pid, action: "leave", day: TODAY });
        activeDetail = null; famView = "list"; loadAllLeagues();
      } catch (e) { formErr = e.message; }
      renderSheet();
    });
  }

  function open(sec, opts) {
    const el = ensureSheetEl();
    section = sec || "county";
    if (section === "family") {
      try { localStorage.setItem("craic-fam-seen", "1"); } catch (e) { }
      syncNavBadge();
    }
    if (opts && opts.view) famView = opts.view;
    else if (section === "family" && !opts) famView = "list";
    formErr = "";
    sheetOpen = true;
    el.hidden = false;
    const box = el.querySelector(".lg-in");
    if (box) box.scrollTop = 0;
    renderSheet();
    if (section === "county") loadCounty();
    else if (opts && opts.leagueId) loadDetail(opts.leagueId);
    else if (famView === "list") loadAllLeagues();
  }

  function close() {
    sheetOpen = false;
    const el = document.getElementById("lgSheet");
    if (el) el.hidden = true;
  }

  /* ---------- end-screen banner HTML (identical across all 5 games) ---------- */
  function endCardHTML(scoreObj) {
    ensureCSS();
    const g = GAMES[cfg.game];
    const cur = scoreObj || (cfg.getTodayScore && cfg.getTodayScore());
    if (!cur) return "";
    const checkVal = cfg.game === "craic" ? (cur.base != null ? cur.base : cur.score) : cur.score;
    const counts = checkVal > g.threshold;
    const pb = cfg.getPersonalBest && cfg.getPersonalBest();

    let h = `<div class="lg-end">`;
    if (accolade) {
      h += `<div class="lg-acc"><span class="em">${accolade.badge}</span><div><b>${esc(accolade.headline)}</b><span>${esc(accolade.detail)}${pb ? " · ⭐ New personal best!" : ""}</span></div></div>`;
    } else if (pb) {
      h += `<div class="lg-acc"><span class="em">⭐</span><div><b>New personal best!</b><span>Your highest score yet on ${esc(g.name)}.</span></div></div>`;
    }

    if (player.county) {
      h += `<div class="lg-stat${counts ? "" : " no"}"><span>${counts ? `✓ Counts for Co. ${esc(cName(player.county))} in the league.` : `Score over ${g.threshold}${cfg.game === "craic" ? " in the main rounds" : ""} to count for Co. ${esc(cName(player.county))}.`}</span><a href="#" data-lg-open="county">County table →</a></div>`;
    } else {
      h += `<div class="lg-stat${counts ? "" : " no"}"><span>${counts ? `Over ${g.threshold} — this can count for your county!` : `Score over ${g.threshold} to play for your county.`}</span><a href="#" data-lg-open="county">Pick your county</a></div>`;
    }

    if (myLeagues.length) {
      h += myLeagues.slice(0, 3).map(l => {
        const sub = l.status === "finished"
          ? `Sprint #${l.sprintNo} finished · ${ordinal(l.myRank)} of ${l.memberCount}`
          : l.status === "upcoming"
            ? `Starts ${shortDate(l.startDay)}`
            : `Day ${l.dayInSprint}/${l.totalDays} · ${ordinal(l.myRank)} of ${l.memberCount}${l.gapToLeader > 0 ? ` · ${fmt(l.gapToLeader)} behind ${esc(l.leaderName)}` : (l.memberCount > 1 ? " · leading!" : "")}`;
        return `<button type="button" class="lg-fam-snip" data-lg-detail="${esc(l.id)}"><div><b>☘️ ${esc(l.name)}</b><br><span>${sub}</span></div><span>Table →</span></button>`;
      }).join("");
    } else {
      h += `<button type="button" class="lg-fam-snip" data-lg-create="1"><div><b>👨‍👩‍👧‍👦 Play in a family league</b><br><span>Start a 10-day sprint and invite your group on WhatsApp</span></div><span>Create →</span></button>`;
    }
    h += `</div>`;
    return h;
  }

  function bindEndCard(root) {
    if (!root) return;
    root.querySelectorAll("[data-lg-open]").forEach(a => a.onclick = e => { e.preventDefault(); open(a.dataset.lgOpen); });
    root.querySelectorAll("[data-lg-detail]").forEach(b => b.onclick = () => {
      activeDetail = null; detailTab = "standings";
      open("family", { view: "detail", leagueId: b.dataset.lgDetail });
    });
    root.querySelectorAll("[data-lg-create]").forEach(b => b.onclick = () => {
      createDraft = { name: "", displayName: player.name || "", game: cfg.game, sprintDays: 10, bestN: defaultBestN(10), bestNTouched: false, start: "today" };
      open("family", { view: "create" });
    });
  }

  /* ---------- URL deep links (?join=CODE / ?league=CODE) ---------- */
  async function checkUrlInvite() {
    const sp = new URLSearchParams(location.search);
    const joinCode = (sp.get("join") || "").trim().toUpperCase();
    const viewCode = (sp.get("league") || "").trim().toUpperCase();
    if (!joinCode && !viewCode) return;
    try {
      const cleanUrl = location.pathname + location.hash;
      history.replaceState(null, "", cleanUrl);
    } catch (e) { }
    if (joinCode) {
      try {
        const prev = await api(`/api/leagues/preview/${encodeURIComponent(joinCode)}?day=${TODAY}`);
        // Check if already a member
        const list = await api(`/api/leagues?id=${encodeURIComponent(player.pid)}&day=${TODAY}`);
        allLeagues = list.leagues || [];
        myLeagues = allLeagues.filter(l => l.game === cfg.game);
        if (allLeagues.some(l => l.code === prev.code)) {
          open("family", { view: "detail", leagueId: prev.id });
        } else {
          joinPreview = prev;
          open("family", { view: "join" });
        }
      } catch (e) {
        joinPreview = null; joinCodePrefill = joinCode; formErr = "That invite link wasn't found — check the code below.";
        open("family", { view: "join" });
      }
    } else if (viewCode) {
      open("family", { view: "detail", leagueId: viewCode });
    }
  }

  /* ---------- init ---------- */
  async function init(options) {
    cfg = Object.assign(cfg, options || {});
    ensureCSS();
    try {
      const p = await api("/api/player/" + encodeURIComponent(player.pid));
      if (p.county) { player.county = p.county; player.countyLocked = !!p.locked; }
      else if (player.county) { player.countyLocked = false; await api("/api/player", { id: player.pid, county: player.county }); }
      if (p.name && !player.name) player.name = p.name;
      savePlayer();
    } catch (e) { }
    const todaySc = cfg.getTodayScore && cfg.getTodayScore();
    if (todaySc) await pushScore(todaySc);
    else await refreshAccolades();
    syncNavBadge();
    loadCounty();
    loadAllLeagues();
    checkUrlInvite();
    setInterval(() => { if (sheetOpen && section === "county") loadCounty(); }, 60000);
  }

  function submitScore(scObj, opts) {
    const g = GAMES[cfg.game];
    const base = scObj.base != null ? Math.round(scObj.base) : Math.min(1000, Math.round(scObj.score));
    api("/api/play", { id: player.pid, game: cfg.game, day: TODAY, base, county: player.county || "" }).catch(() => { });
    const p = pushScore(scObj);
    const checkVal = cfg.game === "craic" ? base : Math.round(scObj.score);
    if (opts && opts.promptCounty && !player.county && checkVal > g.threshold) {
      setTimeout(() => { if (!sheetOpen) open("county"); }, 1200);
    }
    return p;
  }

  window.Leagues = {
    init,
    open,
    close,
    submitScore,
    endCardHTML,
    bindEndCard,
    shareTag: () => (accolade && accolade.shareTag) ? accolade.shareTag : "",
    isOpen: () => sheetOpen,
    player: () => ({ ...player }),
    accolade: () => accolade,
    myLeagues: () => myLeagues.slice()
  };
})();
