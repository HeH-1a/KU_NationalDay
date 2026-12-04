/** Reception desk — find & check in, reset a guest's password (administrators), register walk-ins, recent guests (phase 1: test database). */
(function () {
  "use strict";
  var DB = window.KUND_DB, K = window.KUND_KIT;
  if (!DB || !K) return;

  var findForm = document.querySelector("[data-find-form]");
  var card = document.querySelector("[data-lookup]");
  var walkin = document.querySelector("[data-walkin]");
  var created = document.querySelector("[data-created]");
  var current = null; // Guest ID shown in the lookup card
  var SOURCE = { online: "Registered online", reception: "Registered at reception", admin: "Added by an administrator" };

  // Every guest that matches: an exact Guest ID or email is one guest; a name or part of a
  // mobile number can match several, and the desk then chooses (never the first one silently)
  function find(text) {
    var t = String(text || "").trim();
    if (!t) return [];
    var all = DB.all("guests");
    var id = K.normaliseGuestId(t);
    if (id) {
      var exact = all.filter(function (x) { return x.id === id; });
      // Digits only and no such Guest ID ("33551020"): search mobile numbers instead
      if (exact.length || !/^\d+$/.test(t)) return exact;
    }
    var low = t.toLowerCase(), digits = t.replace(/\D/g, "");
    var byEmail = all.filter(function (x) { return x.email && x.email.toLowerCase() === low; });
    if (byEmail.length) return byEmail;
    return all.filter(function (x) {
      return x.name.toLowerCase().indexOf(low) !== -1 || (digits.length >= 4 && (x.phone || "").replace(/\D/g, "").indexOf(digits) !== -1);
    }).sort(function (a, b) { return a.id < b.id ? -1 : 1; });
  }

  // Several matches: list them (up to 8) so the right guest is chosen before checking in
  var MAX_MATCHES = 8;
  // A family member can't be checked in while their account holder is inactive
  function holderInactive(x) {
    var holder = x && x.parent ? DB.get("guests", x.parent) : null;
    return !!(holder && !holder.active);
  }

  function showMatches(list) {
    current = null;
    card.hidden = false;
    card.innerHTML = '<div class="card__body stack-sm"><p><strong>More than one guest matches. Choose the right one before checking in.</strong></p>' +
      '<ul class="list-plain">' + list.slice(0, MAX_MATCHES).map(function (x) {
        var who = x.parent ? '<span>Family member of</span> <span class="code-tag">' + x.parent + "</span>"
          : "<span>" + K.esc(K.category(x.category)) + "</span>" + (x.phone ? ' · <span class="ltr">' + K.esc(x.phone) + "</span>" : "");
        var badge = !x.active ? '<span class="badge badge--danger">Inactive</span>'
          : x.checkIn ? '<span class="badge badge--ok">Checked in</span>'
          : holderInactive(x) ? '<span class="badge badge--danger">Account holder inactive</span>'
          : '<span class="badge">Not checked in</span>';
        return '<li class="list-row"><span class="code-tag">' + x.id + '</span><div class="list-row__main"><strong>' + K.esc(x.name) + "</strong><small>" + who +
          "</small></div>" + badge + '<button class="btn btn--outline btn--sm" type="button" data-pick="' + x.id + '">Select</button></li>';
      }).join("") + "</ul>" +
      (list.length > MAX_MATCHES ? '<p class="small muted">Showing the first 8. Type more of the name, or the Guest ID.</p>' : "") +
      "</div>";
  }
  card.addEventListener("click", function (event) {
    var b = event.target.closest("[data-pick]");
    if (b) showCard(DB.get("guests", b.getAttribute("data-pick")));
  });

  function showCard(x, searched) {
    card.hidden = false;
    if (!x) {
      current = null;
      card.innerHTML = '<div class="card__body"><p><strong>No guest found</strong></p><p class="small muted">Nothing matches “' + K.esc(searched) +
        '”. Check the Guest ID, or register the guest as a walk-in.</p></div>';
      return;
    }
    current = x.id;
    var rank = K.rank((x.attendance || []).length, DB.thresholds());
    var status = !x.active ? '<span class="badge badge--danger">Inactive</span>'
      : x.checkIn ? '<span class="badge badge--ok">Checked in ' + K.esc(K.time(x.checkIn.at)) + "</span>"
      : '<span class="badge badge--warn">Not checked in this year</span>';
    var blocked = !x.checkIn && holderInactive(x);
    if (blocked) status = '<span class="badge badge--danger">Account holder inactive</span>';
    var button = !x.active
      ? '<p class="small muted">This guest is inactive and can\'t be checked in. An administrator can reactivate them.</p>'
      : blocked
        ? '<p class="small muted"><span>The account holder is inactive, so this family member can\'t be checked in. An administrator can reactivate the account holder:</span> <span class="code-tag">' + x.parent + "</span></p>"
      : x.checkIn
        ? '<button class="btn btn--outline btn--lg btn--block" type="button" disabled>Already checked in for ' + DB.YEAR + "</button>"
        : '<button class="btn btn--success btn--lg btn--block" type="button" data-checkin>Check in for ' + DB.YEAR + "</button>";
    card.innerHTML = '<div class="card__body stack-sm"><div class="cluster cluster--between"><div class="cell-main"><span class="avatar">' +
      K.esc(K.initials(x.name)) + "</span><span><strong>" + K.esc(x.name) + '</strong><small class="code-tag">' + x.id + "</small></span></div>" + status +
      '</div><div class="meta"><span>' + K.esc(K.category(x.category)) + "</span><span>" + K.RANK_LABEL[rank] + (rank !== "none" ? " rank" : "") +
      "</span><span>" + (x.parent ? '<span>Family member of</span> <span class="code-tag">' + x.parent + "</span>" : SOURCE[x.source] || "") + "</span></div>" + button +
      (isAdmin() ? '<button class="btn btn--outline btn--block" type="button" data-reset-guest-pass><svg class="icon" aria-hidden="true"><use href="../../assets/icons/icons.svg#key"/></svg>Reset password</button>' : "") +
      "</div>";
  }

  // Only administrators may reset a guest's password (not signed in = Event Administrator in phase 1)
  function isAdmin() {
    var me = window.KUND_STAFF && window.KUND_STAFF.current;
    return !me || me.role === "admin";
  }

  findForm.addEventListener("submit", function (event) {
    event.preventDefault();
    var text = findForm.querySelector("#checkin-code").value;
    if (!text.trim()) return;
    var list = find(text);
    if (list.length > 1) showMatches(list);
    else showCard(list[0] || null, text);
  });

  card.addEventListener("click", function (event) {
    if (!event.target.closest("[data-checkin]") || !current) return;
    var x = DB.get("guests", current);
    if (!x || x.checkIn || !x.active) return;
    if (holderInactive(x)) { showCard(x); K.toast("The account holder is inactive, so this family member can't be checked in."); return; }
    var years = (x.attendance || []).indexOf(DB.YEAR) === -1 ? (x.attendance || []).concat(DB.YEAR) : x.attendance;
    DB.update("guests", x.id, { checkIn: { at: DB.now(), by: DB.actor }, attendance: years });
    DB.log("guest.checked_in", x.id, x.name);
    showCard(DB.get("guests", x.id));
    renderRecent();
    K.toast("Checked in:", x.name);
  });

  // Reset password (administrators): for the guest shown in the lookup card only.
  // Generate a temporary password or type one; only its hash is saved, the guest is signed out
  // and must change it after signing in. Phase 2: password_hash() on the server.
  var resetDialog = document.getElementById("guest-reset-dialog");
  var resetAsk = resetDialog.querySelector("[data-guest-reset-ask]");
  var resetDone = resetDialog.querySelector("[data-guest-reset-done]");
  var resetField = resetDialog.querySelector("[data-guest-reset-field]");
  var resetInput = resetDialog.querySelector("#guest-reset-new");
  var resetFor = null; // the one guest this reset applies to

  card.addEventListener("click", function (event) {
    if (!event.target.closest("[data-reset-guest-pass]") || !current || !isAdmin()) return;
    var x = DB.get("guests", current);
    if (!x) return;
    resetFor = x.id;
    resetDialog.querySelector("[data-guest-reset-name]").textContent = x.name;
    resetDialog.querySelector("[data-guest-reset-id]").textContent = x.id;
    K.open("guest-reset-dialog");
  });

  resetAsk.addEventListener("change", function () {
    var set = resetAsk.querySelector("input[name=reset-mode]:checked").value === "set";
    resetField.hidden = !set;
    resetInput.required = set;
    if (set) resetInput.focus();
  });

  resetAsk.addEventListener("submit", function (event) {
    event.preventDefault();
    if (!isAdmin() || !resetFor) return;
    var x = DB.get("guests", resetFor);
    if (!x) return;
    var set = resetAsk.querySelector("input[name=reset-mode]:checked").value === "set";
    var pass = set ? resetInput.value.trim() : K.tempPassword();
    if (set && !K.strongPassword(pass)) { K.toast("The password needs at least 8 characters, with a letter and a digit."); resetInput.focus(); return; }
    K.hashPassword(pass).then(function (hash) {
      DB.update("guests", x.id, { passwordHash: hash, mustChangePassword: true }, true);
      DB.log("guest.password_reset", x.id, set ? "New password set by an administrator" : "Temporary password issued");
      // Signed out on all devices: in phase 1 that is this browser's guest session
      try {
        if (window.localStorage.getItem("kund-guest-id") === x.id) {
          window.localStorage.removeItem("kund-guest");
          window.localStorage.removeItem("kund-guest-id");
        }
      } catch (e) { /* ignore */ }
      resetDialog.querySelector("[data-guest-reset-done-id]").textContent = x.id;
      resetDialog.querySelector("[data-guest-reset-pass]").textContent = pass;
      resetAsk.hidden = true;
      resetDone.hidden = false;
    }, function () {
      K.toast("The password couldn't be reset. Try again.");
    });
  });

  resetDialog.addEventListener("close", function () {
    resetAsk.reset();
    resetField.hidden = true;
    resetInput.required = false;
    resetAsk.hidden = false;
    resetDone.hidden = true;
    resetDialog.querySelector("[data-guest-reset-pass]").textContent = "";
    resetFor = null;
  });

  // Walk-in family members: up to 12 names, like the online registration form
  var MAX_FAMILY = 12;
  var famToggle = walkin.querySelector("[data-w-family]"), famList = walkin.querySelector("[data-w-family-list]");
  var famAdd = walkin.querySelector("[data-w-family-add]");
  function famRows() { return famList.querySelectorAll(".child-row"); }
  function syncFamily() {
    famList.hidden = !famToggle.checked;
    famList.querySelectorAll("input").forEach(function (input) { input.disabled = !famToggle.checked; });
    famRows().forEach(function (row, i) {
      row.querySelector("input").setAttribute("aria-label", "Family member " + (i + 1) + " full name");
      row.querySelector("button").setAttribute("aria-label", "Remove family member " + (i + 1));
    });
    famAdd.disabled = famRows().length >= MAX_FAMILY || famList.hidden;
    checkFamily();
  }
  function familyNames() {
    if (!famToggle.checked) return [];
    return Array.prototype.map.call(famRows(), function (r) { return r.querySelector("input").value.trim(); })
      .filter(function (n) { return n; });
  }
  // The browser shows this message itself, so translate it here (js/i18n/i18n.js)
  function tr(s) { return window.KUND_I18N && window.KUND_I18N.t ? window.KUND_I18N.t(s) : s; }
  function checkFamily() {
    var first = famRows()[0].querySelector("input");
    first.setCustomValidity(famToggle.checked && !familyNames().length
      ? tr("Add at least one family member's name, or turn off Register family members.") : "");
  }
  function clearFamily() {
    Array.prototype.slice.call(famRows(), 1).forEach(function (row) { row.remove(); });
    famRows()[0].querySelector("input").value = "";
    famToggle.checked = false;
    syncFamily();
  }
  famToggle.addEventListener("change", syncFamily);
  famList.addEventListener("input", checkFamily);
  famAdd.addEventListener("click", function () {
    if (famRows().length >= MAX_FAMILY) return;
    var row = famRows()[0].cloneNode(true);
    row.querySelector("input").value = "";
    famAdd.parentNode.insertBefore(row, famAdd);
    syncFamily();
    row.querySelector("input").focus();
  });
  famList.addEventListener("click", function (event) {
    var b = event.target.closest(".child-row .icon-btn");
    if (!b) return;
    var row = b.closest(".child-row");
    if (famRows().length > 1) row.remove(); else row.querySelector("input").value = "";   // keep one row
    syncFamily();
  });
  syncFamily();

  // Walk-in registration
  walkin.addEventListener("submit", function (event) {
    event.preventDefault();
    if (!walkin.reportValidity()) return;
    // Same mobile or email as an existing guest: ask once before creating a second Guest ID
    var wPhone = walkin.querySelector("#w-phone").value.trim(), wEmail = walkin.querySelector("#w-email").value.trim();
    if (!K.confirmNew(walkin, K.sameContact(DB.all("guests"), wPhone, wEmail), wPhone + "|" + wEmail)) return;
    var id = DB.nextGuestId(), pass = K.tempPassword();
    var checkIn = walkin.querySelector("[data-w-checkin]").checked;
    var name = walkin.querySelector("#w-name").value.trim(), category = walkin.querySelector("#w-category").value;
    DB.insert("guests", {
      id: id, name: name, category: category,
      phone: walkin.querySelector("#w-phone").value.trim(), email: walkin.querySelector("#w-email").value.trim(),
      notes: walkin.querySelector("#w-notes").value.trim(), parent: null, source: "reception", active: true,
      attendance: checkIn ? [DB.YEAR] : [], checkIn: checkIn ? { at: DB.now(), by: DB.actor } : null,
      played: 0, won: 0, award: null, created: DB.now()
    });
    // Family members: their own Guest IDs, linked to this guest, checked in with them
    var family = familyNames().map(function (familyName) {
      var fid = DB.nextGuestId();
      DB.insert("guests", {
        id: fid, name: familyName, category: category, phone: "", email: "", notes: "", parent: id, source: "reception", active: true,
        attendance: checkIn ? [DB.YEAR] : [], checkIn: checkIn ? { at: DB.now(), by: DB.actor } : null,
        played: 0, won: 0, award: null, created: DB.now()
      });
      return { id: fid, name: familyName };
    });
    DB.log("guest.created", id, "Walk-in registered" + (checkIn ? " and checked in" : "") +
      (family.length ? " · family: " + family.map(function (f) { return f.id; }).join(", ") : ""));
    family.forEach(function (f) { DB.log("guest.created", f.id, "Walk-in family member of " + id + (checkIn ? ", checked in" : "")); });
    savePassword(id, pass);
    created.hidden = false;
    created.querySelector("[data-created-badge]").hidden = !checkIn;
    created.querySelector("[data-created-name]").textContent = name;
    created.querySelector("[data-created-id]").textContent = id;
    created.querySelector("[data-created-pass]").textContent = pass;
    created.querySelector("[data-created-family-label]").hidden = !family.length;
    var famOut = created.querySelector("[data-created-family]");
    famOut.hidden = !family.length;
    famOut.innerHTML = family.map(function (f) {
      return '<span class="code-tag">' + f.id + "</span> " + K.esc(f.name);
    }).join("<br>");
    created.scrollIntoView({ behavior: "smooth", block: "center" });
    walkin.reset();
    clearFamily();
    renderRecent();
  });

  created.querySelector("[data-another]").addEventListener("click", function () {
    created.hidden = true;
    walkin.querySelector("#w-name").focus();
  });

  // The password shown once is saved as a hash; the guest must change it after signing in
  function savePassword(guestId, pass) {
    K.hashPassword(pass).then(function (hash) {
      DB.update("guests", guestId, { passwordHash: hash, mustChangePassword: true }, true);
    }, function () { K.toast("The password couldn't be saved. Reset it from the guest's record."); });
  }

  // Most recent 8 guests (registered or checked in)
  function renderRecent() {
    var all = DB.all("guests");
    // Newest activity first: changes made here (touched), then the sample order by time
    var latest = function (x) { return (x.checkIn && x.checkIn.at > (x.created || "") ? x.checkIn.at : x.created) || ""; };
    var list = all.sort(function (a, b) {
      if ((b.touched || 0) !== (a.touched || 0)) return (b.touched || 0) - (a.touched || 0);
      return latest(a) < latest(b) ? 1 : -1;
    }).slice(0, 8);
    document.querySelector("[data-recent]").innerHTML = list.map(function (x) {
      var who = x.parent ? '<span>Family member of</span> <span class="code-tag">' + x.parent + "</span>"
        : "<span>" + K.esc(K.category(x.category)) + "</span> · " + (x.phone ? '<span class="ltr">' + K.esc(x.phone) + "</span>" : x.email ? '<span class="ltr">' + K.esc(x.email) + "</span>" : "<span>no contact details</span>");
      return '<li class="list-row"><span class="code-tag">' + x.id + '</span><div class="list-row__main"><strong>' + K.esc(x.name) + "</strong><small>" + who +
        "</small></div>" + (x.checkIn ? '<span class="badge badge--ok">Checked in</span>' : '<span class="badge">Not checked in</span>') + "</li>";
    }).join("");
  }

  card.hidden = true;
  created.hidden = true;
  renderRecent();
})();
