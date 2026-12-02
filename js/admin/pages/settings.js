/** Event settings — save event details; reset the phase 1 test data (phase 1: test database). */
(function () {
  "use strict";
  var DB = window.KUND_DB, K = window.KUND_KIT;
  if (!DB || !K) return;

  var form = document.querySelector("[data-settings]");
  var FIELDS = { name: "#set-name", date: "#set-date", venue: "#set-venue", email: "#set-email", phone: "#set-phone", domains: "#set-domains" };
  var DEFAULTS = { name: "Bahrain National Day 2026", date: "2026-12-16", venue: "Kingdom University campus", email: "nationalday@ku.edu.bh", phone: "+973 1700 0000", domains: "ku.edu.bh" };

  function fill() {
    var s = DB.setting("event", DEFAULTS);
    Object.keys(FIELDS).forEach(function (k) { form.querySelector(FIELDS[k]).value = s[k] || ""; });
  }

  form.addEventListener("submit", function (event) {
    event.preventDefault();
    if (!form.reportValidity()) return;
    var v = {};
    Object.keys(FIELDS).forEach(function (k) { v[k] = form.querySelector(FIELDS[k]).value.trim(); });
    var bad = v.domains.split(",").map(function (d) { return d.trim(); }).filter(function (d) { return d && !/^[a-z0-9-]+(\.[a-z0-9-]+)+$/i.test(d); });
    if (!v.name || !v.date) { K.toast("The event name and date are required."); return; }
    if (bad.length) { K.toast("Check the email domains: " + bad.join(", ")); return; }
    DB.setSetting("event", v);
    DB.log("settings.updated", "", v.name + " · " + v.date);
    K.toast("Settings saved.");
  });

  // Reset all test data back to the sample data
  document.querySelector("[data-reset-confirm]").addEventListener("click", function () {
    DB.reset();
    ["kund-notices", "kund-draw", "kund-draw-decisions"].forEach(function (k) { try { window.localStorage.removeItem(k); } catch (e) { /* ignore */ } });
    K.close("reset-dialog");
    fill();
    K.toast("Test data reset to the sample data.");
  });

  fill();
})();
