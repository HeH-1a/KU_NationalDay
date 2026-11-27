/**
 * photo-editor.js — switches the photo editor between its three states.
 *
 * Business rule (category handling):
 *   new    → Category is REQUIRED (and so is the image file).
 *   edit   → Category is required for a photo that still has one.
 *   orphan → The photo's category was deleted. The editor shows which category
 *            was removed, leaves Category EMPTY (no silent fallback) and lets
 *            the admin pick a new one. Saving without a category is allowed so
 *            the photo can temporarily exist unassigned.
 */
(function () {
  "use strict";

  var form = document.getElementById("photo-editor");
  if (!form) return;

  var mode = new URLSearchParams(location.search).get("mode") || "edit";
  if (["new", "edit", "orphan"].indexOf(mode) === -1) mode = "edit";

  var $ = function (sel) { return document.querySelector(sel); };
  var category = $("#ph-category");
  var file = $("#ph-file");

  var TEXT = {
    new:    { title: "Add photo",  crumb: "Add photo",  lede: "Upload a new official photo to the gallery.", submit: "Add photo" },
    edit:   { title: "Edit photo", crumb: "Edit photo", lede: "Update the photo's details, album and category.", submit: "Save changes" },
    orphan: { title: "Edit photo", crumb: "Edit photo", lede: "This photo needs a new category.", submit: "Save changes" }
  }[mode];

  $("[data-editor-title]").textContent = TEXT.title;
  $("[data-editor-crumb]").textContent = TEXT.crumb;
  $("[data-editor-lede]").textContent = TEXT.lede;
  $("[data-submit-label]").textContent = TEXT.submit;
  document.title = TEXT.title + " · Gallery · Staff · KU National Day";

  document.querySelectorAll("[data-mode-link]").forEach(function (link) {
    var active = link.getAttribute("data-mode-link") === mode;
    link.classList.toggle("is-active", active);
    if (active) link.setAttribute("aria-current", "true");
  });

  if (mode === "new") {
    // Empty form; category and image are mandatory
    $("#ph-title").value = "";
    $("#ph-caption").value = "";
    category.value = "";
    category.required = true;
    file.required = true;
    $("[data-image-preview]").hidden = true;
    $("[data-file-meta]").hidden = true;
    $("[data-file-label]").textContent = "Choose an image";
    $("[data-delete-photo]").hidden = true;
    $("[data-category-hint]").textContent = "Required for every new photo.";
  }

  if (mode === "orphan") {
    // No fallback: the category stays empty until the admin chooses one
    $("[data-orphan-alert]").hidden = false;
    category.value = "";
    category.required = false;
    category.setAttribute("aria-invalid", "true");
    category.querySelector("[data-placeholder]").textContent = "No category — choose a new one…";
    $("[data-category-req]").hidden = true;
    $("[data-category-opt]").hidden = false;
    $("[data-category-hint]").textContent =
      "The previous category “Night market” was deleted. You can save other changes now and choose a category later.";
    category.addEventListener("change", function () {
      category.setAttribute("aria-invalid", String(category.value === ""));
    });
  }

  if (mode === "edit") {
    $("[data-category-hint]").textContent = "Every photo that has a category must keep one.";
  }
})();
