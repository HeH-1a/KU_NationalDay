/**
 * Gallery categories — add, edit, delete. Saved on the server (Gallery library):
 * GET /api/gallery/library, POST /api/categories/save and /api/categories/delete.
 * Deleting a category keeps its photos without a category (each remembers which one was
 * deleted, for the photo editor). Renaming one changes it on every photo at once.
 */
(function () {
  "use strict";
  var K = window.KUND_KIT, API = window.KUND_API;
  if (!K || !API) return;

  var dialog = document.getElementById("category-dialog");
  var form = dialog.querySelector("form");
  var tbody = document.querySelector("table tbody");
  var editing = null, deleting = null;
  var data = { photos: [], albums: [], categories: [] };

  function find(id) { return data.categories.filter(function (c) { return c.id === id; })[0] || null; }

  function render() {
    var cats = data.categories;
    document.querySelector("[data-category-count]").textContent = cats.length;
    tbody.innerHTML = cats.length ? cats.map(function (c) {
      return "<tr><td><strong>" + K.esc(c.nameEn) + "</strong></td>" + (c.nameAr ? '<td lang="ar" dir="rtl">' + K.esc(c.nameAr) + "</td>" : '<td class="muted">—</td>') +
        '<td class="num"><a href="gallery-photos.html?category=' + encodeURIComponent(c.id) + '">' + c.photos + "</a></td>" +
        '<td class="actions"><button class="btn btn--ghost btn--sm" type="button" data-dialog-open="category-dialog" data-edit="' + K.esc(c.id) + '">Edit</button>' +
        '<button class="btn btn--ghost btn--sm" type="button" data-delete="' + K.esc(c.id) + '">Delete</button></td></tr>';
    }).join("") : '<tr><td colspan="4" class="muted" style="text-align:center;padding:var(--s-6)">No categories yet.</td></tr>';
    var none = data.photos.filter(function (p) { return !p.category; }).length;
    var alert = document.querySelector("[data-no-category-alert]");
    alert.hidden = !none;
    alert.querySelector(".alert__title").innerHTML = K.count("Photos with no category:", none);
  }

  function load() {
    return API.get("gallery/library").then(function (r) {
      if (!r.ok) { tbody.innerHTML = '<tr><td colspan="4" class="muted">' + K.esc(r.data.error.message) + "</td></tr>"; return; }
      data = r.data;
      render();
    });
  }

  document.addEventListener("click", function (event) {
    var opener = event.target.closest('[data-dialog-open="category-dialog"]');
    if (opener) {
      editing = opener.getAttribute("data-edit");
      var c = editing ? find(editing) : null;
      form.reset();
      dialog.querySelector("#category-title").textContent = c ? "Edit category" : "New category";
      form.querySelector("#cat-en").value = c ? c.nameEn : "";
      form.querySelector("#cat-ar").value = c ? c.nameAr : "";
      return;
    }
    var d = event.target.closest("[data-delete]");
    if (d) {
      deleting = d.getAttribute("data-delete");
      var x = find(deleting);
      if (!x) return;
      var dlg = K.open("delete-category-dialog");
      dlg.querySelector("#delete-category-title").innerHTML = "<span>Delete this category?</span> “" + K.esc(x.nameEn) + "”";
      var items = dlg.querySelectorAll(".consequences li span");
      items[0].innerHTML = "<strong>Deleted:</strong> <span>the category</span> “" + K.esc(x.nameEn) + "”.";
      items[1].innerHTML = x.photos ? "<strong>Kept:</strong> " + K.count("its photos, in their current albums:", x.photos) : "<strong>Kept:</strong> no photos use this category.";
    }
  });

  var saveBtn = form.querySelector('[type="submit"]');
  form.addEventListener("submit", function (event) {
    event.preventDefault();
    if (!form.reportValidity()) return;
    var body = { id: editing || "", nameEn: form.querySelector("#cat-en").value.trim(), nameAr: form.querySelector("#cat-ar").value.trim() };
    if (saveBtn) saveBtn.disabled = true;
    API.post("categories/save", body).then(function (r) {
      if (saveBtn) saveBtn.disabled = false;
      if (!r.ok) { K.toast(r.data.error.message); return; }
      dialog.close();
      load();
      K.toast(r.data.created ? "Category added." : "Category saved — every photo using it shows the new name.");
    });
  });

  // Delete only the category: its photos keep everything else and get no category
  document.querySelector("[data-delete-confirm]").addEventListener("click", function () {
    var id = deleting;
    K.close("delete-category-dialog");
    if (!id) return;
    API.post("categories/delete", { id: id }).then(function (r) {
      if (!r.ok) { K.toast(r.data.error.message); load(); return; }
      load();
      K.toast("Category deleted. Photos kept without a category:", r.data.kept);
    });
  });

  tbody.innerHTML = '<tr><td colspan="4" class="muted" style="text-align:center;padding:var(--s-6)">Loading…</td></tr>';
  load();
})();
