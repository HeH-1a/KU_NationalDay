/**
 * Reception desk — find & check in, reset a guest's password, register walk-ins (with family),
 * recent guests. Saved on the server (Event desks; administrators and IT Desk):
 * GET /api/reception/find and /recent, POST /api/reception/checkin and /walkin,
 * POST /api/guests/password (generate or type a temporary password).
 * A check-in is for the active event year; another desk checking in the same guest is told,
 * and nothing changes.
 */
(function () {
  "use strict";
  var K = window.KUND_KIT, API = window.KUND_API;
  if (!K || !API) return;

  var findForm = document.querySelector("[data-find-form]");
  var card = document.querySelector("[data-lookup]");
  var walkin = document.querySelector("[data-walkin]");
  var created = document.querySelector("[data-created]");
  var current = null; // Guest ID shown in the lookup card
  var shown = {};      // guests from the last search or check-in, by Guest ID
  var year = null, thresholds = null;
  var SOURCE = { online: "Registered online", reception: "Registered at reception", admin: "Added by an administrator" };

  // Every guest that matches (the server searches): an exact Guest ID or email is one guest; a
  // name or part of a mobile number can match several, and the desk then chooses
  function find(text) {
    return API.get("reception/find", { q: String(text || "").trim() }).then(function (r) {
      if (!r.ok) { K.toast(r.data.error.message); return null; }
      year = r.data.year; thresholds = r.data.thresholds;
      r.data.guests.forEach(function (g) { shown[g.id] = g; });
      return r.data.guests;
    });
  }

  // Several matches: list them (up to 8) so the right guest is chosen before checking in
  var MAX_MATCHES = 8;
  function showMatches(list) {
    current = null;
    card.hidden = false;
    card.innerHTML = '<div class="card__body stack-sm"><p><strong>More than one guest matches. Choose the right one before checking in.</strong></p>' +
      '<ul class="list-plain">' + list.slice(0, MAX_MATCHES).map(function (x) {
        var who = x.parent ? '<span>Family member of</span> <span class="code-tag">' + K.esc(x.parent) + "</span>"
          : "<span>" + K.esc(K.category(x.category)) + "</span>" + (x.phone ? ' · <span class="ltr">' + K.esc(x.phone) + "</span>" : "");
        var badge = !x.active ? '<span class="badge badge--danger">Inactive</span>'
          : x.checkIn ? '<span class="badge badge--ok">Checked in</span>' : '<span class="badge">Not checked in</span>';
        return '<li class="list-row"><span class="code-tag">' + K.esc(x.id) + '</span><div class="list-row__main"><strong>' + K.esc(x.name) + "</strong><small>" + who +
          "</small></div>" + badge + '<button class="btn btn--outline btn--sm" type="button" data-pick="' + K.esc(x.id) + '">Select</button></li>';
      }).join("") + "</ul>" +
      (list.length > MAX_MATCHES ? '<p class="small muted">Showing the first 8. Type more of the name, or the Guest ID.</p>' : "") +
      "</div>";
  }
  card.addEventListener("click", function (event) {
    var b = event.target.closest("[data-pick]");
    if (b) showCard(shown[b.getAttribute("data-pick")] || null);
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
    var rank = K.rank(x.attended || 0, thresholds || undefined);
    var status = !x.active ? '<span class="badge badge--danger">Inactive</span>'
      : x.checkIn ? '<span class="badge badge--ok">Checked in ' + K.esc(K.time(x.checkIn.at)) + "</span>"
      : '<span class="badge badge--warn">Not checked in this year</span>';
    var button = !x.active
      ? '<p class="small muted">This guest is inactive and can\'t be checked in. An administrator can reactivate them.</p>'
      : x.checkIn
        ? '<button class="btn btn--outline btn--lg btn--block" type="button" disabled>Already checked in for ' + year + "</button>"
        : '<button class="btn btn--success btn--lg btn--block" type="button" data-checkin>Check in for ' + year + "</button>";
    card.innerHTML = '<div class="card__body stack-sm"><div class="cluster cluster--between"><div class="cell-main"><span class="avatar">' +
      K.esc(K.initials(x.name)) + "</span><span><strong>" + K.esc(x.name) + '</strong><small class="code-tag">' + K.esc(x.id) + "</small></span></div>" + status +
      '</div><div class="meta"><span>' + K.esc(K.category(x.category)) + "</span><span>" + K.RANK_LABEL[rank] + (rank !== "none" ? " rank" : "") +
      "</span><span>" + (x.parent ? '<span>Family member of</span> <span class="code-tag">' + K.esc(x.parent) + "</span>" : SOURCE[x.source] || "") + "</span></div>" + button +
      (canManage() ? '<button class="btn btn--outline btn--block" type="button" data-reset-guest-pass><svg class="icon" aria-hidden="true"><use href="../../assets/icons/icons.svg#key"/></svg>Reset password</button>' : "") +
      "</div>";
  }

  // Both roles use everything on this page (the server checks every request)
  function canManage() { return true; }

  findForm.addEventListener("submit", function (event) {
    event.preventDefault();
    var text = findForm.querySelector("#checkin-code").value;
    if (!text.trim()) return;
    find(text).then(function (list) {
      if (!list) return;
      if (list.length > 1) showMatches(list);
      else showCard(list[0] || null, text);
    });
  });

  card.addEventListener("click", function (event) {
    var btn = event.target.closest("[data-checkin]");
    if (!btn || !current) return;
    var x = shown[current];
    if (!x || x.checkIn || !x.active) return;
    btn.disabled = true;
    API.post("reception/checkin", { id: x.id }).then(function (r) {
      if (!r.ok) {
        // Already checked in at another desk: show it as recorded, nothing changes
        if (r.data.error.guest) { shown[x.id] = r.data.error.guest; showCard(r.data.error.guest); }
        else btn.disabled = false;
        K.toast(r.data.error.message);
        return;
      }
      shown[x.id] = r.data.guest;
      showCard(r.data.guest);
      renderRecent();
      K.toast("Checked in:", x.name);
    });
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
    if (!event.target.closest("[data-reset-guest-pass]") || !current || !canManage()) return;
    var x = shown[current];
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
    if (!canManage() || !resetFor) return;
    var set = resetAsk.querySelector("input[name=reset-mode]:checked").value === "set";
    var typed = set ? resetInput.value.trim() : "";
    if (set && !K.strongPassword(typed)) { K.toast("The password needs at least 8 characters, with a letter and a digit."); resetInput.focus(); return; }
    var id = resetFor, submitBtn = resetAsk.querySelector('[type="submit"]');
    if (submitBtn) submitBtn.disabled = true;
    // The server saves only its hash and signs the guest out on every device
    API.post("guests/password", set ? { id: id, password: typed } : { id: id }).then(function (r) {
      if (submitBtn) submitBtn.disabled = false;
      if (!r.ok) { K.toast(r.data.error.message); return; }
      resetDialog.querySelector("[data-guest-reset-done-id]").textContent = id;
      resetDialog.querySelector("[data-guest-reset-pass]").textContent = r.data.password;
      resetAsk.hidden = true;
      resetDone.hidden = false;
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

  // Walk-in registration: one request; the server creates every Guest ID together
  var walkBtn = walkin.querySelector('[type="submit"]');
  walkin.addEventListener("submit", function (event) {
    event.preventDefault();
    if (!walkin.reportValidity()) return;
    var body = {
      name: walkin.querySelector("#w-name").value.trim(), category: walkin.querySelector("#w-category").value,
      phone: walkin.querySelector("#w-phone").value.trim(), email: walkin.querySelector("#w-email").value.trim(),
      notes: walkin.querySelector("#w-notes").value.trim(), family: familyNames(),
      checkIn: walkin.querySelector("[data-w-checkin]").checked
    };
    // Same mobile or email as a guest: the server asks once; submitting the same details again goes ahead
    var key = body.phone + "|" + body.email;
    body.confirmSame = walkin.getAttribute("data-same-ok") === key;
    if (walkBtn) walkBtn.disabled = true;
    API.post("reception/walkin", body).then(function (r) {
      if (walkBtn) walkBtn.disabled = false;
      if (!r.ok) {
        if (r.data.error.code === "same_contact") {
          walkin.removeAttribute("data-same-ok");
          K.confirmNew(walkin, r.data.error.matches || [], key);
          return;
        }
        K.toast(r.data.error.message, r.data.error.detail);
        return;
      }
      K.confirmNew(walkin, [], key);                    // hides the warning
      var family = r.data.family || [];
      created.hidden = false;
      created.querySelector("[data-created-badge]").hidden = !r.data.checkedIn;
      created.querySelector("[data-created-name]").textContent = r.data.name;
      created.querySelector("[data-created-id]").textContent = r.data.id;
      created.querySelector("[data-created-pass]").textContent = r.data.password;
      created.querySelector("[data-created-family-label]").hidden = !family.length;
      var famOut = created.querySelector("[data-created-family]");
      famOut.hidden = !family.length;
      famOut.innerHTML = family.map(function (f) {
        return '<span class="code-tag">' + K.esc(f.id) + "</span> " + K.esc(f.name);
      }).join("<br>");
      created.scrollIntoView({ behavior: "smooth", block: "center" });
      walkin.reset();
      clearFamily();
      renderRecent();
    });
  });

  created.querySelector("[data-another]").addEventListener("click", function () {
    created.hidden = true;
    created.querySelector("[data-created-pass]").textContent = "";   // shown once
    walkin.querySelector("#w-name").focus();
  });

  // Most recent 8 guests (registered or checked in), newest first, from the server
  function renderRecent() {
    API.get("reception/recent").then(function (r) {
      if (!r.ok) return;
      document.querySelector("[data-recent]").innerHTML = r.data.guests.map(function (x) {
        var who = x.parent ? '<span>Family member of</span> <span class="code-tag">' + K.esc(x.parent) + "</span>"
          : "<span>" + K.esc(K.category(x.category)) + "</span> · " + (x.phone ? '<span class="ltr">' + K.esc(x.phone) + "</span>" : x.email ? '<span class="ltr">' + K.esc(x.email) + "</span>" : "<span>no contact details</span>");
        return '<li class="list-row"><span class="code-tag">' + K.esc(x.id) + '</span><div class="list-row__main"><strong>' + K.esc(x.name) + "</strong><small>" + who +
          "</small></div>" + (x.checkIn ? '<span class="badge badge--ok">Checked in</span>' : '<span class="badge">Not checked in</span>') + "</li>";
      }).join("");
    });
  }

  card.hidden = true;
  created.hidden = true;
  renderRecent();
})();
