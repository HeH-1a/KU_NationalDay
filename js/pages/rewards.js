/**
 * rewards.js — "My prizes" on the guest Rewards page.
 *
 * Lists only GRAND PRIZE wins: draws of the prize wheel that staff confirmed for the
 * signed-in guest ("draws" rows with status "confirm", every event year). Prizes typed in
 * by hand on the staff Winner announcements page are not shown here. A cancelled draw
 * (winner absent) or one still waiting for a decision never appears.
 *
 * Phase 1: read from the browser test database (js/store.js).
 * Phase 2: the server sends the signed-in guest's confirmed draws.
 */
(function () {
  "use strict";

  var MONTHS = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];
  var ICON = '<span class="stat__icon stat__icon--flag" aria-hidden="true"><svg class="icon"><use href="../../assets/icons/icons.svg#trophy"/></svg></span>';

  // "2026-12-16T20:11" → "16 Dec 2026, 20:11" (js/i18n/i18n.js writes it in Arabic)
  function when(iso) {
    var m = /^(\d{4})-(\d{2})-(\d{2})T?(\d{2}:\d{2})?/.exec(iso || "");
    if (!m) return "";
    return parseInt(m[3], 10) + " " + MONTHS[parseInt(m[2], 10) - 1] + " " + m[1] + (m[4] ? ", " + m[4] : "");
  }

  function render() {
    var list = document.querySelector("[data-prizes]");
    var empty = document.querySelector("[data-prizes-empty]");
    if (!list || !empty) return;
    var me = window.KUND_SESSION && window.KUND_SESSION.guestId;
    var db = window.KUND_STORE && window.KUND_STORE.readDB();
    var wins = ((db && db.draws) || []).filter(function (d) { return d.guest === me && d.status === "confirm"; })
      .sort(function (a, b) { return a.at < b.at ? 1 : -1; });
    // Built with DOM text nodes only: nothing from the data is read as HTML
    list.textContent = "";
    wins.forEach(function (d) {
      var li = document.createElement("li");
      li.className = "list-row";
      li.innerHTML = ICON + '<div class="list-row__main"><strong>Grand prize</strong><small><span>Drawn on stage</span> · <span data-when></span></small></div>';
      li.querySelector("[data-when]").textContent = when(d.at);
      list.appendChild(li);
    });
    list.hidden = !wins.length;
    empty.hidden = !!wins.length;
  }

  if (document.readyState === "loading") document.addEventListener("DOMContentLoaded", render);
  else render();
  // Another tab (the draw on stage) confirmed a winner: show it straight away
  window.addEventListener("storage", function (event) { if (event.key === "kund-db") render(); });
})();
