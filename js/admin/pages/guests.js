/** Guests list — search, filters, add guest (phase 1: test database). */
(function () {
  "use strict";
  var DB = window.KUND_DB, K = window.KUND_KIT;
  if (!DB || !K) return;

  var q = K.param("q").toLowerCase(), status = K.param("status"), category = K.param("category");
  var form = document.querySelector("form.toolbar");
  form.querySelector("[name=q]").value = K.param("q");
  form.querySelector("[name=status]").value = status;
  form.querySelector("[name=category]").value = category;

  function subtitle(gst, all) {
    if (!gst.active) return "<span>Deactivated</span>";
    if (gst.parent) return '<span>Family member of</span> <span class="code-tag">' + K.esc(gst.parent) + "</span>";
    var kids = all.filter(function (x) { return x.parent === gst.id; }).length;
    if (kids) return '<span>Account holder</span> · <span>family of</span> <span class="tabular">' + (kids + 1) + "</span>";
    if (gst.source === "reception") return "<span>Walk-in</span>";
    return "<span>" + K.esc(K.category(gst.category)) + "</span>";
  }
  var SOURCE = { online: ["Online", ""], reception: ["Reception", "badge--info"], admin: ["Added by admin", "badge--sea"] };

  function render() {
    var all = DB.all("guests");
    var rows = all.filter(function (x) {
      if (category && x.category !== category) return false;
      if (status === "active" && !x.active) return false;
      if (status === "inactive" && x.active) return false;
      if (status === "checked-in" && !x.checkIn) return false;
      if (status === "not-checked-in" && x.checkIn) return false;
      if (q && [x.id, x.name, x.phone, x.email].join(" ").toLowerCase().indexOf(q) === -1) return false;
      return true;
    }).sort(function (a, b) { return a.id < b.id ? -1 : 1; });

    document.querySelector("table tbody").innerHTML = rows.length ? rows.map(function (x) {
      var contact = x.phone || x.email
        ? '<td class="small ltr">' + K.esc(x.phone || x.email) + "</td>"
        : '<td class="small muted">' + (x.parent ? "Signs in through the account holder" : "—") + "</td>";
      var src = SOURCE[x.source] || SOURCE.online;
      var results = x.played ? '<td class="small">' + x.won + " / " + x.played + " · " + K.winRate(x) + "</td>" : '<td class="small muted">—</td>';
      var year = !x.active ? '<span class="badge badge--danger">Inactive</span>'
        : x.checkIn ? '<span class="badge badge--ok">Checked in</span>' : '<span class="badge">Not yet</span>';
      return '<tr><td><div class="cell-main"><span class="code-tag">' + x.id + "</span><span><strong>" + K.esc(x.name) + "</strong><small>" +
        subtitle(x, all) + "</small></span></div></td><td>" + K.esc(K.category(x.category)) + "</td>" + contact +
        '<td><span class="badge ' + src[1] + '">' + src[0] + "</span></td>" + results + "<td>" + year +
        '</td><td class="actions"><a class="btn btn--ghost btn--sm" href="' + K.staffUrl("guest-detail.html", x.id) + '">Open</a></td></tr>';
    }).join("") : '<tr><td colspan="7" class="muted" style="text-align:center;padding:var(--s-6)">No guests match.</td></tr>';

    var showing = document.querySelector(".pagination");
    if (showing) showing.innerHTML = "<span>Showing " + rows.length + " of " + all.length + " guests</span>";
  }

  // Add guest → new Guest ID + temporary password, shown once
  var addForm = document.querySelector("#add-guest-dialog form");
  addForm.addEventListener("submit", function (event) {
    event.preventDefault();
    if (!addForm.reportValidity()) return;
    // Same mobile or email as an existing guest: ask once before creating a second Guest ID
    var gPhone = addForm.querySelector("#g-phone").value.trim(), gEmail = addForm.querySelector("#g-email").value.trim();
    if (!K.confirmNew(addForm, K.sameContact(DB.all("guests"), gPhone, gEmail), gPhone + "|" + gEmail)) return;
    var id = DB.nextGuestId(), pass = K.tempPassword();
    var checkIn = addForm.querySelector("input[type=checkbox]").checked;
    var name = addForm.querySelector("#g-name").value.trim();
    DB.insert("guests", {
      id: id, name: name, category: addForm.querySelector("#g-category").value,
      phone: addForm.querySelector("#g-phone").value.trim(), email: addForm.querySelector("#g-email").value.trim(),
      notes: addForm.querySelector("#g-notes").value.trim(), parent: null, source: "admin", active: true,
      attendance: checkIn ? [DB.YEAR] : [], checkIn: checkIn ? { at: DB.now(), by: DB.actor } : null,
      played: 0, won: 0, award: null, created: DB.now()
    });
    DB.log("guest.created", id, name + (checkIn ? " · checked in" : ""));
    // The password shown once is saved as a hash; the guest must change it after signing in
    K.hashPassword(pass).then(function (hash) {
      DB.update("guests", id, { passwordHash: hash, mustChangePassword: true }, true);
    }, function () { K.toast("The password couldn't be saved. Reset it from the guest's record."); });
    K.close("add-guest-dialog");
    addForm.reset();
    var done = document.getElementById("guest-created-dialog");
    done.querySelector("[data-new-id]").textContent = id;
    done.querySelector("[data-new-name]").textContent = name;
    done.querySelector("[data-new-pass]").textContent = pass;
    done.querySelector("[data-new-link]").href = K.staffUrl("guest-detail.html", id);
    done.showModal();
    render();
  });

  render();
})();
