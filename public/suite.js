/* The game suite: after each daily game, a pop-up sends the player on to the next game
   they haven't played today, never repeating one. Craic the Map is always the first
   suggestion after any game until it has been played. When all seven are done, the pop-up
   shows a "full set" card with the day's scores.

   All five games live on the same site (craic-the-map.onrender.com), so one localStorage
   record is shared by all of them. A "session" is the local calendar day, the same day the
   games themselves use, so the list starts fresh at midnight along with the new games.

   Each game calls:
     Suite.mark(id, score)   on load, if today's daily game was already finished (no pop-up)
     Suite.finish(id, score) when the daily game is finished (marks it and shows the pop-up)
     Suite.chipHTML(id)      for a "Next up" button on its end screen
*/
(function () {
  const KEY = "craic-suite-v1";
  const YLT_KEY = "ylt-challenge-v1";
  const YLT_NAME_KEY = "ylt-player-name-v1";
  const ALLOWED_YLT = /^https:\/\/yule-love-this\.onrender\.com\/|^http:\/\/(localhost|127\.0\.0\.1)(:\d+)?\//;

  function captureYLT() {
    try {
      const sp = new URLSearchParams(location.search);
      const tok = sp.get("ylt");
      const ret = sp.get("ylt_ret");
      if (tok && ret && /^[A-Za-z0-9_-]{12,32}$/.test(tok) && ALLOWED_YLT.test(ret)) {
        sessionStorage.setItem(YLT_KEY, JSON.stringify({ token: tok, ret: ret.replace(/\/$/, ""), day: TODAY }));
      }
    } catch (e) { }
  }
  function getYLT() {
    try {
      const raw = JSON.parse(sessionStorage.getItem(YLT_KEY));
      if (raw && raw.day === TODAY && raw.token && raw.ret && ALLOWED_YLT.test(raw.ret + "/")) return raw;
    } catch (e) { }
    return null;
  }
  function yltCardHTML(id, score) {
    const ch = getYLT();
    if (!ch || typeof score !== "number" || !isFinite(score)) return "";
    let saved = "";
    try { saved = localStorage.getItem(YLT_NAME_KEY) || ""; } catch (e) { }
    const sc = Math.round(score);
    return `<div class="suite-ylt" id="suiteYlt">
      <div class="suite-ylt-h">🏆 WhatsApp Group Challenge</div>
      <p class="suite-foot" style="margin:2px 0 8px">Post your <b>${fmt(sc)} pts</b> straight to the group leaderboard:</p>
      <div class="suite-ylt-row">
        <input id="suiteYltName" type="text" maxlength="40" placeholder="Your name" value="${esc(saved)}">
        <button class="suite-btn" id="suiteYltPost" type="button" style="flex:0 0 auto;min-height:42px;padding:8px 14px;font-size:15px">Post score</button>
      </div>
      <p class="suite-foot" id="suiteYltMsg" style="margin:6px 0 0"></p>
      <a class="suite-foot" href="${esc(ch.ret + "?ylt_score=" + sc)}" style="display:inline-block;margin-top:4px;color:inherit">Open leaderboard without posting →</a>
    </div>`;
  }
  function wireYLT(body, score) {
    const ch = getYLT();
    const btn = body.querySelector("#suiteYltPost");
    if (!ch || !btn) return;
    const inp = body.querySelector("#suiteYltName");
    const msg = body.querySelector("#suiteYltMsg");
    const sc = Math.round(Number(score) || 0);
    btn.onclick = async () => {
      const name = (inp.value || "").trim();
      if (!name) { msg.textContent = "Enter your name first."; inp.focus(); return; }
      btn.disabled = true; btn.textContent = "Posting…"; msg.textContent = "";
      try {
        localStorage.setItem(YLT_NAME_KEY, name);
        const res = await fetch(ch.ret + "/score", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ name, score: sc })
        });
        const data = await res.json().catch(() => ({}));
        if (!res.ok) throw new Error(data.error || "Could not post score.");
        msg.textContent = "✅ Posted! Opening leaderboard…";
        try { sessionStorage.removeItem(YLT_KEY); } catch (e) { }
        setTimeout(() => { location.href = ch.ret; }, 650);
      } catch (e) {
        msg.textContent = "Couldn't post automatically — tap below to submit on the leaderboard.";
        btn.disabled = false; btn.textContent = "Post score";
      }
    };
  }
  const GAMES = {
    craic: { icon: "🗺️", name: "Craic the Map", url: "/", blurb: "our daily map game. Five places around Ireland, tap the map where you think each one is. Closest wins." },
    meas: { icon: "📏", name: "Meas", url: "/meas/", blurb: "our daily numbers game. Five Irish numbers, from a county's population to how much rain falls on Ireland in a year. Get closest without looking it up." },
    focal: { icon: "🗣️", name: "Cúpla Focal", url: "/focal/", blurb: "our daily word game. Five Irish words, easy to hard. Guess what each one means in English, with clues if you need them." },
    gander: { icon: "👀", name: "Have a Gander", url: "/gander/", blurb: "our daily landmark game. A famous landmark hides under 16 tiles and one lifts every 5 seconds. Name it early for more points." },
    penned: { icon: "🐑", name: "Penned In", url: "/penned/", blurb: "our daily logic puzzle. Put one sheep in every row, column and stone-walled field, with no two sheep touching." },
    ceathrar: { icon: "🧩", name: "Ceathrar", url: "/ceathrar/", blurb: "our daily groups game. Sixteen Irish words and names hide four groups of four. Watch out for red herrings." },
    snap: { icon: "🗾", name: "Snap-the-Map", url: "/snap/", blurb: "our daily Irish jigsaw. Fit Irish counties across five trickier levels, plus a mirrored bonus round." }
  };
  const SIDE = ["meas", "focal", "gander", "snap", "penned", "ceathrar"];
  const ALL = ["craic"].concat(SIDE);

  const pad = n => String(n).padStart(2, "0");
  const d0 = new Date(), TODAY = d0.getFullYear() + "-" + pad(d0.getMonth() + 1) + "-" + pad(d0.getDate());
  // Craic the Map's game number (game #1 = 1 Dec 2026). The other games take turns being
  // first after Craic.
  const dayNo = Math.round((Date.UTC(d0.getFullYear(), d0.getMonth(), d0.getDate()) - Date.UTC(2026, 11, 1)) / 864e5) + 1;
  const sideOrder = () => { const k = ((dayNo - 11) % SIDE.length + SIDE.length) % SIDE.length; return SIDE.slice(k).concat(SIDE.slice(0, k)); };

  function load() {
    let s = null;
    try { s = JSON.parse(localStorage.getItem(KEY)); } catch (e) { }
    if (!s || s.day !== TODAY || !Array.isArray(s.order)) s = { day: TODAY, order: [], scores: {}, asked: {} };
    s.scores = s.scores || {}; s.asked = s.asked || {};
    return s;
  }
  function save(s) { try { localStorage.setItem(KEY, JSON.stringify(s)); } catch (e) { } }

  function record(id, score) {
    const s = load();
    if (!GAMES[id]) return s;
    if (!s.order.includes(id)) s.order.push(id);
    if (typeof score === "number" && isFinite(score)) s.scores[id] = Math.round(score);
    save(s); return s;
  }
  // Launch spotlight: for 7 days (20–26 Dec 2026, game #20–#26), Snap-the-Map is always
  // the first suggestion after every game, and the second rotates through the other games.
  // From game #27 (27 Dec 2026) it automatically reverts to normal rotation.
  const SPOTLIGHT_START = 20, SPOTLIGHT_END = 26;
  function nextGame(s) {
    s = s || load();
    const inSpotlight = dayNo >= SPOTLIGHT_START && dayNo <= SPOTLIGHT_END;
    if (inSpotlight) {
      const rot = sideOrder().filter(g => g !== "snap");
      const left = ["snap"].concat(rot, ["craic"]).filter(g => !s.order.includes(g));
      return left.length ? left[0] : null;
    }
    const left = ["craic"].concat(sideOrder()).filter(g => !s.order.includes(g));
    if (!left.length) return null;
    if (left.includes("craic")) return "craic"; // Craic the Map is always the first suggestion
    return left[0];
  }

  const esc = t => String(t).replace(/[&<>"]/g, c => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" })[c]);
  const fmt = n => Number(n).toLocaleString("en-IE");

  function shareText(s) {
    // three lines only: each game's icon and score, the total, the link
    const games = ALL;
    const line = games.map(g => GAMES[g].icon + " " + (s.scores[g] != null ? fmt(s.scores[g]) : "✓")).join("  ");
    const sum = games.reduce((t, g) => t + (Number(s.scores[g]) || 0), 0);
    return line + "\n🏆 " + fmt(sum) + " points\n" + location.origin;
  }

  function css() {
    if (document.getElementById("suiteCss")) return;
    const st = document.createElement("style"); st.id = "suiteCss";
    st.textContent = `.suite-ov{position:fixed;inset:0;background:rgba(6,20,22,.55);display:grid;place-items:center;padding:16px;z-index:9999}
.suite-ov[hidden]{display:none}
.suite-box{width:min(460px,100%);max-height:min(88vh,760px);overflow:auto;position:relative;background:var(--panel,#fff);color:var(--ink,#10231f);border:1px solid var(--line,#d5e0d2);border-radius:16px;padding:20px 18px 18px;text-align:center;font-family:Figtree,system-ui,sans-serif;box-shadow:0 18px 50px rgba(0,0,0,.3)}
.suite-box h2{margin:2px 0 6px;font-size:22px}.suite-box p{margin:6px 0;line-height:1.45}
.suite-icon{font-size:46px;line-height:1;margin:4px 0 6px}
.suite-x{position:absolute;top:8px;right:8px;width:36px;height:36px;border-radius:10px;border:1px solid var(--line,#d5e0d2);background:transparent;color:inherit;font-size:16px;cursor:pointer}
.suite-row{display:flex;gap:8px;flex-wrap:wrap;justify-content:center;margin-top:14px}
.suite-btn{flex:1 1 9em;border:0;border-radius:14px;padding:12px 18px;font:800 17px Figtree,sans-serif;background:var(--hi,#ff6a2b);color:#fff;cursor:pointer;min-height:50px;text-decoration:none;display:inline-flex;align-items:center;justify-content:center;gap:6px}
.suite-btn.alt{background:transparent;color:inherit;border:1px solid var(--line,#d5e0d2)}
.suite-btn.wa{background:#25d366}
.suite-dots{display:flex;justify-content:center;gap:6px;margin:10px 0 2px;font-size:20px}
.suite-dots span{opacity:.35}.suite-dots span.on{opacity:1}
.suite-list{list-style:none;padding:0;margin:12px 0 4px;text-align:left}
.suite-list li{display:flex;justify-content:space-between;gap:10px;padding:8px 2px;border-bottom:1px solid var(--line,#d5e0d2)}
.suite-list b{font-weight:800}
.suite-foot{font-size:13px;color:var(--soft,#4d6359);margin-top:10px}
a.suite-chip{display:inline-flex;align-items:center;gap:4px;border:0;border-radius:999px;padding:6px 14px;min-height:40px;background:var(--good,#2f9e55);color:#fff;font:800 14px Figtree,sans-serif;text-decoration:none}
.suite-ylt{margin:0 0 14px;padding:12px;border-radius:12px;border:1px solid var(--good,#2f9e55);background:rgba(47,158,85,.08);text-align:center}
.suite-ylt-h{font-weight:800;font-size:15px}
.suite-ylt-row{display:flex;gap:8px;align-items:center}
.suite-ylt-row input{flex:1;min-width:0;padding:9px 10px;border-radius:10px;border:1px solid var(--line,#d5e0d2);font:600 15px Figtree,sans-serif;background:var(--panel,#fff);color:var(--ink,#10231f)}`;
    document.head.appendChild(st);
  }

  function dots(s) {
    return `<div class="suite-dots" aria-label="${s.order.length} of ${ALL.length} games played today">${ALL.map(g => `<span class="${s.order.includes(g) ? "on" : ""}" title="${esc(GAMES[g].name)}">${GAMES[g].icon}</span>`).join("")}</div>`;
  }

  function popHTML(id, s) {
    const n = nextGame(s);
    if (!n) {
      const rows = s.order.map(g => `<li><span>${GAMES[g].icon} ${esc(GAMES[g].name)}</span><b>${s.scores[g] != null ? fmt(s.scores[g]) + " pts" : "done"}</b></li>`).join("");
      return `<div class="suite-icon">🏆</div><h2>You've done the full set!</h2><p>All seven Irish daily games, done for today. Maith thú!</p><ul class="suite-list">${rows}</ul>
<div class="suite-row"><a class="suite-btn wa" href="https://api.whatsapp.com/send?text=${encodeURIComponent(shareText(s))}" target="_blank" rel="noopener">WhatsApp</a><button class="suite-btn alt" id="suiteCopy">Copy</button></div>
<p class="suite-foot">Seven new games at midnight.</p>${installOffer()}`;
    }
    const g = GAMES[n], left = ALL.length - s.order.length;
    return `<div class="suite-icon">${g.icon}</div><h2>Fancy another one?</h2><p>Next up is <b>${esc(g.name)}</b>, ${esc(g.blurb)}</p>${dots(s)}
<div class="suite-row"><a class="suite-btn" href="${g.url}">Play ${esc(g.name)}</a><button class="suite-btn alt" id="suiteLater">Not now</button></div>
<p class="suite-foot">${left} game${left === 1 ? "" : "s"} left in today's set. Your ${esc(GAMES[id].name)} score is saved.</p>${installOffer()}`;
  }

  // "Add to Home Screen" line from pwa.js (once a day, only where the browser supports it)
  // At most one extra line under the pop-up's buttons: the install offer if it's due, otherwise the backup link
  const installOffer = () => (window.PWA ? window.PWA.offerHTML() : "") || backupLink();
  // Until the player has a progress code, a quiet link to /progress/ (progress.js)
  const backupLink = () => (window.Progress && !window.Progress.code() ? `<p class="suite-foot"><a href="/progress/" style="color:inherit">💾 Keep your levels and streaks safe with a progress code</a></p>` : "")
    + (getYLT() ? "" : `<p class="suite-foot" style="margin-top:6px"><a href="https://yule-love-this.onrender.com/create?cat=groups" target="_blank" rel="noopener" style="color:inherit">👥 Challenge your WhatsApp group →</a></p>`);

  function show(id) {
    css();
    const s = load();
    let ov = document.getElementById("suiteOv");
    if (!ov) {
      ov = document.createElement("div"); ov.id = "suiteOv"; ov.className = "suite-ov";
      ov.innerHTML = `<div class="suite-box" role="dialog" aria-modal="true" aria-labelledby="suiteH"><button class="suite-x" id="suiteX" aria-label="Close">✕</button><div id="suiteBody"></div></div>`;
      document.body.appendChild(ov);
      ov.addEventListener("click", e => { if (e.target === ov) close(); });
      document.addEventListener("keydown", e => { if (e.key === "Escape" && !ov.hidden) close(); });
    }
    const body = document.getElementById("suiteBody");
    const lastScore = (s.scores && s.scores[id] != null) ? s.scores[id] : null;
    body.innerHTML = yltCardHTML(id, lastScore) + popHTML(id, s);
    const h = body.querySelector("h2"); if (h) h.id = "suiteH";
    ov.hidden = false;
    document.getElementById("suiteX").onclick = close;
    const later = document.getElementById("suiteLater"); if (later) later.onclick = close;
    const copy = document.getElementById("suiteCopy");
    if (copy) copy.onclick = () => { try { navigator.clipboard.writeText(shareText(s)); copy.textContent = "Copied!"; } catch (e) { } };
    wireYLT(body, lastScore);
    if (window.PWA) window.PWA.wire(body);
    const first = body.querySelector("a.suite-btn"); if (first) first.focus();
  }
  function close() { const ov = document.getElementById("suiteOv"); if (ov) ov.hidden = true; }

  // Wait until the game's own pop-up (for example the league sheet or county picker) is closed.
  function whenFree(fn, tries) {
    const busy = Array.from(document.querySelectorAll("#sheet, #lgSheet")).some(el => !el.hidden);
    if (busy && (tries || 0) < 600) return setTimeout(() => whenFree(fn, (tries || 0) + 1), 1000);
    fn();
  }

  captureYLT();
  window.Suite = {
    GAMES,
    mark(id, score) { record(id, score); },
    finish(id, score, delay) {
      const s = record(id, score);
      if (s.asked[id]) return; // once a day per game, so a replay doesn't nag
      s.asked[id] = 1; save(s);
      setTimeout(() => whenFree(() => show(id)), delay == null ? 2000 : delay);
    },
    next: () => nextGame(),
    show,
    chipHTML() {
      css();
      const n = nextGame();
      if (!n) return `<a class="suite-chip" href="#" onclick="Suite.show();return false">🏆 Full set done</a>`;
      return `<a class="suite-chip" href="${GAMES[n].url}">Next up: ${GAMES[n].icon} ${esc(GAMES[n].name)} →</a>`;
    },
    _state: load
  };
})();
