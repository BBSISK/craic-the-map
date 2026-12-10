/* Craic the Map: which places each daily game uses.
   Each day has one place per level (1-5) plus one bonus place. A place can't come back until
   at least NO_REPEAT_DAYS days have passed, so nobody sees the same place twice in a row of days.
   The schedule is worked out day by day from game #1 (1 Dec 2026), so every player gets the same game.

   Adding places: append them with a start day as an extra last field (the day number the place may
   first appear, after the deploy), so games already played don't change. Never remove or rename a place
   that has been used; it changes the games after the day it was used. Run `npm test` after any change. */
(function (root) {
"use strict";
const LEVELS = [1, 2, 3, 4, 5];
const SLACK = 4; // spare places per pool, so the picker has some choice (for category variety)

/* Games 1-3 were dealt by the first random picker, before this schedule existed. Kept as played. */
const PLAYED = {
  1: ["Cliffs of Moher", "Rock of Cashel", "Enniskillen", "Lough Ree", "Carrowmore", "Inishmurray"],
  2: ["Limerick", "Rock of Cashel", "Semple Stadium", "Carlingford", "Lough Gur", "Lough Ouler"],
  3: ["Limerick", "Lough Neagh", "Carrauntoohil", "Dún Aonghasa", "Belmullet", "Corlea Trackway"]
};

function rng(seed) { let s = seed % 2147483647; if (s <= 0) s += 2147483646; return () => (s = s * 16807 % 2147483647) / 2147483647; }
const mix = n => { let h = (n * 2654435761) >>> 0; h ^= h >>> 15; h = Math.imul(h, 2246822519) >>> 0; h ^= h >>> 13; return (h % 2147483646) + 1; };

function makeSchedule(placesRaw, bonusRaw) {
  const places = placesRaw.map(([en, cat, lvl, , , , , , , from]) => ({ en, cat, lvl, from: from || 1 }));
  const bonus = bonusRaw.map(([en, , , , , , , from]) => ({ en, cat: "bonus", from: from || 1 }));
  const pools = LEVELS.map(l => places.filter(p => p.lvl === l)).concat([bonus]);
  const byName = new Map(places.concat(bonus).map(p => [p.en, p]));
  /* The no-repeat window is set by the smallest pool, less some slack so there is always a choice.
     It is worked out per day from the places live on that day, so adding places with a later start
     day never changes the games before it. */
  const windowAt = d => Math.min(...pools.map(p => p.filter(x => x.from <= d).length)) - SLACK;
  const window = windowAt(Infinity);
  const last = new Map(); // place name -> last day it was used
  const days = [null];

  function deal(d) {
    if (PLAYED[d]) return PLAYED[d].map(n => byName.get(n));
    const r = rng(mix(d)), used = new Set(), out = [], win = windowAt(d);
    for (const pool of pools) {
      const ok = pool.filter(p => p.from <= d && !(last.get(p.en) > d - win - 1));
      /* least recently used first (never used counts as oldest), then a daily shuffle */
      const ranked = ok.map(p => [last.has(p.en) ? last.get(p.en) : -1, r(), p]).sort((a, b) => a[0] - b[0] || a[1] - b[1]).map(x => x[2]);
      const choice = ranked.slice(0, SLACK + 1);
      const p = choice.find(p => !used.has(p.cat)) || choice[0];
      used.add(p.cat); out.push(p);
    }
    return out;
  }

  /* Returns the six place names for day d (five levels, then the bonus). */
  function day(d) {
    for (let k = days.length; k <= d; k++) {
      const g = deal(k);
      g.forEach(p => last.set(p.en, k));
      days.push(g.map(p => p.en));
    }
    return days[Math.max(1, d)];
  }
  return { day, window, windowAt };
}

const api = { makeSchedule, PLAYED };
if (typeof module === "object" && module.exports) module.exports = api;
else root.CTM_SCHEDULE = api;
})(typeof window !== "undefined" ? window : this);
