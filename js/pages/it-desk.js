/**
 * it-desk.js — win-rate display for the IT Desk recorder.
 * Uses the same integer rule as the server will: eligible when
 * played > 0 AND won * 100 >= 75 * played.
 * Games are recorded one at a time by js/admin/pages/it-desk.js, which calls
 * window.KUND_ITDESK.show(played, won) after each change. That script also sends or
 * withdraws the guest's award pop-up (js/notices.js), only after the game is saved.
 */
(function () {
  "use strict";

  var box = document.getElementById("recorder");
  if (!box) return;

  var THRESHOLD = 75;

  function show(played, won) {
    var p = Math.max(0, Number(played) || 0);
    var w = Math.min(p, Math.max(0, Number(won) || 0));
    var rate = p > 0 ? Math.round((w / p) * 1000) / 10 : 0;
    var eligible = p > 0 && w * 100 >= THRESHOLD * p;

    box.querySelector("[data-total-played]").textContent = p;
    box.querySelector("[data-total-won]").textContent = w;
    box.querySelector("[data-win-rate]").textContent = p > 0 ? rate + "%" : "—";
    var bar = box.querySelector("[data-win-bar]");
    bar.style.width = Math.min(100, rate) + "%";
    bar.classList.toggle("progress__bar--ok", eligible);
    box.querySelector("[data-eligibility]").innerHTML = eligible
      ? '<span class="badge badge--ok">Qualifies for an award</span>'
      : p > 0 ? '<span class="badge">Below 75% — does not qualify yet</span>'
      : '<span class="badge">No games recorded yet</span>';
    return eligible;
  }

  window.KUND_ITDESK = { show: show };
})();
