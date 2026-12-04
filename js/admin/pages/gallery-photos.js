/** Gallery photos — filters, bulk assign/unassign/category, bulk upload, delete (phase 1: test database).
 *  Uploads are simulated: each chosen file becomes a photo record with a placeholder image. */
(function () {
  "use strict";
  var DB = window.KUND_DB, K = window.KUND_KIT;
  if (!DB || !K) return;

  var root = document.documentElement.getAttribute("data-root") || "./";
  var q = K.param("q").toLowerCase(), albumF = K.param("album"), catF = K.param("category");
  var filters = document.querySelector("form.toolbar");
  var selected = {};
  var deleting = null;

  function albums() { return DB.all("albums").sort(function (a, b) { return b.year - a.year; }); }
  function cats() { return DB.all("categories"); }
  function albumName(id) { var a = DB.get("albums", id); return a ? a.nameEn : ""; }
  function catName(id) { var c = DB.get("categories", id); return c ? c.nameEn : ""; }
  function options(list, nameKey) { return list.map(function (x) { return '<option value="' + K.esc(x.id) + '">' + K.esc(x[nameKey]) + "</option>"; }).join(""); }

  // Fill every album / category picker from the database
  function fillPickers() {
    filters.querySelector("[name=album]").innerHTML = '<option value="">All albums</option>' + options(albums(), "nameEn") + '<option value="none">Unassigned (no album)</option>';
    filters.querySelector("[name=category]").innerHTML = '<option value="">All categories</option>' + options(cats(), "nameEn") + '<option value="none">No category</option>';
    filters.querySelector("[name=q]").value = K.param("q");
    filters.querySelector("[name=album]").value = albumF;
    filters.querySelector("[name=category]").value = catF;
    document.getElementById("assign-album").innerHTML = '<option value="">Choose an album…</option>' + options(albums(), "nameEn");
    document.getElementById("setcat").innerHTML = '<option value="">Choose a category…</option>' + options(cats(), "nameEn");
    document.getElementById("bu-album").innerHTML = '<option value="">No album (unassigned)</option>' + options(albums(), "nameEn");
    document.getElementById("bu-category").innerHTML = '<option value="">Choose a category…</option>' + options(cats(), "nameEn");
  }

  function render() {
    var all = DB.all("photos");
    var noAlbum = all.filter(function (p) { return !p.album; }).length, noCat = all.filter(function (p) { return !p.category; }).length;
    var a1 = document.querySelector("[data-no-album-alert]"), a2 = document.querySelector("[data-no-category-alert]");
    a1.hidden = !noAlbum; a1.querySelector(".alert__title").innerHTML = K.count("Photos not in any album:", noAlbum);
    a2.hidden = !noCat; a2.querySelector(".alert__title").innerHTML = K.count("Photos with no category:", noCat);

    var rows = all.filter(function (p) {
      if (albumF === "none" ? p.album : albumF && p.album !== albumF) return false;
      if (catF === "none" ? p.category : catF && p.category !== catF) return false;
      return !q || (p.title + " " + p.caption).toLowerCase().indexOf(q) !== -1;
    }).sort(function (a, b) { return ((b.touched || 0) - (a.touched || 0)) || (a.uploaded < b.uploaded ? 1 : -1); });

    document.querySelector("table tbody").innerHTML = rows.length ? rows.map(function (p) {
      var album = p.album ? K.esc(albumName(p.album)) : '<span class="badge badge--outline">Unassigned</span>';
      var cat = p.category ? '<span class="badge">' + K.esc(catName(p.category)) + "</span>" : '<span class="badge badge--warn">Category deleted</span>';
      var actions = p.category
        ? '<a class="btn btn--ghost btn--sm" href="gallery-photo-editor.html?id=' + p.id + '">Edit</a><button class="btn btn--ghost btn--sm" type="button" data-delete="' + p.id + '">Delete</button>'
        : '<a class="btn btn--outline btn--sm" href="gallery-photo-editor.html?id=' + p.id + '">Assign category</a>';
      return '<tr><td><input type="checkbox" data-pick="' + p.id + '"' + (selected[p.id] ? " checked" : "") + ' aria-label="Select ' + K.esc(p.title) + '"></td>' +
        '<td><div class="cell-main"><span class="' + K.ph(p.ph) + '" style="width:64px;aspect-ratio:4/3;border-radius:8px;flex:none" aria-hidden="true"></span><span><strong>' +
        K.esc(p.title) + "</strong><small>" + K.esc(p.size || "") + "</small></span></div></td><td>" + album + "</td><td>" + cat + '</td><td class="small">' +
        K.esc(K.when(p.uploaded, true).split(",")[0]) + '</td><td class="actions">' + actions + "</td></tr>";
    }).join("") : '<tr><td colspan="6" class="muted" style="text-align:center;padding:var(--s-6)">No photos match.</td></tr>';
    document.querySelector(".pagination").innerHTML = K.count("Photos shown:", rows.length + " / " + all.length);
    // Drop selections that are no longer visible
    Object.keys(selected).forEach(function (id) { if (!rows.some(function (p) { return p.id === id; })) delete selected[id]; });
    updateBulk(rows);
  }

  function picked() { return Object.keys(selected); }
  function plural(n) { return n + (n === 1 ? " photo" : " photos"); }
  function updateBulk(rows) {
    var n = picked().length;
    document.querySelector(".bulk-bar__count").innerHTML = n ? K.count("Photos selected:", n) : "<span>Select photos to organise them</span>";
    document.querySelectorAll(".bulk-bar button").forEach(function (b) { b.disabled = !n; });
    var all = document.querySelector("thead input[type=checkbox]");
    all.checked = !!rows && rows.length > 0 && n === rows.length;
  }

  document.addEventListener("change", function (event) {
    var box = event.target.closest("[data-pick]");
    if (box) {
      if (box.checked) selected[box.getAttribute("data-pick")] = true; else delete selected[box.getAttribute("data-pick")];
      updateBulk(document.querySelectorAll("[data-pick]"));
      return;
    }
    if (event.target.matches("thead input[type=checkbox]")) {
      document.querySelectorAll("[data-pick]").forEach(function (b) {
        b.checked = event.target.checked;
        if (b.checked) selected[b.getAttribute("data-pick")] = true; else delete selected[b.getAttribute("data-pick")];
      });
      updateBulk(document.querySelectorAll("[data-pick]"));
    }
  });

  // Bulk dialogs show how many photos they affect
  document.addEventListener("click", function (event) {
    var o = event.target.closest(".bulk-bar [data-dialog-open]");
    if (o) {
      var n = '<span class="tabular">(' + picked().length + ")</span>";
      document.getElementById("assign-title").innerHTML = "<span>Assign the selected photos to an album</span> " + n;
      document.getElementById("unassign-title").innerHTML = "<span>Remove the selected photos from their album?</span> " + n;
      document.getElementById("setcat-title").innerHTML = "<span>Set the category of the selected photos</span> " + n;
    }
    var d = event.target.closest("[data-delete]");
    if (d) {
      deleting = d.getAttribute("data-delete");
      K.open("delete-photo-dialog").querySelector("#delete-photo-title").innerHTML = "<span>Delete this photo?</span> “" + K.esc(DB.get("photos", deleting).title) + "”";
    }
  });

  // message goes to the activity log; toast is the (translatable) message shown to the user
  function bulk(changes, action, message, toast) {
    var ids = picked();
    ids.forEach(function (id) { DB.update("photos", id, changes); });
    DB.log(action, plural(ids.length), message);
    selected = {};
    render();
    K.toast(toast, ids.length);
  }
  document.querySelector("#assign-album-dialog form").addEventListener("submit", function (event) {
    event.preventDefault();
    var album = document.getElementById("assign-album").value;
    if (!album) return;
    K.close("assign-album-dialog");
    bulk({ album: album }, "photos.assigned", plural(picked().length) + " moved to “" + albumName(album) + "”.", "Photos moved to the album:");
  });
  document.querySelector("[data-unassign-confirm]").addEventListener("click", function () {
    K.close("unassign-album-dialog");
    bulk({ album: null }, "photos.unassigned", plural(picked().length) + (picked().length === 1 ? " is" : " are") + " now unassigned.", "Photos now unassigned:");
  });
  document.querySelector("#set-category-dialog form").addEventListener("submit", function (event) {
    event.preventDefault();
    var cat = document.getElementById("setcat").value;
    if (!cat) return;
    K.close("set-category-dialog");
    bulk({ category: cat, deletedCategory: null }, "photos.category_set", plural(picked().length) + " set to “" + catName(cat) + "”.", "Category set. Photos changed:");
  });

  // Bulk upload (simulated): one photo record per chosen file
  var upload = document.querySelector("#bulk-upload-dialog form");
  var fileInput = document.getElementById("bu-files");
  fileInput.addEventListener("change", function () {
    var label = upload.querySelector(".dropzone strong");
    label.textContent = fileInput.files.length ? fileInput.files.length + (fileInput.files.length === 1 ? " file chosen" : " files chosen") : "Drop photos here or choose files";
  });
  upload.addEventListener("submit", function (event) {
    event.preventDefault();
    if (!upload.reportValidity()) return;
    var files = Array.prototype.slice.call(fileInput.files || []);
    if (!files.length) { K.toast("Choose at least one photo to upload."); return; }
    var tooBig = files.filter(function (f) { return f.size > 4 * 1024 * 1024; });
    var ok = files.filter(function (f) { return f.size <= 4 * 1024 * 1024 && /image\/(jpeg|png|webp)/.test(f.type); });
    var album = document.getElementById("bu-album").value || null, cat = document.getElementById("bu-category").value;
    ok.forEach(function (f, i) {
      DB.insert("photos", {
        id: DB.nextId("photos", "P-"), title: f.name.replace(/\.[^.]+$/, "").replace(/[_-]+/g, " "), caption: "", album: album, category: cat,
        ph: (i % 6) + 1, size: Math.round(f.size / 1024) + " KB · " + (f.type.split("/")[1] || "").toUpperCase().replace("JPEG", "JPG"), uploaded: DB.now(), by: DB.actor
      });
    });
    if (ok.length) DB.log("photos.uploaded", ok.length + " photos", (album ? albumName(album) : "Unassigned") + " · " + catName(cat));
    K.close("bulk-upload-dialog");
    upload.reset();
    upload.querySelector(".dropzone strong").textContent = "Drop photos here or choose files";
    render();
    K.toast("Photos uploaded:", ok.length);
    if (tooBig.length) K.toast("Skipped (over 4 MB):", tooBig.length);
    if (files.length - ok.length - tooBig.length > 0) K.toast("Some files were not JPG, PNG or WebP.");
  });

  document.querySelector("[data-delete-confirm]").addEventListener("click", function () {
    var p = DB.get("photos", deleting);
    K.close("delete-photo-dialog");
    if (!p) return;
    DB.remove("photos", p.id);
    DB.log("photo.deleted", p.id, p.title);
    delete selected[p.id];
    render();
    K.toast("Photo deleted.");
  });

  fillPickers();
  render();
})();
