/**
 * Announcements — new, edit, publish/draft, delete. Saved on the server (Event content;
 * administrators): GET /api/announcements/list, POST /api/announcements/save, /publish, /delete.
 * The public pages show only published announcements.
 */
(function () {
  "use strict";
  var K = window.KUND_KIT, API = window.KUND_API;
  if (!K || !API) return;
  var items = [];
  function find(id) { return items.filter(function (n) { return n.id === id; })[0] || null; }

  var dialog = document.getElementById("announcement-dialog");
  var form = dialog.querySelector("form");
  var editing = null, deleting = null;

  function render() {
    var list = items;
    document.querySelector("[data-announcements]").innerHTML = list.length ? list.map(function (n) {
      var sub = n.published ? K.when(n.at, true).split(",")[0] + " · " + K.esc(n.author) : "Draft · last edited " + K.when(n.at, true).split(",")[0];
      return '<article class="card"><div class="card__header"><div><h2 class="card__title">' + K.esc(n.titleEn) + "</h2>" +
        (n.titleAr ? '<p class="small muted" lang="ar" dir="rtl">' + K.esc(n.titleAr) + "</p>" : "") +
        '<p class="card__subtitle">' + sub + "</p></div>" +
        (n.published ? '<span class="badge badge--ok">Published</span>' : '<span class="badge">Draft</span>') + "</div>" +
        '<div class="card__body"><p class="muted">' + K.esc(n.bodyEn) + "</p></div>" +
        '<div class="card__footer"><button class="btn btn--ghost btn--sm" type="button" data-dialog-open="announcement-dialog" data-edit="' + K.esc(n.id) + '">Edit</button>' +
        '<button class="btn btn--ghost btn--sm" type="button" data-publish="' + K.esc(n.id) + '">' + (n.published ? "Move to draft" : "Publish") + "</button>" +
        '<button class="btn btn--danger btn--sm" type="button" data-delete="' + K.esc(n.id) + '">Delete</button></div></article>';
    }).join("") : '<div class="card"><div class="card__body muted">No announcements yet. Use “New announcement”.</div></div>';
  }

  document.addEventListener("click", function (event) {
    var opener = event.target.closest('[data-dialog-open="announcement-dialog"]');
    if (opener) {
      editing = opener.getAttribute("data-edit");
      var n = editing ? find(editing) : null;
      form.reset();
      dialog.querySelector("#announcement-title").textContent = n ? "Edit announcement" : "New announcement";
      form.querySelector("#an-title-en").value = n ? n.titleEn : "";
      form.querySelector("#an-title-ar").value = n ? n.titleAr : "";
      form.querySelector("#an-body-en").value = n ? n.bodyEn : "";
      form.querySelector("#an-body-ar").value = n ? n.bodyAr : "";
      form.querySelector("input[type=checkbox]").checked = n ? n.published : true;
      return;
    }
    var p = event.target.closest("[data-publish]");
    if (p) {
      var x = find(p.getAttribute("data-publish"));
      if (!x) return;
      API.post("announcements/publish", { id: x.id, published: !x.published }).then(function (r) {
        if (!r.ok) { K.toast(r.data.error.message); load(); return; }
        items = r.data.announcements;
        render();
        K.toast(x.published ? "Moved to draft." : "Announcement published.");
      });
      return;
    }
    var d = event.target.closest("[data-delete]");
    if (d) {
      deleting = d.getAttribute("data-delete");
      var y = find(deleting);
      if (!y) return;
      K.open("delete-announcement-dialog").querySelector("#delete-announcement-title").textContent = "Delete “" + y.titleEn + "”?";
    }
  });

  form.addEventListener("submit", function (event) {
    event.preventDefault();
    if (!form.reportValidity()) return;
    var v = {
      titleEn: form.querySelector("#an-title-en").value.trim(), titleAr: form.querySelector("#an-title-ar").value.trim(),
      bodyEn: form.querySelector("#an-body-en").value.trim(), bodyAr: form.querySelector("#an-body-ar").value.trim(),
      published: form.querySelector("input[type=checkbox]").checked, id: editing || ""
    };
    var btn = form.querySelector('[type="submit"]');
    if (btn) btn.disabled = true;
    API.post("announcements/save", v).then(function (r) {
      if (btn) btn.disabled = false;
      if (!r.ok) { K.toast(r.data.error.message); return; }
      items = r.data.announcements;
      dialog.close();
      render();
      K.toast(!r.data.created ? "Announcement saved." : v.published ? "Announcement published." : "Saved as a draft.");
    });
  });

  document.querySelector("[data-delete-confirm]").addEventListener("click", function () {
    var id = deleting;
    K.close("delete-announcement-dialog");
    if (!id) return;
    API.post("announcements/delete", { id: id }).then(function (r) {
      if (!r.ok) { K.toast(r.data.error.message); load(); return; }
      items = r.data.announcements;
      render();
      K.toast("Announcement deleted.");
    });
  });

  function load() {
    return API.get("announcements/list").then(function (r) {
      if (!r.ok) { K.toast(r.data.error.message); return; }
      items = r.data.announcements;
      render();
    });
  }
  load();
})();
