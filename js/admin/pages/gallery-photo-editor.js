/**
 * Photo editor — add or edit a gallery photo (phase 1: test database; the image is simulated).
 *
 * Business rules (category):
 *   new photo                      → Category AND image are required.
 *   existing photo with a category → Category is required.
 *   photo whose category was deleted ("orphan") → the editor says which category was removed,
 *     leaves Category EMPTY (no silent fallback) and lets the admin choose a new one. Saving
 *     without a category is allowed, so the photo can stay unassigned for now.
 * Album is always optional: "No album" = unassigned.
 */
(function () {
  "use strict";
  var DB = window.KUND_DB, K = window.KUND_KIT;
  if (!DB || !K) return;

  var $ = function (sel) { return document.querySelector(sel); };
  var form = $("#photo-editor");
  var id = K.param("id");
  var photo = id ? DB.get("photos", id) : null;
  var mode = !photo ? "new" : photo.category ? "edit" : "orphan";
  var category = $("#ph-category"), album = $("#ph-album"), file = $("#ph-file");

  // Pickers from the database
  album.innerHTML = '<option value="">No album (unassigned)</option>' + DB.all("albums").sort(function (a, b) { return b.year - a.year; })
    .map(function (a) { return '<option value="' + K.esc(a.id) + '">' + K.esc(a.nameEn) + "</option>"; }).join("");
  category.innerHTML = '<option value="">Choose a category…</option>' + DB.all("categories")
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

  if (mode === "new") {
    $("#ph-title").value = ""; $("#ph-caption").value = "";
    album.value = K.param("album") || ""; category.value = "";
    category.required = true; file.required = true;
    $("[data-image-preview]").hidden = true;
    $("[data-file-meta]").hidden = true;
    $("[data-file-label]").textContent = "Choose an image";
    $("[data-delete-photo]").hidden = true;
    $("[data-category-hint]").textContent = "Required for every new photo.";
  } else {
    $("#ph-title").value = photo.title;
    $("#ph-caption").value = photo.caption || "";
    album.value = photo.album || "";
    category.value = photo.category || "";
    $("[data-image-preview]").className = K.ph(photo.ph);
    $("[data-image-preview]").setAttribute("style", "aspect-ratio:4/3;border-radius:12px");
    $("[data-file-meta]").innerHTML = "<dt>Uploaded</dt><dd>" + K.esc(K.when(photo.uploaded, true).split(",")[0]) + " by " + K.esc(photo.by || "") +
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

  file.addEventListener("change", function () {
    $("[data-file-label]").textContent = file.files.length ? file.files[0].name : (mode === "new" ? "Choose an image" : "Replace image");
  });

  form.addEventListener("submit", function (event) {
    event.preventDefault();
    if (!form.reportValidity()) return;
    var f = file.files && file.files[0];
    if (f && (f.size > 4 * 1024 * 1024 || !/image\/(jpeg|png|webp)/.test(f.type))) { K.toast("The image must be JPG, PNG or WebP, up to 4 MB."); return; }
    var v = { title: $("#ph-title").value.trim(), caption: $("#ph-caption").value.trim(), album: album.value || null, category: category.value || null };
    if (v.category) { v.deletedCategory = null; v.deletedAt = null; }
    if (f) { v.size = Math.round(f.size / 1024) + " KB · " + (f.type.split("/")[1] || "").toUpperCase().replace("JPEG", "JPG"); v.uploaded = DB.now(); v.by = DB.actor; }
    if (mode === "new") {
      v.id = DB.nextId("photos", "P-"); v.ph = 1 + (parseInt(v.id.slice(2), 10) % 6);
      DB.insert("photos", v);
      DB.log("photo.created", v.id, v.title);
    } else {
      DB.update("photos", photo.id, v);
      DB.log("photo.updated", photo.id, v.title + (mode === "orphan" && v.category ? " · new category chosen" : ""));
    }
    window.location.href = "gallery-photos.html";
  });

  document.querySelector("[data-delete-confirm]").addEventListener("click", function () {
    if (!photo) return;
    DB.remove("photos", photo.id);
    DB.log("photo.deleted", photo.id, photo.title);
    window.location.href = "gallery-photos.html";
  });
})();
