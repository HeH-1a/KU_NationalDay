/**
 * it-desk.js — progress display for the IT Desk recorder.
 * Award rule (same as the server will use): a guest qualifies with at least the year's
 * "wins needed" (default 4), and can play at most the year's "maximum games" (default 6).
 * The limits are set in Event settings (KUND_DB.gameRules).
 * Totals (games played, games won) are saved by js/admin/pages/it-desk.js, which calls
 * window.KUND_ITDESK.show(played, won) after each change. That script also sends or
 * withdraws the guest's award pop-up (js/notices.js), only after the totals are saved.
 */
(function () {
  "use strict";

  var box = document.getElementById("recorder");
  if (!box) return;

  function rules() {
    return window.KUND_DB && window.KUND_DB.gameRules ? window.KUND_DB.gameRules() : { max: 6, wins: 4 };
  }

  function show(played, won) {
    var r = rules();
    var p = Math.max(0, Number(played) || 0);
    var w = Math.min(p, Math.max(0, Number(won) || 0));
    var eligible = w >= r.wins;

    box.querySelector("[data-total-played]").textContent = p;
    box.querySelector("[data-total-won]").textContent = w;
    box.querySelector("[data-win-count]").textContent = w;
    box.querySelectorAll("[data-game-max]").forEach(function (el) { el.textContent = r.max; });
    box.querySelectorAll("[data-game-wins]").forEach(function (el) { el.textContent = r.wins; });
    var bar = box.querySelector("[data-win-bar]");
    bar.style.width = Math.min(100, Math.round(w * 100 / r.wins)) + "%";
    bar.classList.toggle("progress__bar--ok", eligible);
    // Can the guest still reach the wins needed with the games they have left?
    var canStill = w + Math.max(0, r.max - p) >= r.wins;
    box.querySelector("[data-eligibility]").innerHTML = eligible
      ? '<span class="badge badge--ok">Qualifies for an award</span>'
      : p === 0 ? '<span class="badge">No games recorded yet</span>'
      : canStill ? '<span class="badge">Not enough wins yet</span>'
      : '<span class="badge badge--danger">Can no longer reach the wins needed</span>';
    return eligible;
  }

  window.KUND_ITDESK = { show: show };
})();
