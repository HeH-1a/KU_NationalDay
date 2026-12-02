/** Gallery categories — add, edit, delete (photos are kept without a category) (phase 1: test database). */
(function () {
  "use strict";
  var DB = window.KUND_DB, K = window.KUND_KIT;
  if (!DB || !K) return;

  var dialog = document.getElementById("category-dialog");
  var form = dialog.querySelector("form");
  var editing = null, deleting = null;

  function count(id) { return DB.all("photos").filter(function (p) { return p.category === id; }).length; }

  function render() {
    var cats = DB.all("categories");
    document.querySelector("[data-category-count]").textContent = cats.length;
    document.querySelector("table tbody").innerHTML = cats.length ? cats.map(function (c) {
      return "<tr><td><strong>" + K.esc(c.nameEn) + "</strong></td>" + (c.nameAr ? '<td lang="ar" dir="rtl">' + K.esc(c.nameAr) + "</td>" : '<td class="muted">—</td>') +
        '<td class="num"><a href="gallery-photos.html?category=' + encodeURIComponent(c.id) + '">' + count(c.id) + "</a></td>" +
        '<td class="actions"><button class="btn btn--ghost btn--sm" type="button" data-dialog-open="category-dialog" data-edit="' + c.id + '">Edit</button>' +
        '<button class="btn btn--ghost btn--sm" type="button" data-delete="' + c.id + '">Delete</button></td></tr>';
    }).join("") : '<tr><td colspan="4" class="muted" style="text-align:center;padding:var(--s-6)">No categories yet.</td></tr>';
    var none = DB.all("photos").filter(function (p) { return !p.category; }).length;
    var alert = document.querySelector("[data-no-category-alert]");
    alert.hidden = !none;
    alert.querySelector(".alert__title").textContent = none + (none === 1 ? " photo has" : " photos have") + " no category";
  }

  document.addEventListener("click", function (event) {
    var opener = event.target.closest('[data-dialog-open="category-dialog"]');
    if (opener) {
      editing = opener.getAttribute("data-edit");
      var c = editing ? DB.get("categories", editing) : null;
      form.reset();
      dialog.querySelector("#category-title").textContent = c ? "Edit category" : "New category";
      form.querySelector("#cat-en").value = c ? c.nameEn : "";
      form.querySelector("#cat-ar").value = c ? c.nameAr : "";
      return;
    }
    var d = event.target.closest("[data-delete]");
    if (d) {
      deleting = d.getAttribute("data-delete");
      var x = DB.get("categories", deleting), n = count(deleting);
      var dlg = K.open("delete-category-dialog");
      dlg.querySelector("#delete-category-title").textContent = "Delete the category “" + x.nameEn + "”?";
      var items = dlg.querySelectorAll(".consequences li span");
      items[0].innerHTML = "<strong>Deleted:</strong> the category “" + K.esc(x.nameEn) + "”.";
      items[1].innerHTML = n ? "<strong>Kept:</strong> its " + n + (n === 1 ? " photo" : " photos") + ", in their current albums." : "<strong>Kept:</strong> no photos use this category.";
    }
  });

  form.addEventListener("submit", function (event) {
    event.preventDefault();
    if (!form.reportValidity()) return;
    var en = form.querySelector("#cat-en").value.trim(), ar = form.querySelector("#cat-ar").value.trim();
    var clash = DB.all("categories").some(function (c) { return c.nameEn.toLowerCase() === en.toLowerCase() && c.id !== editing; });
    if (clash) { K.toast("A category with that name already exists."); return; }
    if (editing) {
      DB.update("categories", editing, { nameEn: en, nameAr: ar });
      DB.log("category.updated", editing, en);
      K.toast("Category saved — every photo using it shows the new name.");
    } else {
      var id = K.slug(en);
      while (DB.get("categories", id)) id += "-2";
      DB.insert("categories", { id: id, nameEn: en, nameAr: ar });
      DB.log("category.created", id, en);
      K.toast("Category added.");
    }
    dialog.close();
    render();
  });

  // Delete only the category: its photos keep everything else and get no category
  document.querySelector("[data-delete-confirm]").addEventListener("click", function () {
    var c = DB.get("categories", deleting);
    K.close("delete-category-dialog");
    if (!c) return;
    var n = 0;
    DB.all("photos").forEach(function (p) {
      if (p.category === c.id) { DB.update("photos", p.id, { category: null, deletedCategory: c.nameEn, deletedAt: DB.now() }); n++; }
    });
    DB.remove("categories", c.id);
    DB.log("category.deleted", c.id, c.nameEn + " · " + n + " photo" + (n === 1 ? "" : "s") + " kept without a category");
    render();
    K.toast("Category deleted. " + n + (n === 1 ? " photo was" : " photos were") + " kept without a category.");
  });

  render();
})();
