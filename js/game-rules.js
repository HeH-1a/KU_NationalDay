/**
 * game-rules.js — shows the active event year's game limits on any page.
 *  - [data-game-max]   → the most games a guest can play (default 6)
 *  - [data-game-wins]  → the wins needed for an award (default 4)
 *  - [data-game-examples] (a <ul>) → a few "Won X out of Y" examples built from the limits
 * The numbers sit in their own elements, so the words around them translate (js/i18n/ar.js).
 * The numbers come from the server (the active event year's game limits, Event settings).
 */
(function () {
  "use strict";

  var DEFAULTS = { max: 6, wins: 4 };

  // The active year's limits from the server (GET /api/session → games); defaults until it answers
  var current = DEFAULTS;
  function rules() { return current; }

  function example(won, played, ok) {
    return '<li><span><span>Won</span> <span class="tabular">' + won + "</span> <span>out of</span> <span class=\"tabular\">" + played +
      "</span></span>" + (ok ? '<span class="badge badge--ok">Qualifies</span>' : '<span class="badge">Not yet</span>') + "</li>";
  }

  function fill() {
    var r = rules();
    document.querySelectorAll("[data-game-max]").forEach(function (el) { el.textContent = r.max; });
    document.querySelectorAll("[data-game-wins]").forEach(function (el) { el.textContent = r.wins; });
    document.querySelectorAll("[data-game-examples]").forEach(function (ul) {
      var rows = [example(r.wins, r.wins, true)];
      if (r.max > r.wins) rows.push(example(r.wins, r.max, true));
      if (r.wins > 1) rows.push(example(r.wins - 1, r.max, false));
      ul.innerHTML = rows.join("");
    });
  }

  window.KUND_GAME_RULES = { get: rules, fill: fill };
  if (document.readyState === "loading") document.addEventListener("DOMContentLoaded", fill); else fill();
  if (window.KUND_API) window.KUND_API.session().then(function (s) {
    if (s && s.games && s.games.max > 0 && s.games.wins > 0) { current = { max: s.games.max, wins: s.games.wins }; fill(); }
  });
  document.addEventListener("components:ready", fill);   // the award pop-up is a shared component
})();
