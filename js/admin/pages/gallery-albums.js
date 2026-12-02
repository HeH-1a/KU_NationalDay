/** Gallery albums — new, edit, delete (photos become unassigned, never moved) (phase 1: test database). */
(function () {
  "use strict";
  var DB = window.KUND_DB, K = window.KUND_KIT;
  if (!DB || !K) return;

  var root = document.documentElement.getAttribute("data-root") || "./";
  var dialog = document.getElementById("album-dialog");
  var form = dialog.querySelector("form");
  var editing = null, deleting = null;
  var ICON = '<svg class="icon" aria-hidden="true"><use href="' + root + 'assets/icons/icons.svg#image"/></svg>';

  function photosIn(id) { return DB.all("photos").filter(function (p) { return p.album === id; }); }

  function render() {
    var albums = DB.all("albums").sort(function (a, b) { return b.year - a.year || (a.nameEn < b.nameEn ? -1 : 1); });
    var html = albums.map(function (a) {
      var photos = photosIn(a.id);
      var cats = [];
      photos.forEach(function (p) { if (p.category && cats.indexOf(p.category) === -1) cats.push(p.category); });
      var cover = photos.length
        ? '<div class="album-card__cover">' + photos.slice(0, 3).map(function (p) { return '<span class="' + K.ph(p.ph) + '"></span>'; }).join("") + "</div>"
        : '<div class="album-card__cover album-card__cover--empty">' + ICON + "</div>";
      var meta = "Year " + a.year + " · " + (a.themed ? "themed album" : "public") + " · " +
        (photos.length ? cats.length + (cats.length === 1 ? " category" : " categories") : 'shown as "No photos yet"');
      return '<article class="album-card">' + cover + '<div class="album-card__body"><h2 class="album-card__title">' + K.esc(a.nameEn) +
        ' <span class="badge">' + photos.length + (photos.length === 1 ? " photo" : " photos") + "</span></h2>" +
        (a.nameAr ? '<p class="small muted" lang="ar" dir="rtl">' + K.esc(a.nameAr) + "</p>" : "") + '<p class="small muted">' + meta + "</p></div>" +
        '<div class="album-card__footer"><a class="btn btn--outline btn--sm" href="gallery-photos.html?album=' + encodeURIComponent(a.id) + '">Open photos</a>' +
        '<button class="btn btn--ghost btn--sm" type="button" data-dialog-open="album-dialog" data-edit="' + a.id + '">Edit</button>' +
        '<button class="btn btn--danger btn--sm" type="button" data-delete="' + a.id + '" style="margin-inline-start:auto">Delete</button></div></article>';
    }).join("");
    var loose = DB.all("photos").filter(function (p) { return !p.album; }).length;
    html += '<article class="album-card album-card--unassigned"><div class="album-card__cover album-card__cover--empty" style="background:transparent">' + ICON + "</div>" +
      '<div class="album-card__body"><h2 class="album-card__title">Unassigned photos <span class="badge' + (loose ? " badge--warn" : "") + '">' + loose + (loose === 1 ? " photo" : " photos") + "</span></h2>" +
      '<p class="small muted">Photos without an album — for example after their album was deleted. Not shown on the public gallery until assigned.</p></div>' +
      '<div class="album-card__footer"><a class="btn btn--outline btn--sm" href="gallery-photos.html?album=none">Assign to an album</a></div></article>';
    document.querySelector("[data-albums]").innerHTML = html;
  }

  document.addEventListener("click", function (event) {
    var opener = event.target.closest('[data-dialog-open="album-dialog"]');
    if (opener) {
      editing = opener.getAttribute("data-edit");
      var a = editing ? DB.get("albums", editing) : null;
      form.reset();
      dialog.querySelector("#album-title").textContent = a ? "Edit album" : "New album";
      form.querySelector("#al-name-en").value = a ? a.nameEn : "";
      form.querySelector("#al-name-ar").value = a ? a.nameAr : "";
      form.querySelector("#al-year").value = a ? a.year : 2027;
      return;
    }
    var d = event.target.closest("[data-delete]");
    if (!d) return;
    deleting = d.getAttribute("data-delete");
    var x = DB.get("albums", deleting), photos = photosIn(deleting);
    if (!photos.length) {
      K.open("delete-empty-album-dialog").querySelector("#delete-empty-title").textContent = "Delete the album “" + x.nameEn + "”?";
      return;
    }
    var dlg = K.open("delete-album-dialog");
    dlg.querySelector("#delete-album-title").textContent = "Delete the album “" + x.nameEn + "”?";
    var items = dlg.querySelectorAll(".consequences li span");
    items[0].innerHTML = "<strong>Deleted:</strong> the album “" + K.esc(x.nameEn) + "”.";
    items[1].innerHTML = "<strong>Kept:</strong> its " + photos.length + (photos.length === 1 ? " photo" : " photos") + " — " +
      K.esc(photos.slice(0, 4).map(function (p) { return p.title; }).join(", ")) + (photos.length > 4 ? "…" : "") + ".";
    var confirm = dlg.querySelector("#confirm-album");
    confirm.value = ""; confirm.placeholder = x.nameEn;
  });

  form.addEventListener("submit", function (event) {
    event.preventDefault();
    if (!form.reportValidity()) return;
    var v = { nameEn: form.querySelector("#al-name-en").value.trim(), nameAr: form.querySelector("#al-name-ar").value.trim(), year: parseInt(form.querySelector("#al-year").value, 10) };
    if (DB.all("albums").some(function (a) { return a.nameEn.toLowerCase() === v.nameEn.toLowerCase() && a.id !== editing; })) { K.toast("An album with that name already exists."); return; }
    if (editing) {
      DB.update("albums", editing, v);
      DB.log("album.updated", editing, v.nameEn);
      K.toast("Album saved.");
    } else {
      var id = K.slug(v.nameEn);
      while (DB.get("albums", id)) id += "-2";
      v.id = id; v.themed = !/^National Day \d{4}$/i.test(v.nameEn);
      DB.insert("albums", v);
      DB.log("album.created", id, v.nameEn);
      K.toast("Album created.");
    }
    dialog.close();
    render();
  });

  // Delete only the album: its photos stay in the library, unassigned (never moved elsewhere)
  function removeAlbum(dialogId) {
    var a = DB.get("albums", deleting);
    if (!a) { K.close(dialogId); return; }
    var n = 0;
    DB.all("photos").forEach(function (p) { if (p.album === a.id) { DB.update("photos", p.id, { album: null }); n++; } });
    DB.remove("albums", a.id);
    DB.log("album.deleted", a.id, a.nameEn + (n ? " · " + n + " photo" + (n === 1 ? "" : "s") + " now unassigned" : " · empty"));
    K.close(dialogId);
    render();
    K.toast(n ? "Album deleted. " + n + (n === 1 ? " photo is" : " photos are") + " now unassigned." : "Album deleted.");
  }
  document.querySelector("[data-delete-album-confirm]").addEventListener("click", function () {
    var a = DB.get("albums", deleting);
    if (a && document.getElementById("confirm-album").value.trim() !== a.nameEn) {
      K.toast("Type the album name exactly to confirm."); return;
    }
    removeAlbum("delete-album-dialog");
  });
  document.querySelector("[data-delete-empty-confirm]").addEventListener("click", function () { removeAlbum("delete-empty-album-dialog"); });

  render();
})();
