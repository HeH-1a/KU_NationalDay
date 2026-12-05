/** Staff accounts — add, edit, (de)activate, set password (phase 1: test database). */
(function () {
  "use strict";
  var DB = window.KUND_DB, K = window.KUND_KIT;
  if (!DB || !K) return;

  // The signed-in staff member (null when not signed in: phase 1 testing as Event Administrator).
  // The test database also refuses a change to your own role or status, and removing the last
  // active administrator (js/admin/db.js, "Staff permissions").
  var signedIn = window.KUND_STAFF && window.KUND_STAFF.current;
  var ME = signedIn ? signedIn.id : null;
  var dialog = document.getElementById("staff-dialog");
  var form = dialog.querySelector("form");
  var passDialog = document.getElementById("password-dialog");
  var passForm = passDialog.querySelector("form");
  var editing = null, passFor = null;

  function strong(p) { return p.length >= 8 && /[A-Za-z]/.test(p) && /\d/.test(p); }

  function render() {
    var staff = DB.all("staff");
    document.querySelector("table tbody").innerHTML = staff.map(function (s) {
      return '<tr><td><div class="cell-main"><span class="avatar">' + K.esc(K.initials(s.name)) + "</span><strong>" + K.esc(s.name) + "</strong>" +
        (s.id === ME ? '<span class="badge badge--info">You</span>' : "") + '</div></td><td class="ltr">' + K.esc(s.username) +
        '</td><td><span class="badge ' + K.ROLE_BADGE[s.role] + '">' + K.ROLE[s.role] + "</span></td><td>" +
        (s.active ? '<span class="badge badge--ok">Active</span>' : '<span class="badge badge--danger">Inactive</span>') +
        '</td><td class="actions"><button class="btn btn--ghost btn--sm" type="button" data-dialog-open="staff-dialog" data-edit="' + s.id +
        '">Edit</button><button class="btn btn--ghost btn--sm" type="button" data-dialog-open="password-dialog" data-pass="' + s.id + '">Set password</button></td></tr>';
    }).join("");
  }

  // Open the staff dialog for adding or editing
  document.addEventListener("click", function (event) {
    var opener = event.target.closest('[data-dialog-open="staff-dialog"]');
    if (opener) {
      editing = opener.getAttribute("data-edit");
      var s = editing ? DB.get("staff", editing) : null;
      form.reset();
      dialog.querySelector("#staff-title").textContent = s ? "Edit staff member" : "Add staff member";
      form.querySelector("#s-name").value = s ? s.name : "";
      form.querySelector("#s-user").value = s ? s.username : "";
      form.querySelector("#s-role").value = s ? s.role : "reception";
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
      var who = DB.get("staff", passFor);
      passDialog.querySelector("#password-title").textContent = "Set a new password" + (who ? " for " + who.name : "");
    }
  });

  form.addEventListener("submit", function (event) {
    event.preventDefault();
    if (!form.reportValidity()) return;
    var name = form.querySelector("#s-name").value.trim();
    var username = form.querySelector("#s-user").value.trim().toLowerCase();
    var role = form.querySelector("#s-role").value;
    var active = form.querySelector("input[type=checkbox]").checked;
    var staff = DB.all("staff");

    if (staff.some(function (s) { return s.username === username && s.id !== editing; })) { K.toast("That username is already taken."); return; }
    if (editing === ME && (!active || role !== "admin")) { K.toast("You can't deactivate yourself or remove your own administrator role."); return; }
    var adminsLeft = staff.filter(function (s) { return s.role === "admin" && s.active && s.id !== editing; }).length;
    var current = editing ? DB.get("staff", editing) : null;
    if (current && current.role === "admin" && current.active && (!active || role !== "admin") && adminsLeft === 0) {
      K.toast("At least one active administrator is required."); return;
    }

    if (editing) {
      DB.update("staff", editing, { name: name, username: username, role: role, active: active });
      DB.log("staff.updated", username, K.ROLE[role] + (active ? "" : " · deactivated"));
      K.toast("Staff member saved.");
    } else {
      var pass = form.querySelector("#s-pass").value;
      if (!strong(pass)) { K.toast("The password needs at least 8 characters, with a letter and a digit."); return; }
      var id = "S-" + (staff.reduce(function (m, s) { return Math.max(m, parseInt(s.id.slice(2), 10) || 0); }, 0) + 1);
      DB.insert("staff", { id: id, name: name, username: username, role: role, active: active });
      // Only the hash is kept (phase 1 sign-in still doesn't check it; phase 2: password_hash())
      K.hashPassword(pass).then(function (hash) { DB.update("staff", id, { passwordHash: hash }, true); });
      DB.log("staff.created", username, K.ROLE[role]);
      K.toast("Staff member added:", name);
    }
    dialog.close();
    render();
  });

  passForm.addEventListener("submit", function (event) {
    event.preventDefault();
    if (!passForm.reportValidity()) return;
    var pass = passForm.querySelector("#sp-new").value;
    if (!strong(pass)) { K.toast("The password needs at least 8 characters, with a letter and a digit."); return; }
    var who = DB.get("staff", passFor);
    if (!who) return;
    K.hashPassword(pass).then(function (hash) { DB.update("staff", who.id, { passwordHash: hash }, true); });
    DB.log("staff.password_set", who.username, "Signed out everywhere");
    passDialog.close();
    K.toast("New password set:", who ? who.name : null);
  });

  render();
})();
