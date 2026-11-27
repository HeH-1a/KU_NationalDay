/**
 * it-desk.js — live win-rate preview for the IT Desk recorder.
 * Uses the same integer rule as the server will: eligible when
 * played > 0 AND won * 100 >= 75 * played.
 */
(function () {
  "use strict";

  var form = document.getElementById("recorder");
  if (!form) return;

  var THRESHOLD = 75;
  var played = form.querySelector("#played");
  var won = form.querySelector("#won");

  function update() {
    var p = Math.max(0, Number(played.value) || 0);
    var w = Math.max(0, Number(won.value) || 0);
    var invalid = w > p;
    var rate = p > 0 ? Math.round((w / p) * 1000) / 10 : 0;
    var eligible = !invalid && p > 0 && w * 100 >= THRESHOLD * p;

    form.querySelector("[data-win-rate]").textContent = p > 0 && !invalid ? rate + "%" : "—";
    var bar = form.querySelector("[data-win-bar]");
    bar.style.width = invalid ? "0%" : Math.min(100, rate) + "%";
    bar.classList.toggle("progress__bar--ok", eligible);
    form.querySelector("[data-eligibility]").innerHTML = eligible
      ? '<span class="badge badge--ok">Qualifies for a teddy bear</span>'
      : '<span class="badge">Below 75% — does not qualify yet</span>';
    form.querySelector("[data-won-error]").hidden = !invalid;
    won.setAttribute("aria-invalid", String(invalid));
    form.querySelector("[data-save]").disabled = invalid;
  }

  form.addEventListener("input", update);
  update();
})();
