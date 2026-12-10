/**
 * Gallery albums — new, edit, delete. Saved on the server (Gallery library):
 * GET /api/gallery/library, POST /api/albums/save and /api/albums/delete.
 * Deleting an album keeps its photos in the library, unassigned (never moved, never deleted).
 */
(function () {
  "use strict";
  var K = window.KUND_KIT, API = window.KUND_API;
  if (!K || !API) return;

  var root = document.documentElement.getAttribute("data-root") || "./";
  var dialog = document.getElementById("album-dialog");
  var form = dialog.querySelector("form");
  var editing = null, deleting = null;
  var data = { photos: [], albums: [], categories: [] };
  var ICON = '<svg class="icon" aria-hidden="true"><use href="' + root + 'assets/icons/icons.svg#image"/></svg>';

  function find(id) { return data.albums.filter(function (a) { return a.id === id; })[0] || null; }
  function photosIn(id) { return data.photos.filter(function (p) { return p.album === id; }); }

  function render() {
    var html = data.albums.map(function (a) {
      var photos = photosIn(a.id);
      var cover = a.cover.length
        ? '<div class="album-card__cover">' + a.cover.map(function (pid) { return '<img src="' + K.esc(API.media("photo", pid, true)) + '" alt="" loading="lazy" style="width:100%;height:100%;object-fit:cover">'; }).join("") + "</div>"
        : '<div class="album-card__cover album-card__cover--empty">' + ICON + "</div>";
      var meta = K.count("Year:", a.year) + " · <span>" + (a.themed ? "themed album" : "public") + "</span> · " +
        (a.photos ? K.count("Categories:", a.categories) : "<span>shown as “No photos yet”</span>");
      return '<article class="album-card">' + cover + '<div class="album-card__body"><h2 class="album-card__title">' + K.esc(a.nameEn) +
        ' <span class="badge">' + K.count("Photos:", photos.length) + "</span></h2>" +
        (a.nameAr ? '<p class="small muted" lang="ar" dir="rtl">' + K.esc(a.nameAr) + "</p>" : "") + '<p class="small muted">' + meta + "</p></div>" +
        '<div class="album-card__footer"><a class="btn btn--outline btn--sm" href="gallery-photos.html?album=' + encodeURIComponent(a.id) + '">Open photos</a>' +
        '<button class="btn btn--ghost btn--sm" type="button" data-dialog-open="album-dialog" data-edit="' + K.esc(a.id) + '">Edit</button>' +
        '<button class="btn btn--danger btn--sm" type="button" data-delete="' + K.esc(a.id) + '" style="margin-inline-start:auto">Delete</button></div></article>';
    }).join("");
    var loose = data.photos.filter(function (p) { return !p.album; }).length;
    html += '<article class="album-card album-card--unassigned"><div class="album-card__cover album-card__cover--empty" style="background:transparent">' + ICON + "</div>" +
      '<div class="album-card__body"><h2 class="album-card__title">Unassigned photos <span class="badge' + (loose ? " badge--warn" : "") + '">' + K.count("Photos:", loose) + "</span></h2>" +
      '<p class="small muted">Photos without an album — for example after their album was deleted. Not shown on the public gallery until assigned.</p></div>' +
      '<div class="album-card__footer"><a class="btn btn--outline btn--sm" href="gallery-photos.html?album=none">Assign to an album</a></div></article>';
    document.querySelector("[data-albums]").innerHTML = html;
  }

  function load() {
    return API.get("gallery/library").then(function (r) {
      if (!r.ok) { K.toast(r.data.error.message); return; }
      data = r.data;
      render();
    });
  }

  document.addEventListener("click", function (event) {
    var opener = event.target.closest('[data-dialog-open="album-dialog"]');
    if (opener) {
      editing = opener.getAttribute("data-edit");
      var a = editing ? find(editing) : null;
      form.reset();
      dialog.querySelector("#album-title").textContent = a ? "Edit album" : "New album";
      form.querySelector("#al-name-en").value = a ? a.nameEn : "";
      form.querySelector("#al-name-ar").value = a ? a.nameAr : "";
      form.querySelector("#al-year").value = a ? a.year : new Date().getFullYear();
      return;
    }
    var d = event.target.closest("[data-delete]");
    if (!d) return;
    deleting = d.getAttribute("data-delete");
    var x = find(deleting), photos = photosIn(deleting);
    if (!x) return;
    if (!photos.length) {
      K.open("delete-empty-album-dialog").querySelector("#delete-empty-title").textContent = "Delete the album “" + x.nameEn + "”?";
      return;
    }
    var dlg = K.open("delete-album-dialog");
    dlg.querySelector("#delete-album-title").innerHTML = "<span>Delete this album?</span> “" + K.esc(x.nameEn) + "”";
    var items = dlg.querySelectorAll(".consequences li span");
    items[0].innerHTML = "<strong>Deleted:</strong> <span>the album</span> “" + K.esc(x.nameEn) + "”.";
    items[1].innerHTML = "<strong>Kept:</strong> " + K.count("its photos:", photos.length) + " — " +
      K.esc(photos.slice(0, 4).map(function (p) { return p.title; }).join(", ")) + (photos.length > 4 ? "…" : "") + ".";
    var confirm = dlg.querySelector("#confirm-album");
    confirm.value = ""; confirm.placeholder = x.nameEn;
  });

  var saveBtn = form.querySelector('[type="submit"]');
  form.addEventListener("submit", function (event) {
    event.preventDefault();
    if (!form.reportValidity()) return;
    var body = { id: editing || "", nameEn: form.querySelector("#al-name-en").value.trim(), nameAr: form.querySelector("#al-name-ar").value.trim(), year: parseInt(form.querySelector("#al-year").value, 10) };
    if (saveBtn) saveBtn.disabled = true;
    API.post("albums/save", body).then(function (r) {
      if (saveBtn) saveBtn.disabled = false;
      if (!r.ok) { K.toast(r.data.error.message); return; }
      dialog.close();
      load();
      K.toast(r.data.created ? "Album created." : "Album saved.");
    });
  });

  // Delete only the album: its photos stay in the library, unassigned (never moved elsewhere)
  function removeAlbum(dialogId) {
    var id = deleting;
    K.close(dialogId);
    if (!id) return;
    API.post("albums/delete", { id: id }).then(function (r) {
      if (!r.ok) { K.toast(r.data.error.message); load(); return; }
      var n = r.data.unassigned;
      load();
      K.toast(n ? "Album deleted. Its photos are now unassigned:" : "Album deleted.", n ? n : null);
    });
  }
  document.querySelector("[data-delete-album-confirm]").addEventListener("click", function () {
    var a = find(deleting);
    if (a && document.getElementById("confirm-album").value.trim() !== a.nameEn) {
      K.toast("Type the album name exactly to confirm."); return;
    }
    removeAlbum("delete-album-dialog");
  });
  document.querySelector("[data-delete-empty-confirm]").addEventListener("click", function () { removeAlbum("delete-empty-album-dialog"); });

  load();
})();
