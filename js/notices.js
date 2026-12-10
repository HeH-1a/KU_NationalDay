/**
 * notices.js — congratulations pop-ups for guests (award and grand prize), from the server.
 *
 * The server creates the messages: confirming a grand prize draw creates the winner's "grand"
 * message (POST /api/draws/decide). Award messages come with the IT Desk results (switched off
 * for now). KUND_NOTICES.send / withdraw are kept for the staff pages that call them, and do
 * nothing: the server already did it.
 *
 * Guest side: on every guest page (and shared pages while signed in) the pop-up opens for the
 * signed-in guest's unseen messages (GET /api/notices/list) — their own grand prize first, then
 * their own award, then their family members' awards (family members can't sign in) — on load
 * and every 30 seconds while the page is open. "Awesome!" (closing the pop-up) marks it as seen
 * (POST /api/notices/seen) so it is never shown again. #award-dialog and #grand-dialog have
 * separate designs (components/winner-celebration.html).
 */
(function () {
  "use strict";
  var DIALOGS = { award: "award-dialog", grand: "grand-dialog" };

  window.KUND_NOTICES = {
    send: function () { return false; },
    withdraw: function () {},
    list: function () { return []; }
  };

  var API = window.KUND_API;
  var session = window.KUND_SESSION;
  if (!API || !session || !session.signedIn || !session.guestId) return;

  var current = null;   // the message on screen
  var queue = [];

  // The award pop-up for the guest themself, or for one of their family members
  function setAwardFor(dialog, n) {
    dialog.querySelectorAll("[data-award-own]").forEach(function (el) { el.hidden = !n.own; });
    dialog.querySelectorAll("[data-award-family]").forEach(function (el) { el.hidden = n.own; });
    var name = dialog.querySelector("[data-award-family-name]"), id = dialog.querySelector("[data-award-family-id]");
    if (name) name.textContent = n.own ? "" : n.name;
    if (id) id.textContent = n.own ? "" : n.guest;
  }

  function anyOpen() {
    return Object.keys(DIALOGS).some(function (t) { var d = document.getElementById(DIALOGS[t]); return d && d.open; });
  }
  function showNext() {
    if (current || anyOpen()) return;
    var next = queue.shift();
    if (!next) return;
    var dialog = document.getElementById(DIALOGS[next.type]);
    if (!dialog) return;
    if (next.type === "award") setAwardFor(dialog, next);
    var idEl = dialog.querySelector("[data-notice-guest]");
    if (idEl) idEl.textContent = next.guest;
    current = next;
    dialog.showModal();
  }
  function check() {
    if (current || anyOpen()) return;
    API.get("notices/list").then(function (r) {
      if (!r.ok) return;
      queue = r.data.notices || [];
      showNext();
    });
  }
  function markSeen() {
    if (!current) return;
    var seen = current;
    current = null;
    API.post("notices/seen", { id: seen.id }).then(function () {
      setTimeout(showNext, 300);           // another unseen message (e.g. award + grand prize) follows
    });
  }
  function bind() {
    Object.keys(DIALOGS).forEach(function (t) {
      var d = document.getElementById(DIALOGS[t]);
      if (d) d.addEventListener("close", markSeen);
    });
    check();
    window.setInterval(check, 30000);
  }

  if (window.KUND_COMPONENTS_READY) bind();
  else document.addEventListener("components:ready", bind);
})();
