/* Installable app ("Add to Home Screen") for the whole game suite.

   - Registers the service worker (/sw.js), which keeps the daily games and leagues fresh
     and only falls back to cached copies when there's no signal.
   - Offers "Add to Home Screen" once a day, as a small line at the bottom of the suite's
     "Fancy another one?" pop-up after a game is finished. Never during play.
       Android Chrome / Samsung / Edge: the browser's own install prompt.
       iPhone / iPad Safari: a short how-to (Share, then Add to Home Screen).
       Firefox on Android: a short how-to for the browser menu.
   - Hidden when already running from the Home Screen, after installing, or for 30 days
     after the player taps ✕.

   suite.js calls PWA.offerHTML() when it builds the pop-up and PWA.wire(el) after. */
(function () {
  const KEY = "craic-pwa-v1";
  const ua = navigator.userAgent || "";
  const isIOS = /iPhone|iPad|iPod/.test(ua) || (navigator.platform === "MacIntel" && navigator.maxTouchPoints > 1);
  const isAndroidFirefox = /Android/.test(ua) && /Firefox\//.test(ua); // no install prompt event, so show a how-to
  const standalone = () => (window.matchMedia && matchMedia("(display-mode: standalone)").matches) || navigator.standalone === true;
  const pad = n => String(n).padStart(2, "0");
  const d0 = new Date(), TODAY = d0.getFullYear() + "-" + pad(d0.getMonth() + 1) + "-" + pad(d0.getDate());
  let deferred = null;

  function load() { try { return JSON.parse(localStorage.getItem(KEY)) || {}; } catch (e) { return {}; } }
  function save(s) { try { localStorage.setItem(KEY, JSON.stringify(s)); } catch (e) { } }

  if ("serviceWorker" in navigator) {
    window.addEventListener("load", () => { navigator.serviceWorker.register("/sw.js").catch(() => { }); });
  }
  // Ask the browser not to clear this site's storage (levels, streaks, player id) when space runs low.
  // Chrome grants it quietly for installed or regularly used sites; elsewhere it's a harmless no-op.
  try { if (navigator.storage && navigator.storage.persist) navigator.storage.persisted().then(p => p || navigator.storage.persist()).catch(() => { }); } catch (e) { }
  window.addEventListener("beforeinstallprompt", e => { e.preventDefault(); deferred = e; });
  window.addEventListener("appinstalled", () => {
    const s = load(); s.installed = 1; save(s); deferred = null;
    document.querySelectorAll(".pwa-offer").forEach(el => el.remove());
  });

  function canOffer() {
    if (standalone()) return false;
    const s = load();
    if (s.installed) return false;
    if (s.no && Date.now() - s.no < 30 * 864e5) return false;
    if (s.shown === TODAY) return false;
    return !!deferred || isIOS || isAndroidFirefox;
  }

  function css() {
    if (document.getElementById("pwaCss")) return;
    const st = document.createElement("style"); st.id = "pwaCss";
    st.textContent = `.pwa-offer{display:flex;align-items:center;gap:6px;margin-top:14px;padding-top:12px;border-top:1px solid var(--line,#d5e0d2);text-align:left}
.pwa-add{flex:1;display:flex;align-items:center;gap:10px;border:0;background:transparent;color:inherit;font:600 14px Figtree,system-ui,sans-serif;cursor:pointer;padding:4px 2px;text-align:left}
.pwa-add img{width:32px;height:32px;border-radius:8px;flex:none}
.pwa-add b{color:var(--hi,#ff6a2b);font-weight:800}
.pwa-no{flex:none;width:30px;height:30px;border-radius:8px;border:1px solid var(--line,#d5e0d2);background:transparent;color:var(--soft,#4d6359);font-size:13px;cursor:pointer}
.pwa-how{font-size:14px;line-height:1.45;margin:8px 0 0;text-align:left;color:var(--soft,#4d6359)}
.pwa-how b{color:var(--ink,#10231f)}`;
    document.head.appendChild(st);
  }

  function howTo() {
    if (isIOS) return `In Safari, tap <b>Share</b> <span aria-hidden="true">⬆️</span> at the bottom of the screen, then <b>Add to Home Screen</b>. All seven games open from the one icon.`;
    return `Open your browser menu <span aria-hidden="true">⋮</span> and tap <b>Add to Home screen</b> or <b>Install app</b>. All seven games open from the one icon.`;
  }

  window.PWA = {
    offerHTML() {
      if (!canOffer()) return "";
      css();
      const s = load(); s.shown = TODAY; save(s);
      return `<div class="pwa-offer"><button class="pwa-add" type="button"><img src="/icons/icon-96.png" alt=""><span>Play every day in one tap. <b>Add to Home Screen</b></span></button><button class="pwa-no" type="button" aria-label="No thanks">✕</button></div>`;
    },
    wire(root) {
      const box = (root || document).querySelector(".pwa-offer");
      if (!box) return;
      box.querySelector(".pwa-no").onclick = () => { const s = load(); s.no = Date.now(); save(s); box.remove(); };
      box.querySelector(".pwa-add").onclick = async () => {
        if (deferred) {
          const p = deferred; deferred = null;
          p.prompt();
          try { const r = await p.userChoice; if (r && r.outcome === "accepted") { const s = load(); s.installed = 1; save(s); } } catch (e) { }
          box.remove();
          return;
        }
        if (!box.nextElementSibling || !box.nextElementSibling.classList.contains("pwa-how")) {
          box.insertAdjacentHTML("afterend", `<p class="pwa-how">${howTo()}</p>`);
        }
      };
    },
    canOffer,
    standalone
  };
})();
