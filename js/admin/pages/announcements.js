/** Announcements — new, edit, publish/draft, delete (phase 1: test database). */
(function () {
  "use strict";
  var DB = window.KUND_DB, K = window.KUND_KIT;
  if (!DB || !K) return;

  var dialog = document.getElementById("announcement-dialog");
  var form = dialog.querySelector("form");
  var editing = null, deleting = null;

  function render() {
    var list = DB.all("announcements").sort(function (a, b) {
      return ((b.touched || 0) - (a.touched || 0)) || (a.at < b.at ? 1 : -1);
    });
    document.querySelector("[data-announcements]").innerHTML = list.length ? list.map(function (n) {
      var sub = n.published ? K.when(n.at, true).split(",")[0] + " · " + K.esc(n.author) : "Draft · last edited " + K.when(n.at, true).split(",")[0];
      return '<article class="card"><div class="card__header"><div><h2 class="card__title">' + K.esc(n.titleEn) + "</h2>" +
        (n.titleAr ? '<p class="small muted" lang="ar" dir="rtl">' + K.esc(n.titleAr) + "</p>" : "") +
        '<p class="card__subtitle">' + sub + "</p></div>" +
        (n.published ? '<span class="badge badge--ok">Published</span>' : '<span class="badge">Draft</span>') + "</div>" +
        '<div class="card__body"><p class="muted">' + K.esc(n.bodyEn) + "</p></div>" +
        '<div class="card__footer"><button class="btn btn--ghost btn--sm" type="button" data-dialog-open="announcement-dialog" data-edit="' + n.id + '">Edit</button>' +
        '<button class="btn btn--ghost btn--sm" type="button" data-publish="' + n.id + '">' + (n.published ? "Move to draft" : "Publish") + "</button>" +
        '<button class="btn btn--danger btn--sm" type="button" data-delete="' + n.id + '">Delete</button></div></article>';
    }).join("") : '<div class="card"><div class="card__body muted">No announcements yet. Use “New announcement”.</div></div>';
  }

  document.addEventListener("click", function (event) {
    var opener = event.target.closest('[data-dialog-open="announcement-dialog"]');
    if (opener) {
      editing = opener.getAttribute("data-edit");
      var n = editing ? DB.get("announcements", editing) : null;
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
      var x = DB.get("announcements", p.getAttribute("data-publish"));
      DB.update("announcements", x.id, { published: !x.published, at: DB.now(), author: DB.actor });
      DB.log(x.published ? "announcement.unpublished" : "announcement.published", x.id, x.titleEn);
      render();
      K.toast(x.published ? "Moved to draft." : "Announcement published.");
      return;
    }
    var d = event.target.closest("[data-delete]");
    if (d) {
      deleting = d.getAttribute("data-delete");
      var y = DB.get("announcements", deleting);
      K.open("delete-announcement-dialog").querySelector("#delete-announcement-title").textContent = "Delete “" + y.titleEn + "”?";
    }
  });

  form.addEventListener("submit", function (event) {
    event.preventDefault();
    if (!form.reportValidity()) return;
    var v = {
      titleEn: form.querySelector("#an-title-en").value.trim(), titleAr: form.querySelector("#an-title-ar").value.trim(),
      bodyEn: form.querySelector("#an-body-en").value.trim(), bodyAr: form.querySelector("#an-body-ar").value.trim(),
      published: form.querySelector("input[type=checkbox]").checked, at: DB.now(), author: DB.actor
    };
    if (editing) {
      DB.update("announcements", editing, v);
      DB.log("announcement.updated", editing, v.titleEn);
      K.toast("Announcement saved.");
    } else {
      v.id = DB.nextId("announcements", "N-");
      DB.insert("announcements", v);
      DB.log("announcement.created", v.id, v.titleEn);
      K.toast(v.published ? "Announcement published." : "Saved as a draft.");
    }
    dialog.close();
    render();
  });

  document.querySelector("[data-delete-confirm]").addEventListener("click", function () {
    var n = DB.get("announcements", deleting);
    K.close("delete-announcement-dialog");
    if (!n) return;
    DB.remove("announcements", n.id);
    DB.log("announcement.deleted", n.id, n.titleEn);
    render();
    K.toast("Announcement deleted.");
  });

  render();
})();
