/**
 * notices.js — congratulations pop-ups for guests (award and grand prize).
 *
 * Staff side (IT Desk, grand prize draw) sends a notice to a Guest ID:
 *   KUND_NOTICES.send({ to: "G-1042", type: "award" })   — results reach the wins needed for an award
 *   KUND_NOTICES.send({ to: "G-1063", type: "grand" })   — confirmed grand prize winner
 *   KUND_NOTICES.withdraw("G-1042", "award")             — results fell below the wins needed before the guest saw it
 *
 * Guest side: on every guest page (and shared pages while signed in) the pop-up opens for
 * the signed-in guest's unseen notices — #award-dialog and #grand-dialog have separate designs — — on load and live,
 * the moment a notice arrives. "Awesome!" marks it as seen.
 *
 * One notice per guest, type and EVENT YEAR: a guest who won the 2026 award is congratulated
 * again for 2027. The year is the active event year (KUND_DB) unless one is given.
 *
 * Phase 1 stand-in: notices are kept in this browser (localStorage) and reach other tabs
 * of the same browser instantly. Phase 2: the server stores them, the guest's phone
 * checks for new ones every few seconds, and an email is sent as well.
 */
(function () {
  "use strict";

  var KEY = "kund-notices";
  // Each notice type has its own pop-up design (components/winner-celebration.html)
  var DIALOGS = { award: "award-dialog", grand: "grand-dialog" };

  function load() {
    try { return JSON.parse(window.localStorage.getItem(KEY) || "[]"); } catch (e) { return []; }
  }
  function save(list) {
    try { window.localStorage.setItem(KEY, JSON.stringify(list)); } catch (e) { /* storage unavailable */ }
  }

  // The event year a notice belongs to (older notices without one count as no year)
  function yearOf(y) {
    if (y) return y;
    return window.KUND_DB ? window.KUND_DB.ACTIVE_YEAR : null;
  }
  function same(n, to, type, year) { return n.to === to && n.type === type && (n.year || null) === (year || null); }

  var api = {
    /** One notice per guest, type and event year: sending again does nothing. */
    send: function (notice) {
      if (!notice || !notice.to || !DIALOGS[notice.type]) return false;
      var year = yearOf(notice.year);
      var list = load();
      if (list.some(function (n) { return same(n, notice.to, notice.type, year); })) return false;
      list.push({ to: notice.to, type: notice.type, year: year, at: new Date().toISOString(), seen: false });
      save(list);
      return true;
    },
    /** Remove a notice (of the event year) the guest has not opened yet. */
    withdraw: function (to, type, year) {
      var y = yearOf(year);
      save(load().filter(function (n) { return !(same(n, to, type, y) && !n.seen); }));
    },
    list: load
  };
  window.KUND_NOTICES = api;

  /* ---------- Guest side: show the pop-up ---------- */
  var session = window.KUND_SESSION;
  if (!session || !session.signedIn || !session.guestId) return;

  var current = null; // notice on screen

  function check() {
    var openNow = Object.keys(DIALOGS).some(function (t) {
      var d = document.getElementById(DIALOGS[t]);
      return d && d.open;
    });
    if (openNow) return;
    // Grand prize first, then the award
    var next = load().filter(function (n) { return n.to === session.guestId && !n.seen; })
      .sort(function (a, b) { return a.type === "grand" ? -1 : b.type === "grand" ? 1 : 0; })[0];
    if (!next) return;
    var dialog = document.getElementById(DIALOGS[next.type]);
    if (!dialog) return;
    var idEl = dialog.querySelector("[data-notice-guest]");
    if (idEl) idEl.textContent = next.to;
    current = next;
    dialog.showModal();
  }

  function markSeen() {
    if (!current) return;
    var list = load();
    list.forEach(function (n) {
      if (same(n, current.to, current.type, current.year)) n.seen = true;
    });
    save(list);
    current = null;
    setTimeout(check, 300); // another unseen notice (e.g. award + grand prize) follows
  }

  function bind() {
    Object.keys(DIALOGS).forEach(function (t) {
      var d = document.getElementById(DIALOGS[t]);
      if (d) d.addEventListener("close", markSeen);
    });
    check();
  }

  // TEST ONLY — preview buttons on My pass ([data-test-popup="award|grand"]). They only open
  // the pop-up; nothing is stored or marked as seen. Remove before hosting.
  document.addEventListener("click", function (event) {
    var btn = event.target.closest && event.target.closest("[data-test-popup]");
    if (!btn) return;
    var dialog = document.getElementById(DIALOGS[btn.getAttribute("data-test-popup")]);
    if (!dialog || dialog.open) return;
    current = null; // closing a preview must not mark a real notice as seen
    var idEl = dialog.querySelector("[data-notice-guest]");
    if (idEl) idEl.textContent = session.guestId;
    dialog.showModal();
  });
  // /TEST ONLY

  // Live: a notice sent from another tab arrives here instantly
  window.addEventListener("storage", function (event) {
    if (event.key === KEY) check();
  });

  if (window.KUND_COMPONENTS_READY) bind();
  else document.addEventListener("components:ready", bind);
})();
