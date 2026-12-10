/**
 * Team — staff accounts: add, edit, (de)activate, set password. Saved on the server
 * (GET /api/staff/list, POST /api/staff/save, POST /api/staff/password; administrators only).
 *
 * The server refuses (and the page shows its message): a username already taken, changing your
 * own role or deactivating yourself, leaving no active administrator, a weak password.
 * Deactivating signs that person out at once; a new password signs them out everywhere.
 */
(function () {
  "use strict";
  var K = window.KUND_KIT, API = window.KUND_API;
  if (!K || !API) return;

  var dialog = document.getElementById("staff-dialog");
  var form = dialog.querySelector("form");
  var passDialog = document.getElementById("password-dialog");
  var passForm = passDialog.querySelector("form");
  var tbody = document.querySelector("table tbody");
  var staff = [], ME = null, editing = null, passFor = null;

  function strong(p) { return p.length >= 8 && /[A-Za-z]/.test(p) && /\d/.test(p); }
  function find(id) { return staff.filter(function (s) { return s.id === id; })[0] || null; }
  function emptyRow(text) { return '<tr><td colspan="5" class="muted" style="text-align:center;padding:var(--s-6)">' + K.esc(text) + "</td></tr>"; }

  function render() {
    tbody.innerHTML = staff.length ? staff.map(function (s) {
      return '<tr><td><div class="cell-main"><span class="avatar">' + K.esc(K.initials(s.name)) + "</span><strong>" + K.esc(s.name) + "</strong>" +
        (s.id === ME ? '<span class="badge badge--info">You</span>' : "") + '</div></td><td class="ltr">' + K.esc(s.username) +
        '</td><td><span class="badge ' + K.ROLE_BADGE[s.role] + '">' + K.ROLE[s.role] + "</span></td><td>" +
        (s.active ? '<span class="badge badge--ok">Active</span>' : '<span class="badge badge--danger">Inactive</span>') +
        (s.locked ? ' <span class="badge badge--warning">Locked for 1 minute</span>' : "") +
        '</td><td class="actions"><button class="btn btn--ghost btn--sm" type="button" data-dialog-open="staff-dialog" data-edit="' + K.esc(s.id) +
        '">Edit</button><button class="btn btn--ghost btn--sm" type="button" data-dialog-open="password-dialog" data-pass="' + K.esc(s.id) + '">Set password</button></td></tr>';
    }).join("") : emptyRow("No staff accounts.");
  }

  function load() {
    return API.get("staff/list").then(function (r) {
      if (!r.ok) { tbody.innerHTML = emptyRow(r.data.error.message); return; }
      staff = r.data.staff; ME = r.data.me;
      render();
    });
  }

  // Open the staff dialog for adding or editing
  document.addEventListener("click", function (event) {
    var opener = event.target.closest('[data-dialog-open="staff-dialog"]');
    if (opener) {
      editing = opener.getAttribute("data-edit");
      var s = editing ? find(editing) : null;
      form.reset();
      dialog.querySelector("#staff-title").textContent = s ? "Edit staff member" : "Add staff member";
      form.querySelector("#s-name").value = s ? s.name : "";
      form.querySelector("#s-user").value = s ? s.username : "";
      form.querySelector("#s-role").value = s ? s.role : "itdesk";
      form.querySelector("input[type=checkbox]").checked = s ? s.active : true;
      var pass = form.querySelector("#s-pass");
      pass.closest(".field").hidden = !!s;
      pass.required = !s;
      return;
    }
    var p = event.target.closest('[data-dialog-open="password-dialog"]');
    if (p) {
      passFor = p.getAttribute("data-pass");
      passForm.reset();
      var who = find(passFor);
      // Title and name in separate parts, so the title is translated and the name stays as it is
      passDialog.querySelector("#password-title").innerHTML = "<span>Set a new password</span>" + (who ? " · <bdi>" + K.esc(who.name) + "</bdi>" : "");
    }
  });

  function busy(f, on) { var b = f.querySelector('[type="submit"]'); if (b) b.disabled = on; }

  form.addEventListener("submit", function (event) {
    event.preventDefault();
    if (!form.reportValidity()) return;
    var body = {
      id: editing || undefined,
      name: form.querySelector("#s-name").value.trim(),
      username: form.querySelector("#s-user").value.trim().toLowerCase(),
      role: form.querySelector("#s-role").value,
      active: form.querySelector("input[type=checkbox]").checked
    };
    if (!editing) {
      body.password = form.querySelector("#s-pass").value;
      if (!strong(body.password)) { K.toast("The password needs at least 8 characters, with a letter and a digit."); return; }
    }
    busy(form, true);
    API.post("staff/save", body).then(function (r) {
      busy(form, false);
      if (!r.ok) { K.toast(r.data.error.message); return; }
      staff = r.data.staff;
      dialog.close();
      render();
      if (r.data.created) K.toast("Staff member added:", body.name); else K.toast("Staff member saved.");
    });
  });

  passForm.addEventListener("submit", function (event) {
    event.preventDefault();
    if (!passForm.reportValidity()) return;
    var pass = passForm.querySelector("#sp-new").value;
    if (!strong(pass)) { K.toast("The password needs at least 8 characters, with a letter and a digit."); return; }
    busy(passForm, true);
    API.post("staff/password", { id: passFor, password: pass }).then(function (r) {
      busy(passForm, false);
      if (!r.ok) { K.toast(r.data.error.message); return; }
      passDialog.close();
      K.toast("New password set:", r.data.name);
      load();
    });
  });

  tbody.innerHTML = emptyRow("Loading…");
  load();
})();
