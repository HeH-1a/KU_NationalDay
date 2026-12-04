/**
 * draw-service.js — picks the next grand prize winner (phase 1 stand-in for the server draw).
 *
 * The wheel (draw-wheel.js) never chooses a winner; it asks this service for the next draw
 * and animates to the Guest ID it returns.
 *
 * Phase 1: a random pick from the entry pool in the test database (checked-in guests never drawn
 * before — see draw-records.js), skipping any Guest ID passed in "excluded".
 * Phase 2: replace next() with a call to the draw API; the server does the random pick from
 * the real entry pool and records it in the database.
 */
(function () {
  "use strict";

  function randomIndex(max) {
    if (window.crypto && window.crypto.getRandomValues) {
      var buf = new Uint32Array(1);
      window.crypto.getRandomValues(buf);
      return buf[0] % max;
    }
    return Math.floor(Math.random() * max);
  }

  window.KUND_DRAW = {
    /** @param {string[]} excluded Guest IDs already drawn. @returns {{id:string,name:string}|null} */
    next: function (excluded) {
      var records = window.KUND_DRAW_RECORDS;
      var pool = records && records.pool ? records.pool() : [];
      var skip = {};
      (excluded || []).forEach(function (id) { skip[id] = true; });
      var eligible = pool.filter(function (g) { return !skip[g.id]; });
      if (!eligible.length) return null;
      return eligible[randomIndex(eligible.length)];
    }
  };
})();
