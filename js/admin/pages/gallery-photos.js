/**
 * Gallery photos — filters, bulk assign/unassign/category, bulk upload, delete. Saved on the
 * server (Gallery library): GET /api/gallery/library, POST /api/photos/upload (files),
 * /api/photos/bulk, /api/photos/delete. Thumbnails come from /api/media/photo.
 * Uploads: JPG, PNG or WebP up to 4 MB each; the server checks each file, turns it upright,
 * resizes it and removes hidden data (location, camera). One refused file stops the upload.
 */
(function () {
  "use strict";
  var K = window.KUND_KIT, API = window.KUND_API;
  if (!K || !API) return;

  var q = K.param("q").toLowerCase(), albumF = K.param("album"), catF = K.param("category");
  var filters = document.querySelector("form.toolbar");
  var tbody = document.querySelector("table tbody");
  var selected = {};
  var deleting = null;
  var data = { photos: [], albums: [], categories: [] };

  function find(list, id) { return list.filter(function (x) { return x.id === id; })[0] || null; }
  function albumName(id) { var a = find(data.albums, id); return a ? a.nameEn : ""; }
  function catName(id) { var c = find(data.categories, id); return c ? c.nameEn : ""; }
  function options(list) { return list.map(function (x) { return '<option value="' + K.esc(x.id) + '">' + K.esc(x.nameEn) + "</option>"; }).join(""); }
  function emptyRow(text) { return '<tr><td colspan="6" class="muted" style="text-align:center;padding:var(--s-6)">' + K.esc(text) + "</td></tr>"; }

  // Fill every album / category picker
  function fillPickers() {
    filters.querySelector("[name=album]").innerHTML = '<option value="">All albums</option>' + options(data.albums) + '<option value="none">Unassigned (no album)</option>';
    filters.querySelector("[name=category]").innerHTML = '<option value="">All categories</option>' + options(data.categories) + '<option value="none">No category</option>';
    filters.querySelector("[name=q]").value = K.param("q");
    filters.querySelector("[name=album]").value = albumF;
    filters.querySelector("[name=category]").value = catF;
    document.getElementById("assign-album").innerHTML = '<option value="">Choose an album…</option>' + options(data.albums);
    document.getElementById("setcat").innerHTML = '<option value="">Choose a category…</option>' + options(data.categories);
    document.getElementById("bu-album").innerHTML = '<option value="">No album (unassigned)</option>' + options(data.albums);
    document.getElementById("bu-category").innerHTML = '<option value="">Choose a category…</option>' + options(data.categories);
  }

  function render() {
    var all = data.photos;
    var noAlbum = all.filter(function (p) { return !p.album; }).length, noCat = all.filter(function (p) { return !p.category; }).length;
    var a1 = document.querySelector("[data-no-album-alert]"), a2 = document.querySelector("[data-no-category-alert]");
    a1.hidden = !noAlbum; a1.querySelector(".alert__title").innerHTML = K.count("Photos not in any album:", noAlbum);
    a2.hidden = !noCat; a2.querySelector(".alert__title").innerHTML = K.count("Photos with no category:", noCat);

    var rows = all.filter(function (p) {
      if (albumF === "none" ? p.album : albumF && p.album !== albumF) return false;
      if (catF === "none" ? p.category : catF && p.category !== catF) return false;
      return !q || (p.title + " " + p.caption).toLowerCase().indexOf(q) !== -1;
    });

    tbody.innerHTML = rows.length ? rows.map(function (p) {
      var album = p.album ? K.esc(albumName(p.album)) : '<span class="badge badge--outline">Unassigned</span>';
      var cat = p.category ? '<span class="badge">' + K.esc(catName(p.category)) + "</span>" : '<span class="badge badge--warn">Category deleted</span>';
      var edit = "gallery-photo-editor.html?id=" + encodeURIComponent(p.id);
      var actions = p.category
        ? '<a class="btn btn--ghost btn--sm" href="' + edit + '">Edit</a><button class="btn btn--ghost btn--sm" type="button" data-delete="' + K.esc(p.id) + '">Delete</button>'
        : '<a class="btn btn--outline btn--sm" href="' + edit + '">Assign category</a>';
      return '<tr><td><input type="checkbox" data-pick="' + K.esc(p.id) + '"' + (selected[p.id] ? " checked" : "") + ' aria-label="Select ' + K.esc(p.title) + '"></td>' +
        '<td><div class="cell-main"><img src="' + K.esc(API.media("photo", p.id, true)) + '" alt="" loading="lazy" style="width:64px;aspect-ratio:4/3;object-fit:cover;border-radius:8px;flex:none"><span><strong>' +
        K.esc(p.title) + "</strong><small>" + K.esc(p.size || "") + "</small></span></div></td><td>" + album + "</td><td>" + cat + '</td><td class="small">' +
        K.esc(K.when(p.uploaded, true).split(",")[0]) + '</td><td class="actions">' + actions + "</td></tr>";
    }).join("") : emptyRow(all.length ? "No photos match." : "No photos yet.");
    document.querySelector(".pagination").innerHTML = K.count("Photos shown:", rows.length + " / " + all.length);
    // Drop selections that are no longer visible
    Object.keys(selected).forEach(function (id) { if (!rows.some(function (p) { return p.id === id; })) delete selected[id]; });
    updateBulk(rows);
  }

  function load() {
    return API.get("gallery/library").then(function (r) {
      if (!r.ok) { tbody.innerHTML = emptyRow(r.data.error.message); return; }
      data = r.data;
      fillPickers();
      render();
    });
  }

  function picked() { return Object.keys(selected); }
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
      var p = find(data.photos, deleting);
      K.open("delete-photo-dialog").querySelector("#delete-photo-title").innerHTML = "<span>Delete this photo?</span> “" + K.esc(p ? p.title : "") + "”";
    }
  });

  // One request for every selected photo (saved together)
  function bulk(body, dialogId, toast) {
    var ids = picked();
    body.ids = ids;
    K.close(dialogId);
    API.post("photos/bulk", body).then(function (r) {
      if (!r.ok) { K.toast(r.data.error.message); return; }
      data.photos = r.data.photos;
      selected = {};
      load();
      K.toast(toast, r.data.changed);
    });
  }
  document.querySelector("#assign-album-dialog form").addEventListener("submit", function (event) {
    event.preventDefault();
    var album = document.getElementById("assign-album").value;
    if (album) bulk({ action: "assign", album: album }, "assign-album-dialog", "Photos moved to the album:");
  });
  document.querySelector("[data-unassign-confirm]").addEventListener("click", function () {
    bulk({ action: "unassign" }, "unassign-album-dialog", "Photos now unassigned:");
  });
  document.querySelector("#set-category-dialog form").addEventListener("submit", function (event) {
    event.preventDefault();
    var cat = document.getElementById("setcat").value;
    if (cat) bulk({ action: "category", category: cat }, "set-category-dialog", "Category set. Photos changed:");
  });

  // Bulk upload: the files go to the server, which checks and stores each one
  var upload = document.querySelector("#bulk-upload-dialog form");
  var fileInput = document.getElementById("bu-files");
  var uploadBtn = upload.querySelector('[type="submit"]');
  fileInput.addEventListener("change", function () {
    var label = upload.querySelector(".dropzone strong");
    label.textContent = fileInput.files.length ? fileInput.files.length + (fileInput.files.length === 1 ? " file chosen" : " files chosen") : "Drop photos here or choose files";
  });
  upload.addEventListener("submit", function (event) {
    event.preventDefault();
    if (!upload.reportValidity()) return;
    var files = Array.prototype.slice.call(fileInput.files || []);
    if (!files.length) { K.toast("Choose at least one photo to upload."); return; }
    if (files.length > 20) { K.toast("Upload at most 20 photos at a time."); return; }
    var tooBig = files.filter(function (f) { return f.size > 4 * 1024 * 1024 || !/image\/(jpeg|png|webp)/.test(f.type); });
    if (tooBig.length) { K.toast("The image must be JPG, PNG or WebP, up to 4 MB.", tooBig[0].name); return; }
    var form = new window.FormData();
    files.forEach(function (f) { form.append("files[]", f); });
    form.append("album", document.getElementById("bu-album").value);
    form.append("category", document.getElementById("bu-category").value);
    if (uploadBtn) { uploadBtn.disabled = true; uploadBtn.setAttribute("aria-busy", "true"); }
    API.post("photos/upload", form).then(function (r) {
      if (uploadBtn) { uploadBtn.disabled = false; uploadBtn.removeAttribute("aria-busy"); }
      if (!r.ok) { K.toast(r.data.error.message, r.data.error.detail); return; }
      K.close("bulk-upload-dialog");
      upload.reset();
      upload.querySelector(".dropzone strong").textContent = "Drop photos here or choose files";
      load();
      K.toast("Photos uploaded:", r.data.ids.length);
    });
  });

  document.querySelector("[data-delete-confirm]").addEventListener("click", function () {
    var id = deleting;
    K.close("delete-photo-dialog");
    if (!id) return;
    API.post("photos/delete", { id: id }).then(function (r) {
      if (!r.ok) { K.toast(r.data.error.message); load(); return; }
      delete selected[id];
      load();
      K.toast("Photo deleted.");
    });
  });

  tbody.innerHTML = emptyRow("Loading…");
  load();
})();
