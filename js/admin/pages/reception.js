/** Reception desk — find & check in, register walk-ins, recent guests (phase 1: test database). */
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

  function find(text) {
    var t = String(text || "").trim();
    if (!t) return null;
    var all = DB.all("guests");
    var id = K.normaliseGuestId(t);
    if (id) return all.filter(function (x) { return x.id === id; })[0] || null;
    var low = t.toLowerCase(), digits = t.replace(/\D/g, "");
    return all.filter(function (x) {
      return x.name.toLowerCase().indexOf(low) !== -1 || (digits.length >= 4 && (x.phone || "").replace(/\D/g, "").indexOf(digits) !== -1) ||
        (x.email && x.email.toLowerCase() === low);
    })[0] || null;
  }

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
    var button = !x.active
      ? '<p class="small muted">This guest is inactive and can\'t be checked in. An administrator can reactivate them.</p>'
      : x.checkIn
        ? '<button class="btn btn--outline btn--lg btn--block" type="button" disabled>Already checked in for ' + DB.YEAR + "</button>"
        : '<button class="btn btn--success btn--lg btn--block" type="button" data-checkin>Check in for ' + DB.YEAR + "</button>";
    card.innerHTML = '<div class="card__body stack-sm"><div class="cluster cluster--between"><div class="cell-main"><span class="avatar">' +
      K.esc(K.initials(x.name)) + "</span><span><strong>" + K.esc(x.name) + '</strong><small class="code-tag">' + x.id + "</small></span></div>" + status +
      '</div><div class="meta"><span>' + K.esc(K.category(x.category)) + "</span><span>" + K.RANK_LABEL[rank] + (rank !== "none" ? " rank" : "") +
      "</span><span>" + (x.parent ? "Child of " + x.parent : SOURCE[x.source] || "") + "</span></div>" + button + "</div>";
  }

  findForm.addEventListener("submit", function (event) {
    event.preventDefault();
    var text = findForm.querySelector("#checkin-code").value;
    if (!text.trim()) return;
    showCard(find(text), text);
  });

  card.addEventListener("click", function (event) {
    if (!event.target.closest("[data-checkin]") || !current) return;
    var x = DB.get("guests", current);
    if (!x || x.checkIn || !x.active) return;
    var years = (x.attendance || []).indexOf(DB.YEAR) === -1 ? (x.attendance || []).concat(DB.YEAR) : x.attendance;
    DB.update("guests", x.id, { checkIn: { at: DB.now(), by: "Reception" }, attendance: years });
    DB.log("guest.checked_in", x.id, x.name);
    showCard(DB.get("guests", x.id));
    renderRecent();
    K.toast(x.name + " checked in for " + DB.YEAR + ".");
  });

  // Walk-in registration
  walkin.addEventListener("submit", function (event) {
    event.preventDefault();
    if (!walkin.reportValidity()) return;
    var id = DB.nextGuestId(), pass = K.tempPassword();
    var checkIn = walkin.querySelector("input[type=checkbox]").checked;
    var name = walkin.querySelector("#w-name").value.trim();
    DB.insert("guests", {
      id: id, name: name, category: walkin.querySelector("#w-category").value,
      phone: walkin.querySelector("#w-phone").value.trim(), email: walkin.querySelector("#w-email").value.trim(),
      notes: walkin.querySelector("#w-notes").value.trim(), parent: null, source: "reception", active: true,
      attendance: checkIn ? [DB.YEAR] : [], checkIn: checkIn ? { at: DB.now(), by: "Reception" } : null,
      played: 0, won: 0, award: null, created: DB.now()
    });
    DB.log("guest.created", id, "Walk-in registered" + (checkIn ? " and checked in" : ""));
    created.hidden = false;
    created.querySelector("[data-created-badge]").hidden = !checkIn;
    created.querySelector("[data-created-name]").textContent = name;
    created.querySelector("[data-created-id]").textContent = id;
    created.querySelector("[data-created-pass]").textContent = pass;
    created.scrollIntoView({ behavior: "smooth", block: "center" });
    walkin.reset();
    renderRecent();
  });

  created.querySelector("[data-another]").addEventListener("click", function () {
    created.hidden = true;
    walkin.querySelector("#w-name").focus();
  });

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
      var who = x.parent ? "Child of " + x.parent
        : K.category(x.category) + " · " + (x.phone ? '<span class="ltr">' + K.esc(x.phone) + "</span>" : x.email ? '<span class="ltr">' + K.esc(x.email) + "</span>" : "no contact details");
      return '<li class="list-row"><span class="code-tag">' + x.id + '</span><div class="list-row__main"><strong>' + K.esc(x.name) + "</strong><small>" + who +
        "</small></div>" + (x.checkIn ? '<span class="badge badge--ok">Checked in</span>' : '<span class="badge">Not checked in</span>') + "</li>";
    }).join("");
  }

  card.hidden = true;
  created.hidden = true;
  renderRecent();
})();
