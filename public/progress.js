/* Progress backup and restore for all seven games.

   Every game keeps its progress (levels, streaks, stats, today's game, league player id) in
   this browser's localStorage only. A progress code copies all of it to the server, so it can
   be restored on a new phone, another browser, or after site data is cleared.

   - The player gets a code on /progress/ (Progress.create). From then on the backup updates by
     itself: when a page opens (at most every 10 minutes), after each finished game, and when
     the page is hidden.
   - Restoring (Progress.restore) replaces this browser's game progress with the saved copy and
     keeps the code, so the backup carries on from the new device.
   Loaded on every game page; /progress/ is the page for getting and using a code. */
(function () {
  const KEY = "craic-progress-v1";            // { code, at } on this browser
  const SKIP = [KEY, "craic-pwa-v1"];         // per-device settings, not progress
  const EVERY = 10 * 60 * 1000;

  function me() { try { return JSON.parse(localStorage.getItem(KEY)) || {}; } catch (e) { return {}; } }
  function setMe(v) { try { localStorage.setItem(KEY, JSON.stringify(v)); } catch (e) { } }

  function snapshot() {
    const out = {};
    for (let i = 0; i < localStorage.length; i++) {
      const k = localStorage.key(i);
      if (!k || SKIP.includes(k) || !/^[a-z0-9._-]{1,40}$/i.test(k)) continue;
      out[k] = localStorage.getItem(k);
    }
    return out;
  }

  async function post(path, payload, keepalive) {
    const body = JSON.stringify(payload);
    const r = await fetch(path, { method: "POST", headers: { "Content-Type": "application/json" }, body, keepalive: !!keepalive && body.length < 60000 });
    const j = await r.json().catch(() => ({}));
    if (!r.ok) { const e = new Error(j.error || "Something went wrong. Try again."); e.status = r.status; throw e; }
    return j;
  }

  async function create() {
    const data = snapshot();
    if (!Object.keys(data).length) data["craic-progress-start"] = new Date().toISOString();
    const j = await post("/api/progress", { data });
    setMe({ code: j.code, at: Date.now() });
    return j.code;
  }

  let busy = false;
  // minAge: skip if the last backup is newer than this many ms
  async function sync(minAge, keepalive) {
    const m = me();
    if (!m.code || busy) return;
    if (m.at && Date.now() - m.at < (minAge || 0)) return;
    const data = snapshot();
    if (!Object.keys(data).length) return;
    busy = true;
    try { await post("/api/progress", { code: m.code, data }, keepalive); setMe({ code: m.code, at: Date.now() }); }
    catch (e) { if (e.status === 404) setMe({ code: m.code, at: m.at, lost: true }); }
    finally { busy = false; }
  }

  async function restore(code) {
    const j = await post("/api/progress/restore", { code });
    const data = j.data || {};
    // Clear this browser's own progress first so the two don't mix, then write the saved copy.
    const old = Object.keys(snapshot());
    old.forEach(k => { try { localStorage.removeItem(k); } catch (e) { } });
    Object.entries(data).forEach(([k, v]) => { try { localStorage.setItem(k, v); } catch (e) { } });
    setMe({ code: j.code, at: Date.now() });
    return { code: j.code, savedAt: j.savedAt, data };
  }

  // Nicely grouped "1234-5678" for showing a code.
  const pretty = c => c ? c.slice(0, 4) + "-" + c.slice(4) : "";

  window.Progress = { code: () => me().code || null, lost: () => !!me().lost, snapshot, create, sync, restore, pretty };

  // Automatic updates once a code exists
  window.addEventListener("load", () => {
    setTimeout(() => sync(EVERY), 4000);
    // after each finished daily game
    if (window.Suite && typeof Suite.finish === "function" && !Suite.finish._progress) {
      const f = Suite.finish;
      Suite.finish = function () { const r = f.apply(this, arguments); setTimeout(() => sync(0), 3000); return r; };
      Suite.finish._progress = 1;
    }
  });
  document.addEventListener("visibilitychange", () => { if (document.visibilityState === "hidden") sync(60000, true); });
})();
