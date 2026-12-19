/* Craic the Map: which places each daily game uses.
   Each day has one place per level (1-5) plus one bonus place. A place can't come back until
   at least MAX_WINDOW days have passed, so nobody sees the same place twice in a row of days.
   The schedule is worked out day by day from game #1 (1 Dec 2026), so every player gets the same game.

   Adding places: append them with a start day as an extra last field (the day number the place may
   first appear, after the deploy), so games already played don't change. Never remove or rename a place
   that has been used; it changes the games after the day it was used. Run `npm test` after any change. */
(function (root) {
"use strict";
const LEVELS = [1, 2, 3, 4, 5];
const SLACK = 4; // spare places per pool, so the picker has some choice (for category variety)

/* Games already played, kept exactly as they were. Games 1-3 came from the first random picker;
   games 4-18 from the old least-recently-used picker, which after the big batch of new places (day 14)
   served only new, mostly obscure places. Game 19 was swapped on the day for better-known places. */
const PLAYED = {
  1: ["Cliffs of Moher", "Rock of Cashel", "Enniskillen", "Lough Ree", "Carrowmore", "Inishmurray"],
  2: ["Limerick", "Rock of Cashel", "Semple Stadium", "Carlingford", "Lough Gur", "Lough Ouler"],
  3: ["Limerick", "Lough Neagh", "Carrauntoohil", "Dún Aonghasa", "Belmullet", "Corlea Trackway"],
  4: ["Waterford", "Glendalough", "Nowlan Park", "Lough Ennell", "Dursey Island", "Inniskeen"],
  5: ["Wexford", "Ben Bulben", "Pearse Stadium", "Birr Castle", "Graiguenamanagh", "Gougane Barra"],
  6: ["Croke Park", "Kinsale", "Trim Castle", "Strokestown Park", "Lough Allen", "Kilmacduagh"],
  7: ["Giant's Causeway", "Lough Mask", "Bantry", "Céide Fields", "Fore Abbey", "Navan Fort"],
  8: ["Blarney Castle", "Athlone", "Lough Conn", "Dr Hyde Park", "Staigue Fort", "Monasterboice"],
  9: ["Derry", "Killarney", "Skellig Michael", "Lower Lough Erne", "Tory Island", "Glenveagh Castle"],
  10: ["Newry", "Clonmel", "Kylemore Abbey", "Malin Head", "Lough Key", "Rathcroghan"],
  11: ["Drogheda", "Croagh Patrick", "Cahir Castle", "MacHale Park", "Lough Ramor", "Shannon Pot"],
  12: ["Carlow", "Páirc Uí Chaoimh", "Lugnaquilla", "Ballintubber Abbey", "Glencolmcille", "Ardboe Cross"],
  13: ["Cork", "Cavan", "Lough Corrib", "Mizen Head", "Grianán of Aileach", "Slemish"],
  14: ["Dublin", "Kells", "Old Head of Kinsale", "Inch Beach", "Gorey services", "Inishtearaght Lighthouse"],
  15: ["Naas", "Fastnet Lighthouse", "Mellifont Abbey", "Birdhill services", "Lough Gowna", "Rock of Dunamase"],
  16: ["Coleraine", "Mussenden Temple", "Lusk services", "Lough Oughter", "Tuskar Rock Lighthouse", "Slieve Donard"],
  17: ["Armagh", "Westport", "Errigal", "Timahoe Round Tower", "Hook Lighthouse", "Hill of Allen"],
  18: ["Navan", "Ballinasloe", "Inisheer", "Lough Sheelin", "Dungiven Priory", "Rathlin O'Birne Lighthouse"],
  19: ["Galway", "Kilkenny", "Dingle", "Hill of Tara", "Loop Head", "Slieve League"]
};

/* From game 20 a place can come back after MAX_WINDOW days, and each pool is picked from at random
   rather than "never used first", so the well-known places mix back in with the newer ones. */
const MAX_WINDOW = 14;
const OBSCURE_BATCH = 14; // start day of the big Dec 2026 batch (services, small lighthouses, county grounds)
const OBSCURE_PENALTY = 0.1; // so that batch comes up less often than the better-known places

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
  const windowAt = d => Math.min(MAX_WINDOW, Math.min(...pools.map(p => p.filter(x => x.from <= d).length)) - SLACK);
  const window = windowAt(Infinity);
  const last = new Map(); // place name -> last day it was used
  const days = [null];

  function deal(d) {
    if (PLAYED[d]) return PLAYED[d].map(n => byName.get(n));
    const r = rng(mix(d)), used = new Set(), out = [], win = windowAt(d);
    for (const pool of pools) {
      const ok = pool.filter(p => p.from <= d && !(last.get(p.en) > d - win - 1));
      /* a daily shuffle of everything allowed today, with a head start for the better-known places
         over the obscure day-14 batch */
      const ranked = ok.map(p => [r() + (p.from === OBSCURE_BATCH ? OBSCURE_PENALTY : 0), p]).sort((a, b) => a[0] - b[0]).map(x => x[1]);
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
