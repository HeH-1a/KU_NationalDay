/** Guest detail — edit, reset password, attendance, family, deactivate, delete (phase 1: test database). */
(function () {
  "use strict";
  var DB = window.KUND_DB, K = window.KUND_KIT;
  if (!DB || !K) return;

  var id = K.param("id") || "G-1042";
  var main = document.getElementById("main");
  var pendingYear = null;
  var SOURCE = { online: "Online registration", reception: "Registered at reception", admin: "Added by an administrator" };

  function guest() { return DB.get("guests", id); }

  function render() {
    var x = guest();
    if (!x) {
      main.innerHTML = '<header class="page-header"><div class="page-header__text"><ol class="breadcrumb"><li><a href="guests.html">Guests</a></li></ol><h1>Guest not found</h1><p>This guest may have been deleted.</p></div></header>';
      return;
    }
    var all = DB.all("guests");
    var kids = all.filter(function (c) { return c.parent === x.id; });

    // Header
    document.title = "Guest " + x.id + " · Staff · KU National Day";
    main.querySelector(".breadcrumb li[aria-current]").textContent = x.id;
    main.querySelector(".page-header h1").textContent = x.name;
    main.querySelector(".page-header .code-tag").textContent = x.id;
    main.querySelector("[data-guest-badges]").innerHTML =
      (x.active ? '<span class="badge badge--ok">Active</span>' : '<span class="badge badge--danger">Inactive</span>') +
      '<span class="badge">' + K.esc(SOURCE[x.source] || "Online registration") + "</span>" +
      '<span class="badge">' + K.esc(K.category(x.category)) + "</span>" +
      (x.parent ? '<span class="badge badge--info"><span>Family member of</span> <span class="code-tag">' + x.parent + "</span></span>" : kids.length ? '<span class="badge badge--info">Account holder</span>' : "");
    main.querySelector("[data-open-itdesk]").href = K.staffUrl("it-desk.html", x.id);

    // Figures
    var stats = main.querySelectorAll(".stat-grid .stat__value");
    stats[0].textContent = x.played;
    stats[1].textContent = x.won;
    stats[2].textContent = K.winRate(x);
    var awardMeta = main.querySelector("[data-award-meta]");
    awardMeta.innerHTML = x.award ? "<span>Award collected</span> <span>" + K.esc(K.time(x.award.at)) + "</span>"
      : K.eligible(x) ? "Qualifies — not collected yet" : x.played ? "Not enough wins yet" : "No results yet";
    stats[3].textContent = x.checkIn ? K.when(x.checkIn.at) : "Not yet";
    main.querySelector("[data-checkin-meta]").innerHTML = x.checkIn ? "<span>by</span> <span>" + K.esc(x.checkIn.by) + "</span>" : "Not checked in this year";

    // Edit form
    main.querySelector("#e-name").value = x.name;
    main.querySelector("#e-phone").value = x.phone || "";
    main.querySelector("#e-email").value = x.email || "";
    main.querySelector("#e-category").value = x.category;
    main.querySelector("#e-notes").value = x.notes || "";

    // Attendance and rank
    var years = (x.attendance || []).slice().sort().reverse();
    var rank = K.rank(years.length, DB.thresholds());
    main.querySelector("[data-rank]").innerHTML =
      '<span class="rank-emblem rank-emblem--sm' + (rank !== "silver" && rank !== "none" ? " rank-emblem--" + rank : rank === "none" ? " rank-emblem--none" : "") +
      '" aria-hidden="true"></span>' + K.RANK_LABEL[rank];
    var byYear = {};                                       // this guest's own record in each event year
    DB.participation(x.id).forEach(function (p) { byYear[p.year] = p; });
    main.querySelector("[data-years]").innerHTML = years.length ? years.map(function (y) {
      var p = byYear[y] || {};
      var how = p.checkIn ? "Check-in" : "Added by an administrator";
      // A past year with a check-in record can't be removed (this year's check-in can be undone)
      var fixed = !!p.checkIn && y !== DB.ACTIVE_YEAR;
      var extra = (p.played ? ' · <span>Results</span> <span class="tabular">' + p.won + "/" + p.played + "</span>" : "") +
        (p.award ? " · <span>Award collected</span>" : "");
      return '<li class="list-row"><div class="list-row__main"><strong>' + y + "</strong><small><span>" + how + "</span>" + extra +
        "</small></div>" + (fixed ? "" : '<button class="btn btn--ghost btn--sm" type="button" data-remove-year="' + y + '">Remove</button>') + "</li>";
    }).join("") : '<li class="list-row"><div class="list-row__main"><small class="muted">No National Days attended yet.</small></div></li>';

    // Awards & draws: wins so far against the wins needed (Event settings)
    var wins = '<span>Wins:</span> <span class="tabular">' + x.won + " / " + K.gameRules().wins + "</span>";
    var awardRow = x.award
      ? '<li class="list-row"><div class="list-row__main"><strong>Award</strong><small><span>Collected</span> <span>' + K.esc(K.when(x.award.at)) + "</span> · <span>by</span> <span>" + K.esc(x.award.by) + '</span></small></div><span class="badge badge--ok">Collected</span></li>'
      : K.eligible(x)
        ? '<li class="list-row"><div class="list-row__main"><strong>Award</strong><small>' + wins + ' · <span>collect at the IT Desk</span></small></div><span class="badge badge--warn">To collect</span></li>'
        : '<li class="list-row"><div class="list-row__main"><strong>Award</strong><small>' + (x.played ? wins : "No results yet") + '</small></div><span class="badge">Not yet</span></li>';
    // Same rule as the draw page (js/pages/draw-records.js)
    var drawn = DB.all("draws").some(function (d) { return d.guest === x.id; });
    var poolNote = x.parent ? "Family members are not in the draw"
      : drawn ? "Already drawn this year"
      : !x.checkIn ? (x.active ? "Enters the draw once checked in this year" : "Not in the entry pool (inactive and not checked in)")
      : "In the entry pool";
    var inPool = poolNote === "In the entry pool";
    var drawRow = '<li class="list-row"><div class="list-row__main"><strong>Grand prize draw</strong><small>' + poolNote +
      '</small></div><span class="badge ' + (inPool ? "badge--info" : "") + '">' + (inPool ? "Entered" : "Not entered") + "</span></li>";
    main.querySelector("[data-awards]").innerHTML = awardRow + drawRow;

    // Family
    var family = [];
    if (x.parent) {
      var p = all.filter(function (c) { return c.id === x.parent; })[0];
      if (p) family.push({ g: p, role: "Account holder" });
    }
    kids.forEach(function (c) { family.push({ g: c, role: "Family member" }); });
    main.querySelector("[data-family]").innerHTML = family.length ? family.map(function (f) {
      return '<li class="list-row"><span class="code-tag">' + f.g.id + '</span><div class="list-row__main"><strong>' + K.esc(f.g.name) + "</strong><small>" + f.role +
        '</small></div><a class="btn btn--ghost btn--sm" href="' + K.staffUrl("guest-detail.html", f.g.id) + '">Open</a></li>';
    }).join("") : '<li class="list-row"><div class="list-row__main"><small class="muted">No family members on this account.</small></div></li>';

    // Account status
    main.querySelector("[data-toggle-active]").textContent = x.active ? "Deactivate" : "Reactivate";
    document.querySelector("#delete-title").innerHTML = "<span>Delete this guest?</span> " + K.esc(x.name) + ' <span class="code-tag">' + x.id + "</span>";
    // Only a guest with nothing recorded can be deleted; the dialog says what is recorded
    var links = DB.guestLinks(x.id);
    document.querySelector("[data-delete-ok]").hidden = links.length > 0;
    document.querySelector("[data-delete-blocked]").hidden = !links.length;
    document.querySelector("[data-delete]").hidden = links.length > 0;
    document.querySelector("[data-delete-reasons]").innerHTML = links.map(function (l) { return "<li>" + K.esc(l) + "</li>"; }).join("");
  }

  // Save details
  var editForm = main.querySelector("[data-edit-form]");
  editForm.addEventListener("submit", function (event) {
    event.preventDefault();
    if (!editForm.reportValidity()) return;
    DB.update("guests", id, {
      name: editForm.querySelector("#e-name").value.trim(), phone: editForm.querySelector("#e-phone").value.trim(),
      email: editForm.querySelector("#e-email").value.trim(), category: editForm.querySelector("#e-category").value,
      notes: editForm.querySelector("#e-notes").value.trim()
    });
    DB.log("guest.updated", id, "Details changed");
    render();
    K.toast("Guest details saved.");
  });

  // Reset password → new temporary password shown once (same as the Reception desk reset).
  // Only its hash is saved; the guest is signed out and must change it after signing in.
  // Phase 2: password_hash() on the server.
  var resetBtn = document.querySelector("[data-reset]");
  resetBtn.addEventListener("click", function () {
    var me = window.KUND_STAFF && window.KUND_STAFF.current;
    if (me && me.role !== "admin") return;                  // administrators only
    var x = guest();
    if (!x) return;
    var pass = K.tempPassword();
    resetBtn.disabled = true;
    K.hashPassword(pass).then(function (hash) {
      DB.update("guests", x.id, { passwordHash: hash, mustChangePassword: true }, true);
      DB.log("guest.password_reset", x.id, "Temporary password issued");
      // Signed out on all devices: in phase 1 that is this browser's guest session
      try {
        if (window.localStorage.getItem("kund-guest-id") === x.id) {
          window.localStorage.removeItem("kund-guest");
          window.localStorage.removeItem("kund-guest-id");
        }
      } catch (e) { /* ignore */ }
      var d = document.getElementById("reset-dialog");
      d.querySelector("[data-reset-ask]").hidden = true;
      d.querySelector("[data-reset-done]").hidden = false;
      d.querySelector("[data-reset-pass]").textContent = pass;
    }, function () {
      K.toast("The password couldn't be reset. Try again.");
    }).then(function () { resetBtn.disabled = false; });
  });
  document.getElementById("reset-dialog").addEventListener("close", function () {
    this.querySelector("[data-reset-ask]").hidden = false;
    this.querySelector("[data-reset-done]").hidden = true;
    this.querySelector("[data-reset-pass]").textContent = "";
  });

  // Attendance: remove a year (with confirmation) or add one
  main.addEventListener("click", function (event) {
    var btn = event.target.closest("[data-remove-year]");
    if (!btn) return;
    pendingYear = parseInt(btn.getAttribute("data-remove-year"), 10);
    K.open("remove-year-dialog");
  });
  document.querySelector("[data-remove-year-confirm]").addEventListener("click", function () {
    var x = guest();
    if (!x || pendingYear == null) return;
    var rec = DB.participation(id).filter(function (p) { return p.year === pendingYear; })[0];
    if (rec && rec.checkIn && pendingYear !== DB.ACTIVE_YEAR) { K.close("remove-year-dialog"); K.toast("A year with a check-in record can't be removed."); return; }
    var changes = { attendance: (x.attendance || []).filter(function (y) { return y !== pendingYear; }) };
    if (pendingYear === DB.YEAR) changes.checkIn = null;
    DB.update("guests", id, changes);
    DB.log("attendance.removed", id, "Year " + pendingYear);
    K.close("remove-year-dialog");
    render();
    K.toast("Attendance year removed:", pendingYear);
  });
  var yearForm = main.querySelector("[data-year-form]");
  yearForm.addEventListener("submit", function (event) {
    event.preventDefault();
    if (!yearForm.reportValidity()) return;
    var year = parseInt(yearForm.querySelector("#add-year").value, 10), x = guest();
    if ((x.attendance || []).indexOf(year) !== -1) { K.toast("This year is already recorded:", year); return; }
    DB.update("guests", id, { attendance: (x.attendance || []).concat(year) });
    DB.log("attendance.added", id, "Year " + year);
    render();
    K.toast("Attendance year added:", year);
  });

  // Deactivate / reactivate
  main.querySelector("[data-toggle-active]").addEventListener("click", function () {
    var x = guest();
    DB.update("guests", id, { active: !x.active });
    DB.log(x.active ? "guest.deactivated" : "guest.reactivated", id, x.name);
    render();
    K.toast(x.active ? "Guest deactivated." : "Guest reactivated.");
  });

  // Delete: only a guest with nothing recorded (no family members either); the data layer checks again
  document.querySelector("[data-delete]").addEventListener("click", function () {
    var x = guest();
    if (!x) return;
    if (DB.guestLinks(x.id).length) { K.close("delete-dialog"); render(); K.toast("This guest has records and can't be deleted. Deactivate them instead."); return; }
    DB.remove("guests", x.id);
    DB.log("guest.deleted", x.id, x.name);
    K.close("delete-dialog");
    window.location.href = "guests.html";
  });

  render();
})();
