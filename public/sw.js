/* Service worker for the installable app (Add to Home Screen).

   Rules, so the daily games and leagues are never stale:
   - /api/ (leagues, scores, accolades) is never touched: always straight to the server.
   - Pages and scripts are network-first: online players always get today's code and
     puzzles; the cached copy is only used when the network fails (offline, no signal).
   - Photos, icons, the map library and fonts are stale-while-revalidate, so they load fast
     and refresh in the background.
   - Map tiles and other sites are left to the browser.
   Bump VERSION to clear old caches. */
const VERSION = "v3";
const PAGES = "craic-pages-" + VERSION;
const ASSETS = "craic-assets-" + VERSION;
const MAX_ASSETS = 160;
const PRECACHE = ["/", "/manifest.webmanifest", "/icons/icon-192.png", "/icons/icon-512.png"];

self.addEventListener("install", e => {
  e.waitUntil(caches.open(PAGES).then(c => c.addAll(PRECACHE)).catch(() => { }).then(() => self.skipWaiting()));
});

self.addEventListener("activate", e => {
  e.waitUntil(caches.keys()
    .then(keys => Promise.all(keys.filter(k => k.startsWith("craic-") && k !== PAGES && k !== ASSETS).map(k => caches.delete(k))))
    .then(() => self.clients.claim()));
});

const FONT_HOSTS = ["fonts.googleapis.com", "fonts.gstatic.com"];
const isAsset = p => /\.(jpg|jpeg|png|webp|svg|ico|css)$/i.test(p) || p.startsWith("/vendor/") || p === "/counties.json";

self.addEventListener("fetch", e => {
  const req = e.request;
  if (req.method !== "GET") return;
  const url = new URL(req.url);
  if (url.origin === location.origin) {
    if (url.pathname.startsWith("/api/") || url.pathname === "/sw.js") return;
    if (isAsset(url.pathname)) return e.respondWith(staleWhileRevalidate(req));
    return e.respondWith(networkFirst(req));
  }
  if (FONT_HOSTS.includes(url.hostname)) return e.respondWith(staleWhileRevalidate(req));
});

async function networkFirst(req) {
  const cache = await caches.open(PAGES);
  try {
    const res = await fetch(req);
    if (res.ok && res.type === "basic") cache.put(req, res.clone());
    return res;
  } catch (err) {
    const hit = await cache.match(req, { ignoreSearch: req.mode === "navigate" });
    if (hit) return hit;
    if (req.mode === "navigate") return offlinePage();
    throw err;
  }
}

async function staleWhileRevalidate(req) {
  const cache = await caches.open(ASSETS);
  const hit = await cache.match(req);
  const fresh = fetch(req).then(res => {
    if (res.ok || res.type === "opaque") cache.put(req, res.clone()).then(() => trim(cache));
    return res;
  }).catch(() => hit);
  return hit || fresh;
}

async function trim(cache) {
  const keys = await cache.keys();
  for (let i = 0; i < keys.length - MAX_ASSETS; i++) await cache.delete(keys[i]);
}

function offlinePage() {
  const html = `<!doctype html><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>Offline · Craic the Map</title>
<body style="margin:0;min-height:100vh;display:grid;place-items:center;background:#0e4a52;color:#fff;font:18px/1.5 system-ui,sans-serif;text-align:center;padding:24px">
<div><div style="font-size:56px">☘️</div><h1 style="font-size:24px">No signal</h1><p>Today's games need the internet the first time you open them. Check your connection and try again.</p>
<button onclick="location.reload()" style="font:800 17px system-ui;border:0;border-radius:14px;padding:12px 22px;background:#ff6a2b;color:#fff">Try again</button></div></body>`;
  return new Response(html, { status: 503, headers: { "Content-Type": "text/html; charset=utf-8" } });
}
