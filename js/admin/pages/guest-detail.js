/**
 * Guest detail — edit, reset password, attendance, family, deactivate, delete. Saved on the
 * server (People section): GET /api/guests/get and POST /api/guests/save, /password,
 * /attendance, /active, /delete.
 *
 *  - The figures show the event year staff are viewing (a past year is read-only).
 *  - Reset password: a temporary password shown once; the guest is signed out everywhere and
 *    must choose their own. Family members have no password (they sign in through the holder).
 *  - Attendance: years added by an administrator can be removed; a past year with a check-in
 *    can't; this year's check-in can be undone until results or an award are recorded.
 *  - Delete: only a guest with nothing recorded; otherwise the dialog lists what is recorded.
 */
(function () {
  "use strict";
  var K = window.KUND_KIT, API = window.KUND_API, DB = window.KUND_ACCESS;
  if (!K || !API) return;

  var id = K.normaliseGuestId(K.param("id"));
  var main = document.getElementById("main");
  var pendingYear = null;
  var SOURCE = { online: "Online registration", reception: "Registered at reception", admin: "Added by an administrator" };
  var state = null;                                       // the server's reply for this guest

  function notFound(message) {
    main.innerHTML = '<header class="page-header"><div class="page-header__text"><ol class="breadcrumb"><li><a href="guests.html">Guests</a></li></ol><h1>' +
      K.esc(message || "Guest not found") + "</h1><p>This guest may have been deleted.</p></div></header>";
  }
  function pastYear() {
    if (!state || !state.readOnly) return false;
    K.toast("You're viewing a past event. Its records can't be changed.");
    return true;
  }
  function failed(r) {
    K.toast(r.data.error.message, r.data.error.detail);
    if (r.status === 404) load();
  }

  function render() {
    var x = state.guest, rules = state.games;

    // Header
    document.title = "Guest " + x.id + " · Staff · KU National Day";
    main.querySelector(".breadcrumb li[aria-current]").textContent = x.id;
    main.querySelector(".page-header h1").textContent = x.name;
    main.querySelector(".page-header .code-tag").textContent = x.id;
    main.querySelector("[data-guest-badges]").innerHTML =
      (x.active ? '<span class="badge badge--ok">Active</span>' : '<span class="badge badge--danger">Inactive</span>') +
      '<span class="badge">' + K.esc(SOURCE[x.source] || "Online registration") + "</span>" +
      '<span class="badge">' + K.esc(K.category(x.category)) + "</span>" +
      (x.parent ? '<span class="badge badge--info"><span>Family member of</span> <span class="code-tag">' + K.esc(x.parent) + "</span></span>" : x.kids ? '<span class="badge badge--info">Account holder</span>' : "");
    main.querySelector("[data-open-itdesk]").href = K.staffUrl("it-desk.html", x.id);
    // Family members have no password of their own (they sign in through the account holder)
    var resetOpen = main.querySelector('[data-dialog-open="reset-dialog"]');
    if (resetOpen) resetOpen.hidden = !!x.parent;

    // Figures (the viewed event year)
    var stats = main.querySelectorAll(".stat-grid .stat__value");
    stats[0].textContent = x.played;
    stats[1].textContent = x.won;
    stats[2].textContent = K.winRate(x);
    var awardMeta = main.querySelector("[data-award-meta]");
    awardMeta.innerHTML = x.award ? "<span>Award collected</span> <span>" + K.esc(K.time(x.award.at)) + "</span>"
      : K.eligible(x, rules) ? "Qualifies — not collected yet" : x.played ? "Not enough wins yet" : "No results yet";
    stats[3].textContent = x.checkIn ? K.when(x.checkIn.at) : "Not yet";
    main.querySelector("[data-checkin-meta]").innerHTML = x.checkIn
      ? (x.checkIn.by ? "<span>by</span> <span>" + K.esc(x.checkIn.by) + "</span>" : "")
      : "Not checked in this year";

    // Edit form
    main.querySelector("#e-name").value = x.name;
    main.querySelector("#e-phone").value = x.phone || "";
    main.querySelector("#e-email").value = x.email || "";
    main.querySelector("#e-category").value = x.category;
    main.querySelector("#e-notes").value = x.notes || "";

    // Attendance and rank
    var years = state.years || [];
    var rank = K.rank(years.length, state.thresholds);
    main.querySelector("[data-rank]").innerHTML =
      '<span class="rank-emblem rank-emblem--sm' + (rank !== "silver" && rank !== "none" ? " rank-emblem--" + rank : rank === "none" ? " rank-emblem--none" : "") +
      '" aria-hidden="true"></span>' + K.RANK_LABEL[rank];
    main.querySelector("[data-years]").innerHTML = years.length ? years.map(function (y) {
      var how = y.checkIn ? "Check-in" : "Added by an administrator";
      var extra = (y.played ? ' · <span>Results</span> <span class="tabular">' + y.won + "/" + y.played + "</span>" : "") +
        (y.award ? " · <span>Award collected</span>" : "");
      return '<li class="list-row"><div class="list-row__main"><strong>' + y.year + "</strong><small><span>" + how + "</span>" + extra +
        "</small></div>" + (y.fixed ? "" : '<button class="btn btn--ghost btn--sm" type="button" data-remove-year="' + y.year + '">Remove</button>') + "</li>";
    }).join("") : '<li class="list-row"><div class="list-row__main"><small class="muted">No National Days attended yet.</small></div></li>';
    var yearInput = main.querySelector("#add-year");
    if (state.activeYear) yearInput.max = state.activeYear;

    // Awards & draws: wins so far against the wins needed (Event settings)
    var wins = '<span>Wins:</span> <span class="tabular">' + x.won + " / " + rules.wins + "</span>";
    var awardRow = x.award
      ? '<li class="list-row"><div class="list-row__main"><strong>Award</strong><small><span>Collected</span> <span>' + K.esc(K.when(x.award.at)) + "</span>" +
        (x.award.by ? " · <span>by</span> <span>" + K.esc(x.award.by) + "</span>" : "") + '</small></div><span class="badge badge--ok">Collected</span></li>'
      : K.eligible(x, rules)
        ? '<li class="list-row"><div class="list-row__main"><strong>Award</strong><small>' + wins + ' · <span>collect at the IT Desk</span></small></div><span class="badge badge--warn">To collect</span></li>'
        : '<li class="list-row"><div class="list-row__main"><strong>Award</strong><small>' + (x.played ? wins : "No results yet") + '</small></div><span class="badge">Not yet</span></li>';
    // Same rule as the draw page: checked in this year, not a family member, not drawn yet
    var poolNote = x.parent ? "Family members are not in the draw"
      : state.drawn ? "Already drawn this year"
      : !x.checkIn ? (x.active ? "Enters the draw once checked in this year" : "Not in the entry pool (inactive and not checked in)")
      : "In the entry pool";
    var inPool = poolNote === "In the entry pool";
    main.querySelector("[data-awards]").innerHTML = awardRow + '<li class="list-row"><div class="list-row__main"><strong>Grand prize draw</strong><small>' + poolNote +
      '</small></div><span class="badge ' + (inPool ? "badge--info" : "") + '">' + (inPool ? "Entered" : "Not entered") + "</span></li>";

    // Family
    main.querySelector("[data-family]").innerHTML = state.family.length ? state.family.map(function (f) {
      return '<li class="list-row"><span class="code-tag">' + K.esc(f.id) + '</span><div class="list-row__main"><strong>' + K.esc(f.name) + "</strong><small>" +
        (f.role === "holder" ? "Account holder" : "Family member") + '</small></div><a class="btn btn--ghost btn--sm" href="' + K.staffUrl("guest-detail.html", f.id) + '">Open</a></li>';
    }).join("") : '<li class="list-row"><div class="list-row__main"><small class="muted">No family members on this account.</small></div></li>';

    // Account status and delete (only a guest with nothing recorded)
    main.querySelector("[data-toggle-active]").textContent = x.active ? "Deactivate" : "Reactivate";
    document.querySelector("#delete-title").innerHTML = "<span>Delete this guest?</span> " + K.esc(x.name) + ' <span class="code-tag">' + K.esc(x.id) + "</span>";
    showLinks(state.links || []);
  }
  function showLinks(links) {
    document.querySelector("[data-delete-ok]").hidden = links.length > 0;
    document.querySelector("[data-delete-blocked]").hidden = !links.length;
    document.querySelector("[data-delete]").hidden = links.length > 0;
    document.querySelector("[data-delete-reasons]").innerHTML = links.map(function (l) { return "<li>" + K.esc(l) + "</li>"; }).join("");
  }

  function load() {
    if (!id) { notFound(); return Promise.resolve(); }
    return API.get("guests/get", { id: id, year: DB && DB.YEAR }).then(function (r) {
      if (!r.ok) { notFound(r.status === 404 ? "Guest not found" : r.data.error.message); state = null; return; }
      state = r.data;
      render();
    });
  }

  // Save details
  var editForm = main.querySelector("[data-edit-form]");
  editForm.addEventListener("submit", function (event) {
    event.preventDefault();
    if (!editForm.reportValidity() || !state || pastYear()) return;
    var btn = editForm.querySelector('[type="submit"]');
    if (btn) btn.disabled = true;
    API.post("guests/save", {
      id: state.guest.id,
      name: editForm.querySelector("#e-name").value.trim(), phone: editForm.querySelector("#e-phone").value.trim(),
      email: editForm.querySelector("#e-email").value.trim(), category: editForm.querySelector("#e-category").value,
      notes: editForm.querySelector("#e-notes").value.trim()
    }).then(function (r) {
      if (btn) btn.disabled = false;
      if (!r.ok) { failed(r); return; }
      load().then(function () { K.toast("Guest details saved."); });
    });
  });

  // Reset password → new temporary password shown once (only its hash is kept on the server)
  var resetBtn = document.querySelector("[data-reset]");
  resetBtn.addEventListener("click", function () {
    if (!state || pastYear()) return;
    resetBtn.disabled = true;
    API.post("guests/password", { id: state.guest.id }).then(function (r) {
      resetBtn.disabled = false;
      if (!r.ok) { K.close("reset-dialog"); failed(r); return; }
      var d = document.getElementById("reset-dialog");
      d.querySelector("[data-reset-ask]").hidden = true;
      d.querySelector("[data-reset-done]").hidden = false;
      d.querySelector("[data-reset-pass]").textContent = r.data.password;
    });
  });
  document.getElementById("reset-dialog").addEventListener("close", function () {
    this.querySelector("[data-reset-ask]").hidden = false;
    this.querySelector("[data-reset-done]").hidden = true;
    this.querySelector("[data-reset-pass]").textContent = "";
  });

  // Attendance: remove a year (with confirmation) or add one
  function attendance(year, action) {
    return API.post("guests/attendance", { id: state.guest.id, year: year, action: action });
  }
  main.addEventListener("click", function (event) {
    var btn = event.target.closest("[data-remove-year]");
    if (!btn) return;
    pendingYear = parseInt(btn.getAttribute("data-remove-year"), 10);
    K.open("remove-year-dialog");
  });
  var removeBtn = document.querySelector("[data-remove-year-confirm]");
  removeBtn.addEventListener("click", function () {
    if (!state || pendingYear == null) return;
    if (pastYear()) { K.close("remove-year-dialog"); return; }
    var year = pendingYear;
    removeBtn.disabled = true;
    attendance(year, "remove").then(function (r) {
      removeBtn.disabled = false;
      K.close("remove-year-dialog");
      if (!r.ok) { failed(r); load(); return; }
      load().then(function () { K.toast("Attendance year removed:", year); });
    });
  });
  var yearForm = main.querySelector("[data-year-form]");
  yearForm.addEventListener("submit", function (event) {
    event.preventDefault();
    if (!yearForm.reportValidity() || !state || pastYear()) return;
    var year = parseInt(yearForm.querySelector("#add-year").value, 10);
    var btn = yearForm.querySelector('[type="submit"]') || yearForm.querySelector("button");
    if (btn) btn.disabled = true;
    attendance(year, "add").then(function (r) {
      if (btn) btn.disabled = false;
      if (!r.ok) {
        if (r.data.error.code === "exists") { K.toast("This year is already recorded:", year); return; }
        failed(r); return;
      }
      load().then(function () { K.toast("Attendance year added:", year); });
    });
  });

  // Deactivate / reactivate
  var toggleBtn = main.querySelector("[data-toggle-active]");
  toggleBtn.addEventListener("click", function () {
    if (!state || pastYear()) return;
    var turnOn = !state.guest.active;
    toggleBtn.disabled = true;
    API.post("guests/active", { id: state.guest.id, active: turnOn }).then(function (r) {
      toggleBtn.disabled = false;
      if (!r.ok) { failed(r); return; }
      load().then(function () { K.toast(turnOn ? "Guest reactivated." : "Guest deactivated."); });
    });
  });

  // Delete: only a guest with nothing recorded (the server checks again)
  var deleteBtn = document.querySelector("[data-delete]");
  deleteBtn.addEventListener("click", function () {
    if (!state || pastYear()) return;
    deleteBtn.disabled = true;
    API.post("guests/delete", { id: state.guest.id }).then(function (r) {
      deleteBtn.disabled = false;
      if (!r.ok) {
        if (r.data.error.code === "has_records") { showLinks(r.data.error.links && r.data.error.links.length ? r.data.error.links : ["Other records"]); }
        else K.close("delete-dialog");
        K.toast(r.data.error.message);
        return;
      }
      K.close("delete-dialog");
      window.location.href = "guests.html";
    });
  });

  load();
})();
