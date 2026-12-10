/**
 * Photo editor — add or edit a gallery photo. Saved on the server (Gallery library):
 * GET /api/gallery/library, POST /api/photos/upload (a new photo) and /api/photos/save (edit,
 * optionally with a replacement image), POST /api/photos/delete.
 *
 * Business rules (category):
 *   new photo                      → Category AND image are required.
 *   existing photo with a category → Category is required.
 *   photo whose category was deleted ("orphan") → the editor says which category was removed,
 *     leaves Category EMPTY (no silent fallback) and lets the admin choose a new one. Saving
 *     without a category is allowed, so the photo can stay unassigned for now.
 * Album is always optional: "No album" = unassigned. The server checks the same rules.
 */
(function () {
  "use strict";
  var K = window.KUND_KIT, API = window.KUND_API;
  if (!K || !API) return;

  var $ = function (sel) { return document.querySelector(sel); };
  var form = $("#photo-editor");
  var id = K.param("id");
  var category = $("#ph-category"), album = $("#ph-album"), file = $("#ph-file");
  var photo = null, mode = "new";

  function setup(data) {
    photo = id ? data.photos.filter(function (p) { return p.id === id; })[0] || null : null;
    mode = !photo ? "new" : photo.category ? "edit" : "orphan";

    album.innerHTML = '<option value="">No album (unassigned)</option>' + data.albums
      .map(function (a) { return '<option value="' + K.esc(a.id) + '">' + K.esc(a.nameEn) + "</option>"; }).join("");
    category.innerHTML = '<option value="">Choose a category…</option>' + data.categories
      .map(function (c) { return '<option value="' + K.esc(c.id) + '">' + K.esc(c.nameEn) + "</option>"; }).join("");

    var TEXT = {
      new:    { title: "Add photo",  lede: "Upload a new official photo to the gallery.", submit: "Add photo" },
      edit:   { title: "Edit photo", lede: "Update the photo's details, album and category.", submit: "Save changes" },
      orphan: { title: "Edit photo", lede: "This photo needs a new category.", submit: "Save changes" }
    }[mode];
    $("[data-editor-title]").textContent = TEXT.title;
    $("[data-editor-crumb]").textContent = TEXT.title;
    $("[data-editor-lede]").textContent = TEXT.lede;
    $("[data-submit-label]").textContent = TEXT.submit;
    document.title = TEXT.title + " · Gallery · Staff · KU National Day";

    if (id && !photo) K.toast("That photo no longer exists — you can add a new one.");

    var preview = $("[data-image-preview]");
    if (mode === "new") {
      $("#ph-title").value = ""; $("#ph-caption").value = "";
      album.value = K.param("album") || ""; category.value = "";
      category.required = true; file.required = true;
      preview.hidden = true;
      $("[data-file-meta]").hidden = true;
      $("[data-file-label]").textContent = "Choose an image";
      $("[data-delete-photo]").hidden = true;
      $("[data-category-hint]").textContent = "Required for every new photo.";
    } else {
      $("#ph-title").value = photo.title;
      $("#ph-caption").value = photo.caption || "";
      album.value = photo.album || "";
      category.value = photo.category || "";
      // The current image (the server sends it; unassigned photos only to staff)
      var img = document.createElement("img");
      img.src = API.media("photo", photo.id);
      img.alt = photo.title;
      img.style.cssText = "width:100%;aspect-ratio:4/3;object-fit:cover;border-radius:12px;display:block";
      preview.className = "";
      preview.removeAttribute("style");
      preview.replaceChildren(img);
      $("[data-file-meta]").innerHTML = "<dt>Uploaded</dt><dd>" + K.esc(K.when(photo.uploaded, true).split(",")[0]) + (photo.by ? " · " + K.esc(photo.by) : "") +
        "</dd><dt>Size</dt><dd>" + K.esc(photo.size || "—") + "</dd>";
    }

    if (mode === "orphan") {
      // No fallback: the category stays empty until the admin chooses one
      var alert = $("[data-orphan-alert]");
      alert.hidden = false;
      alert.querySelector("p:not(.alert__title)").innerHTML = "Its previous category, <strong>“" + K.esc(photo.deletedCategory || "unknown") + "”</strong>, was deleted" +
        (photo.deletedAt ? " on " + K.esc(K.when(photo.deletedAt, true).split(",")[0]) : "") +
        ". The photo was kept without a category. Choose a new category below — nothing was assigned automatically.";
      category.required = false;
      $("[data-category-req]").hidden = true;
      $("[data-category-opt]").hidden = false;
      $("[data-category-hint]").textContent = "Pick a new category, or leave it empty for now.";
    }
  }

  file.addEventListener("change", function () {
    $("[data-file-label]").textContent = file.files.length ? file.files[0].name : (mode === "new" ? "Choose an image" : "Replace image");
  });

  var submitBtn = form.querySelector('[type="submit"]');
  form.addEventListener("submit", function (event) {
    event.preventDefault();
    if (!form.reportValidity()) return;
    var f = file.files && file.files[0];
    if (f && (f.size > 4 * 1024 * 1024 || !/image\/(jpeg|png|webp)/.test(f.type))) { K.toast("The image must be JPG, PNG or WebP, up to 4 MB."); return; }
    var body = new window.FormData();
    body.append("title", $("#ph-title").value.trim());
    body.append("caption", $("#ph-caption").value.trim());
    body.append("album", album.value);
    body.append("category", category.value);
    if (mode === "new") body.append("files[]", f);
    else { body.append("id", photo.id); if (f) body.append("file", f); }
    if (submitBtn) { submitBtn.disabled = true; submitBtn.setAttribute("aria-busy", "true"); }
    API.post(mode === "new" ? "photos/upload" : "photos/save", body).then(function (r) {
      if (submitBtn) { submitBtn.disabled = false; submitBtn.removeAttribute("aria-busy"); }
      if (!r.ok) { K.toast(r.data.error.message, r.data.error.detail); return; }
      window.location.href = "gallery-photos.html";
    });
  });

  document.querySelector("[data-delete-confirm]").addEventListener("click", function () {
    if (!photo) return;
    API.post("photos/delete", { id: photo.id }).then(function (r) {
      if (!r.ok) { K.toast(r.data.error.message); return; }
      window.location.href = "gallery-photos.html";
    });
  });

  // Not ready to save until the server says whether this is a new photo or an existing one
  if (submitBtn) submitBtn.disabled = true;
  API.get("gallery/library").then(function (r) {
    if (!r.ok) { K.toast(r.data.error.message); return; }
    setup(r.data);
    if (submitBtn) submitBtn.disabled = false;
  });
})();
