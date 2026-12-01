/**
 * draw-service.js — picks the next grand prize winner (phase 1 stand-in for the server draw).
 *
 * The wheel (draw-wheel.js) never chooses a winner; it asks this service for the next draw
 * and animates to the Guest ID it returns.
 *
 * Phase 1: a random pick from the sample entry pool in <script id="draw-pool">, skipping every
 * Guest ID that was already drawn (confirmed or cancelled).
 * Phase 2: replace next() with a call to the draw API; the server does the random pick from
 * the real entry pool and records it in the database.
 */
(function () {
  "use strict";

  var poolEl = document.getElementById("draw-pool");
  var pool = {};
  try { pool = JSON.parse(poolEl ? poolEl.textContent : "{}"); } catch (e) { pool = {}; }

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
      var skip = {};
      (excluded || []).forEach(function (id) { skip[id] = true; });
      var eligible = Object.keys(pool).filter(function (id) { return !skip[id]; });
      if (!eligible.length) return null;
      var id = eligible[randomIndex(eligible.length)];
      return { id: id, name: pool[id] };
    }
  };
})();
