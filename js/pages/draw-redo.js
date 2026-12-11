/**
 * draw-redo.js — "Redo the spin for guests" on the grand prize draw page (administrators only).
 *
 * The button ([data-redo-open], on the page header and in the ceremony) is shown only to an
 * administrator viewing the active event year; the server refuses everyone else
 * (POST /api/draws/redo, area draws.redo). It opens #redo-dialog with every guest drawn this year
 * (winner, waiting for a decision, or an earlier cancelled draw). The chosen guests go back into
 * the entry pool: a winner loses the win and its "Grand prize"; a draw waiting for a decision is
 * cleared (an absent winner). The records (draw-records.js) and the wheel (draw-wheel.js) are
 * refreshed straight away; the ceremony stays open.
 */
(function () {
  "use strict";

  var K = window.KUND_KIT;
  var records = window.KUND_DRAW_RECORDS;
  var dialog = document.getElementById("redo-dialog");
  if (!records || !dialog) return;

  var openers = document.querySelectorAll("[data-redo-open]");
  var list = dialog.querySelector("[data-redo-list]");
  var all = dialog.querySelector("[data-redo-all]");
  var confirmBtn = dialog.querySelector("[data-redo-confirm]");
  var STATUS = { confirm: ["badge--ok", "Winner"], pending: ["badge--warn", "Awaiting decision"], cancel: ["badge--danger", "Cancelled · absent"] };

  function esc(s) { return K ? K.esc(s) : String(s); }
  function isAdmin() { var me = window.KUND_STAFF && window.KUND_STAFF.current; return !!(me && me.role === "admin"); }

  function showButtons() {
    var show = isAdmin() && !records.readOnly() && records.draws().length > 0;
    openers.forEach(function (b) { b.hidden = !show; });
  }

  function picked() {
    return Array.prototype.map.call(list.querySelectorAll("input[data-redo-guest]:checked"), function (c) { return c.getAttribute("data-redo-guest"); });
  }
  function update() {
    var n = picked().length, total = list.querySelectorAll("input[data-redo-guest]").length;
    confirmBtn.disabled = n === 0;
    all.checked = total > 0 && n === total;
    all.indeterminate = n > 0 && n < total;
  }

  function fill() {
    var draws = records.draws();
    list.innerHTML = draws.length ? draws.map(function (d) {
      var s = STATUS[d.status] || ["", d.status];
      return '<label class="check"><input type="checkbox" data-redo-guest="' + esc(d.guest) + '"> <span><span class="code-tag" translate="no">' + esc(d.guest) +
        "</span> <strong>" + esc(d.name) + '</strong> <span class="small muted">· #' + d.no + '</span> <span class="badge ' + s[0] + '">' + s[1] + "</span></span></label>";
    }).join("") : '<p class="muted">No guests have been drawn this year.</p>';
    update();
  }

  openers.forEach(function (b) {
    b.addEventListener("click", function () {
      if (window.KUND_WHEEL && window.KUND_WHEEL.busy()) { if (K) K.toast("Wait for the spin to finish."); return; }
      fill();
      dialog.showModal();
    });
  });
  list.addEventListener("change", update);
  all.addEventListener("change", function () {
    list.querySelectorAll("input[data-redo-guest]").forEach(function (c) { c.checked = all.checked; });
    update();
  });

  confirmBtn.addEventListener("click", function () {
    var ids = picked();
    if (!ids.length) return;
    confirmBtn.disabled = true;
    records.redo(ids).then(function (ok) {
      update();
      if (!ok) return;
      dialog.close();
      if (window.KUND_WHEEL) window.KUND_WHEEL.resync();
      showButtons();
      if (K) K.toast("Back in the draw:", ids.join(" · "));
    });
  });

  // Who is signed in is confirmed by the server shortly after the page loads
  (records.ready || Promise.resolve()).then(showButtons, showButtons);
  document.addEventListener("kund:draws", showButtons);   // after every draw, decision or redo
  setTimeout(showButtons, 1500);
})();
