/**
 * notices.js — congratulations pop-ups for guests (award and grand prize).
 *
 * Staff side (IT Desk, grand prize draw) sends a notice to a Guest ID:
 *   KUND_NOTICES.send({ to: "G-1042", type: "award" })   — results reach 75% or more
 *   KUND_NOTICES.send({ to: "G-1063", type: "grand" })   — selected in the grand prize draw
 *   KUND_NOTICES.withdraw("G-1063", "grand")             — draw cancelled before the guest saw it
 *
 * Guest side: on every guest page (and shared pages while signed in) the pop-up opens for
 * the signed-in guest's unseen notices — #award-dialog and #grand-dialog have separate designs — — on load and live,
 * the moment a notice arrives. "Awesome!" marks it as seen.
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

  var api = {
    /** One notice per guest and type: sending again does nothing. */
    send: function (notice) {
      if (!notice || !notice.to || !DIALOGS[notice.type]) return false;
      var list = load();
      var exists = list.some(function (n) { return n.to === notice.to && n.type === notice.type; });
      if (exists) return false;
      list.push({ to: notice.to, type: notice.type, at: new Date().toISOString(), seen: false });
      save(list);
      return true;
    },
    /** Remove a notice the guest has not opened yet (e.g. a cancelled draw). */
    withdraw: function (to, type) {
      save(load().filter(function (n) { return !(n.to === to && n.type === type && !n.seen); }));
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
      if (n.to === current.to && n.type === current.type) n.seen = true;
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
