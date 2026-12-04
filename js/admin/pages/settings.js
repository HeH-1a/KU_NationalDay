/** Event settings — event years (add, activate, view records), event details; reset the phase 1 test data (phase 1: test database). */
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
    var g = DB.gameRules(DB.ACTIVE_YEAR);
    form.querySelector("#set-max-games").value = g.max;
    form.querySelector("#set-wins").value = g.wins;
  }

  // New game limits: send or withdraw award pop-ups for every guest of the active year, by the
  // same rule as the IT Desk (a pop-up the guest has already opened is never taken back).
  // Returns how many guests' pop-ups changed.
  function syncAwardNotices() {
    var N = window.KUND_NOTICES;
    if (!N) return 0;
    var key = function () { return JSON.stringify(N.list()); };
    var changed = 0;
    DB.all("guests").forEach(function (x) {
      var before = key();
      if (K.eligible(x)) N.send({ to: x.id, type: "award" });
      else N.withdraw(x.id, "award");
      if (key() !== before) changed++;
    });
    return changed;
  }

  form.addEventListener("submit", function (event) {
    event.preventDefault();
    if (!form.reportValidity()) return;
    var v = {};
    Object.keys(FIELDS).forEach(function (k) { v[k] = form.querySelector(FIELDS[k]).value.trim(); });
    var bad = v.domains.split(",").map(function (d) { return d.trim(); }).filter(function (d) { return d && !/^[a-z0-9-]+(\.[a-z0-9-]+)+$/i.test(d); });
    if (!v.name || !v.date) { K.toast("The event name and date are required."); return; }
    if (bad.length) { K.toast("Check the email domains:", bad.join(", ")); return; }
    // Game limits (active year): saved first, so a wrong number saves nothing
    var g = DB.gameRules(DB.ACTIVE_YEAR);
    var maxGames = form.querySelector("#set-max-games").value, wins = form.querySelector("#set-wins").value;
    var popups = null;
    if (String(g.max) !== maxGames || String(g.wins) !== wins) {
      var res = DB.setGameRules(maxGames, wins);
      if (!res.ok) { K.toast(res.error); return; }
      popups = syncAwardNotices();
    }
    DB.setSetting("event", v);
    DB.log("settings.updated", "", v.name + " · " + v.date);
    K.toast("Settings saved.");
    if (popups) K.toast("Award pop-ups updated for the new limits. Guests affected:", popups);
  });

  // ----- Event years -----
  var me = window.KUND_STAFF && window.KUND_STAFF.current;
  var admin = !me || me.role === "admin";
  var yearsList = document.querySelector("[data-years-list]");
  var addForm = document.querySelector("[data-add-year]");
  var activateDialog = document.getElementById("activate-dialog");
  var pendingYear = null;

  function renderYears() {
    var viewing = DB.YEAR;
    yearsList.innerHTML = DB.events().map(function (e) {
      var s = DB.yearSummary(e.year), isActive = e.status === "active";
      var counts = [["Registrations", s.registrations], ["Check-ins", s.checkIns], ["Game results", s.results], ["Awards", s.awards],
        ["Draws", s.draws], ["Winners", s.winners], ["Guest photos", s.photos]].map(function (c) {
        return "<span>" + c[0] + ' <strong class="tabular">' + c[1] + "</strong></span>";
      }).join("");
      var actions = '<button class="btn btn--ghost btn--sm" type="button" data-view-year="' + e.year + '">' +
        (e.year === viewing && !isActive ? "Viewing" : "View records") + "</button>" +
        (!isActive && admin ? '<button class="btn btn--outline btn--sm" type="button" data-activate-year="' + e.year + '">Activate</button>' : "");
      return '<li class="list-row"><strong class="code-tag" style="font-size:1rem">' + e.year + '</strong><div class="list-row__main"><span>' +
        (isActive ? '<span class="badge badge--ok">Active</span>' : '<span class="badge">Inactive</span>') +
        '</span><small class="meta">' + counts + '</small></div><div class="cluster" style="gap:var(--s-2)">' + actions + "</div></li>";
    }).join("") || '<li class="list-row"><div class="list-row__main"><small class="muted">No event years yet.</small></div></li>';
    addForm.hidden = !admin;
    document.querySelector("[data-years-admin-note]").hidden = admin;
  }

  addForm.addEventListener("submit", function (event) {
    event.preventDefault();
    var input = addForm.querySelector("#new-year");
    var text = input.value.trim();
    var year = /^\d{4}$/.test(text) ? parseInt(text, 10) : NaN;
    var result = DB.addYear(year);
    if (!result.ok) { K.toast(result.error); input.focus(); return; }
    input.value = "";
    renderYears();
    K.toast("Event year added. It stays inactive until you activate it.");
  });

  yearsList.addEventListener("click", function (event) {
    var view = event.target.closest("[data-view-year]");
    if (view) {
      DB.setViewYear(parseInt(view.getAttribute("data-view-year"), 10));
      window.location.href = "dashboard.html";
      return;
    }
    var act = event.target.closest("[data-activate-year]");
    if (!act || !admin) return;
    pendingYear = parseInt(act.getAttribute("data-activate-year"), 10);
    activateDialog.querySelector("[data-activate-from]").textContent = DB.ACTIVE_YEAR;
    activateDialog.querySelector("[data-activate-to]").textContent = pendingYear;
    // Items of the current active year still waiting for a decision
    function waiting(t) { return DB.allYears(t).filter(function (r) { return r.year === DB.ACTIVE_YEAR && r.status === "pending"; }).length; }
    var regs = waiting("registrations");
    activateDialog.querySelector("[data-activate-pending]").hidden = !regs;
    activateDialog.querySelector("[data-pending-regs]").textContent = regs;
    K.open("activate-dialog");
  });

  activateDialog.querySelector("[data-activate-confirm]").addEventListener("click", function () {
    if (pendingYear == null) return;
    var result = DB.activateYear(pendingYear);
    K.close("activate-dialog");
    if (!result.ok) { K.toast(result.error); renderYears(); return; }
    K.toast("The active event year has been changed. The previous year's records are kept.");
    pendingYear = null;
    // Reload so every part of the page (and the menu badges) shows the new active year
    setTimeout(function () { window.location.reload(); }, 1200);
  });
  activateDialog.addEventListener("close", function () { pendingYear = null; });

  // Reset all test data back to the sample data
  document.querySelector("[data-reset-confirm]").addEventListener("click", function () {
    DB.reset();
    ["kund-notices", "kund-draw", "kund-draw-decisions"].forEach(function (k) { try { window.localStorage.removeItem(k); } catch (e) { /* ignore */ } });
    K.close("reset-dialog");
    fill();
    renderYears();
    K.toast("Test data reset to the sample data.");
  });

  fill();
  renderYears();
})();
