/**
 * Guests list — search, filters, add guest. Saved on the server (People section):
 * GET /api/guests/list?year=… (check-ins and results of the year staff are viewing) and
 * POST /api/guests/add (new permanent Guest ID + temporary password, shown once).
 *
 * Adding someone with the same mobile number or email as a guest: the server refuses the first
 * time and lists the matches (a returning guest keeps their Guest ID); submitting again with the
 * same details creates a new Guest ID. An email that already belongs to a guest is refused.
 */
(function () {
  "use strict";
  var K = window.KUND_KIT, API = window.KUND_API, DB = window.KUND_ACCESS;
  if (!K || !API) return;

  var q = K.param("q").toLowerCase(), status = K.param("status"), category = K.param("category");
  var form = document.querySelector("form.toolbar");
  form.querySelector("[name=q]").value = K.param("q");
  form.querySelector("[name=status]").value = status;
  form.querySelector("[name=category]").value = category;
  var tbody = document.querySelector("table tbody");
  var all = [], readOnly = false;

  function emptyRow(text) { return '<tr><td colspan="7" class="muted" style="text-align:center;padding:var(--s-6)">' + K.esc(text) + "</td></tr>"; }
  function subtitle(gst) {
    if (!gst.active) return "<span>Deactivated</span>";
    if (gst.parent) return '<span>Family member of</span> <span class="code-tag">' + K.esc(gst.parent) + "</span>";
    if (gst.kids) return '<span>Account holder</span> · <span>family of</span> <span class="tabular">' + (gst.kids + 1) + "</span>";
    if (gst.source === "reception") return "<span>Walk-in</span>";
    return "<span>" + K.esc(K.category(gst.category)) + "</span>";
  }
  var SOURCE = { online: ["Online", ""], reception: ["Reception", "badge--info"], admin: ["Added by admin", "badge--sea"] };

  function render() {
    var rows = all.filter(function (x) {
      if (category && x.category !== category) return false;
      if (status === "active" && !x.active) return false;
      if (status === "inactive" && x.active) return false;
      if (status === "checked-in" && !x.checkIn) return false;
      if (status === "not-checked-in" && x.checkIn) return false;
      if (q && [x.id, x.name, x.phone, x.email].join(" ").toLowerCase().indexOf(q) === -1) return false;
      return true;
    });

    tbody.innerHTML = rows.length ? rows.map(function (x) {
      var contact = x.phone || x.email
        ? '<td class="small ltr">' + K.esc(x.phone || x.email) + "</td>"
        : '<td class="small muted">' + (x.parent ? "Signs in through the account holder" : "—") + "</td>";
      var src = SOURCE[x.source] || SOURCE.online;
      var results = x.played ? '<td class="small">' + x.won + " / " + x.played + " · " + K.winRate(x) + "</td>" : '<td class="small muted">—</td>';
      var year = !x.active ? '<span class="badge badge--danger">Inactive</span>'
        : x.checkIn ? '<span class="badge badge--ok">Checked in</span>' : '<span class="badge">Not yet</span>';
      return '<tr><td><div class="cell-main"><span class="code-tag">' + K.esc(x.id) + "</span><span><strong>" + K.esc(x.name) + "</strong><small>" +
        subtitle(x) + "</small></span></div></td><td>" + K.esc(K.category(x.category)) + "</td>" + contact +
        '<td><span class="badge ' + src[1] + '">' + src[0] + "</span></td>" + results + "<td>" + year +
        '</td><td class="actions"><a class="btn btn--ghost btn--sm" href="' + K.staffUrl("guest-detail.html", x.id) + '">Open</a></td></tr>';
    }).join("") : emptyRow(all.length ? "No guests match." : "No guests yet.");

    var showing = document.querySelector(".pagination");
    if (showing) showing.innerHTML = K.count("Guests shown:", rows.length + " / " + all.length);
  }

  function load() {
    return API.get("guests/list", { year: DB && DB.YEAR }).then(function (r) {
      if (!r.ok) { tbody.innerHTML = emptyRow(r.data.error.message); return; }
      all = r.data.guests; readOnly = !!r.data.readOnly;
      render();
    });
  }

  // Add guest → new Guest ID + temporary password, shown once
  var addForm = document.querySelector("#add-guest-dialog form");
  var addBtn = addForm.querySelector('[type="submit"]');
  addForm.addEventListener("submit", function (event) {
    event.preventDefault();
    if (!addForm.reportValidity()) return;
    if (readOnly) { K.toast("You're viewing a past event. Its records can't be changed."); return; }
    var body = {
      name: addForm.querySelector("#g-name").value.trim(),
      category: addForm.querySelector("#g-category").value,
      phone: addForm.querySelector("#g-phone").value.trim(),
      email: addForm.querySelector("#g-email").value.trim(),
      notes: addForm.querySelector("#g-notes").value.trim(),
      checkIn: addForm.querySelector("input[type=checkbox]").checked
    };
    // Submitting again with the same contact details after the warning = "a different person"
    var key = body.phone + "|" + body.email;
    body.confirmSame = addForm.getAttribute("data-same-ok") === key;
    addBtn.disabled = true;
    API.post("guests/add", body).then(function (r) {
      addBtn.disabled = false;
      if (!r.ok) {
        if (r.data.error.code === "same_contact") {
          addForm.removeAttribute("data-same-ok");
          K.confirmNew(addForm, r.data.error.matches || [], key);   // shows the matching guests once
          return;
        }
        K.toast(r.data.error.message, r.data.error.detail);
        return;
      }
      K.confirmNew(addForm, [], key);                              // hides the warning
      K.close("add-guest-dialog");
      addForm.reset();
      var done = document.getElementById("guest-created-dialog");
      done.querySelector("[data-new-id]").textContent = r.data.id;
      done.querySelector("[data-new-name]").textContent = r.data.name;
      done.querySelector("[data-new-pass]").textContent = r.data.password;
      done.querySelector("[data-new-link]").href = K.staffUrl("guest-detail.html", r.data.id);
      done.showModal();
      load();
    });
  });
  // The temporary password is shown once: clear it when the dialog closes
  document.getElementById("guest-created-dialog").addEventListener("close", function () {
    this.querySelector("[data-new-pass]").textContent = "";
  });

  tbody.innerHTML = emptyRow("Loading…");
  load();
})();
