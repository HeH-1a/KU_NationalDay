/**
 * Event settings — event years (add, activate, view records), event details and the active
 * year's game limits. Saved on the server (GET /api/settings/get, POST /api/settings/save,
 * POST /api/years/add, POST /api/years/activate; administrators only). The server checks every
 * value and activates a year in one transaction (always exactly one active year).
 *
 * Temporary bridge (until Stage 4): after a save, the same values are copied into the browser
 * stand-in (DB.mirrorServer) for the pages not connected to the server yet, and award pop-ups
 * there follow new game limits.
 */
(function () {
  "use strict";
  var DB = window.KUND_DB, K = window.KUND_KIT, API = window.KUND_API;
  if (!DB || !K || !API) return;

  var form = document.querySelector("[data-settings]");
  var FIELDS = { name: "#set-name", date: "#set-date", venue: "#set-venue", email: "#set-email", phone: "#set-phone", domains: "#set-domains" };
  var yearsList = document.querySelector("[data-years-list]");
  var addForm = document.querySelector("[data-add-year]");
  var activateDialog = document.getElementById("activate-dialog");
  var years = [], pendingYear = null;

  function activeYear() { var a = years.filter(function (y) { return y.active; })[0]; return a ? a.year : null; }
  function busy(el, on) { var b = el.querySelector('[type="submit"]'); if (b) b.disabled = on; }

  function fill(event) {
    Object.keys(FIELDS).forEach(function (k) { form.querySelector(FIELDS[k]).value = event[k] || ""; });
    var a = years.filter(function (y) { return y.active; })[0];
    form.querySelector("#set-max-games").value = a ? a.games.max : "";
    form.querySelector("#set-wins").value = a ? a.games.wins : "";
  }

  // New game limits: send or withdraw award pop-ups in the browser stand-in for every guest of
  // the active year, by the same rule as the IT Desk (until Stage 3c moves pop-ups to the server)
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
    var body = {};
    Object.keys(FIELDS).forEach(function (k) { body[k] = form.querySelector(FIELDS[k]).value.trim(); });
    body.maxGames = form.querySelector("#set-max-games").value;
    body.wins = form.querySelector("#set-wins").value;
    busy(form, true);
    API.post("settings/save", body).then(function (r) {
      busy(form, false);
      if (!r.ok) { K.toast(r.data.error.message, r.data.error.values || null); return; }
      var a = activeYear();
      years.forEach(function (y) { if (y.active) y.games = r.data.games; });
      DB.mirrorServer({ years: a ? [{ year: a, active: true, games: r.data.games }] : [], event: r.data.event });
      K.toast("Settings saved.");
      if (r.data.gamesChanged) {
        var popups = syncAwardNotices();
        if (popups) K.toast("Award pop-ups updated for the new limits. Guests affected:", popups);
      }
    });
  });

  // ----- Event years -----
  function renderYears() {
    var viewing = DB.YEAR;
    yearsList.innerHTML = years.map(function (e) {
      var s = e.summary;
      var counts = [["Registrations", s.registrations], ["Check-ins", s.checkIns], ["Game results", s.results], ["Awards", s.awards],
        ["Draws", s.draws], ["Winners", s.winners], ["Guest photos", s.photos]].map(function (c) {
        return "<span>" + c[0] + ' <strong class="tabular">' + c[1] + "</strong></span>";
      }).join("");
      var actions = '<button class="btn btn--ghost btn--sm" type="button" data-view-year="' + e.year + '">' +
        (e.year === viewing && !e.active ? "Viewing" : "View records") + "</button>" +
        (!e.active ? '<button class="btn btn--outline btn--sm" type="button" data-activate-year="' + e.year + '">Activate</button>' : "");
      return '<li class="list-row"><strong class="code-tag" style="font-size:1rem">' + e.year + '</strong><div class="list-row__main"><span>' +
        (e.active ? '<span class="badge badge--ok">Active</span>' : '<span class="badge">Inactive</span>') +
        '</span><small class="meta">' + counts + '</small></div><div class="cluster" style="gap:var(--s-2)">' + actions + "</div></li>";
    }).join("") || '<li class="list-row"><div class="list-row__main"><small class="muted">No event years yet.</small></div></li>';
    addForm.hidden = false;
    document.querySelector("[data-years-admin-note]").hidden = true;
  }

  function setYears(list) {
    years = list;
    DB.mirrorServer({ years: years });
    renderYears();
  }

  addForm.addEventListener("submit", function (event) {
    event.preventDefault();
    var input = addForm.querySelector("#new-year");
    var text = input.value.trim();
    if (!/^\d{4}$/.test(text)) { K.toast("Enter a year between 2000 and 2100."); input.focus(); return; }
    busy(addForm, true);
    API.post("years/add", { year: parseInt(text, 10) }).then(function (r) {
      busy(addForm, false);
      if (!r.ok) { K.toast(r.data.error.message); input.focus(); return; }
      input.value = "";
      setYears(r.data.years);
      K.toast("Event year added. It stays inactive until you activate it.");
    });
  });

  yearsList.addEventListener("click", function (event) {
    var view = event.target.closest("[data-view-year]");
    if (view) {
      DB.setViewYear(parseInt(view.getAttribute("data-view-year"), 10));
      window.location.href = "dashboard.html";
      return;
    }
    var act = event.target.closest("[data-activate-year]");
    if (!act) return;
    pendingYear = parseInt(act.getAttribute("data-activate-year"), 10);
    var current = years.filter(function (y) { return y.active; })[0];
    activateDialog.querySelector("[data-activate-from]").textContent = current ? current.year : "—";
    activateDialog.querySelector("[data-activate-to]").textContent = pendingYear;
    // Registrations of the current active year still waiting for a decision
    var regs = current ? current.summary.pending : 0;
    activateDialog.querySelector("[data-activate-pending]").hidden = !regs;
    activateDialog.querySelector("[data-pending-regs]").textContent = regs;
    K.open("activate-dialog");
  });

  activateDialog.querySelector("[data-activate-confirm]").addEventListener("click", function () {
    if (pendingYear == null) return;
    var year = pendingYear;
    K.close("activate-dialog");
    API.post("years/activate", { year: year }).then(function (r) {
      if (!r.ok) { K.toast(r.data.error.message); return; }
      DB.setViewYear(null);
      setYears(r.data.years);
      K.toast("The active event year has been changed. The previous year's records are kept.");
      // Reload so every part of the page (and the menu badges) shows the new active year
      setTimeout(function () { window.location.reload(); }, 1200);
    });
  });
  activateDialog.addEventListener("close", function () { pendingYear = null; });

  yearsList.innerHTML = '<li class="list-row"><div class="list-row__main"><small class="muted">Loading…</small></div></li>';
  API.get("settings/get").then(function (r) {
    if (!r.ok) { K.toast(r.data.error.message); return; }
    setYears(r.data.years);
    fill(r.data.event);
    DB.mirrorServer({ event: r.data.event });
  });
})();
