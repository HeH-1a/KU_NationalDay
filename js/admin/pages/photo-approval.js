/** Guest photo approval — pending / approved / rejected, view, approve, reject, delete (phase 1: test database). */
(function () {
  "use strict";
  var DB = window.KUND_DB, K = window.KUND_KIT;
  if (!DB || !K) return;

  var status = K.param("status") || "pending";
  var current = null;

  function render() {
    if (window.KUND_STAFF && window.KUND_STAFF.refreshBadges) window.KUND_STAFF.refreshBadges();
    var all = DB.all("guestPhotos");
    var counts = { pending: 0, approved: 0, rejected: 0 };
    all.forEach(function (p) { counts[p.status]++; });
    document.querySelectorAll("nav.tabs a.tab").forEach(function (a) {
      var s = (/status=(\w+)/.exec(a.getAttribute("href")) || [])[1];
      a.querySelector(".tab__count").textContent = counts[s] || 0;
      a.classList.toggle("is-active", s === status);
      if (s === status) a.setAttribute("aria-current", "page"); else a.removeAttribute("aria-current");
    });

    var list = all.filter(function (p) { return p.status === status; })
      .sort(function (a, b) { return ((b.touched || 0) - (a.touched || 0)) || (a.at < b.at ? 1 : -1); });
    var EMPTY = { pending: "No photos waiting for review.", approved: "No approved photos yet.", rejected: "No rejected photos." };
    document.querySelector(".photo-grid").innerHTML = list.length ? list.map(function (p) {
      var title = p.title ? '<span class="photo-tile__title">' + K.esc(p.title) + "</span>" : '<span class="photo-tile__title muted">Untitled</span>';
      var note = status === "rejected" && p.reason ? '<br><span class="small">Reason: ' + K.esc(p.reason) + "</span>" : "";
      var actions = status === "pending"
        ? '<button class="btn btn--success btn--sm" type="button" data-approve="' + p.id + '">Approve</button><button class="btn btn--danger btn--sm" type="button" data-reject="' + p.id + '">Reject</button>'
        : status === "rejected" ? '<button class="btn btn--success btn--sm" type="button" data-approve="' + p.id + '">Approve instead</button>'
        : '<button class="btn btn--ghost btn--sm" type="button" data-reject="' + p.id + '">Reject instead</button>';
      return '<article class="photo-tile"><button class="' + K.ph(p.ph) + ' photo-tile__img" type="button" data-view="' + p.id + '" aria-label="View large: ' + K.esc(p.title || "Untitled photo") + '"></button>' +
        '<div class="photo-tile__body">' + title + '<p class="small muted">' + K.esc(p.name) + ' · <span class="code-tag">' + p.guest + "</span><br><span>Uploaded</span> <span>" +
        K.esc(K.when(p.at)) + "</span>" + note + '</p><div class="photo-tile__actions">' + actions +
        '<button class="icon-btn" type="button" data-delete="' + p.id + '" aria-label="Delete">' +
        '<svg class="icon" aria-hidden="true"><use href="../../assets/icons/icons.svg#trash"/></svg></button></div></div></article>';
    }).join("") : '<p class="muted">' + EMPTY[status] + "</p>";
  }

  document.addEventListener("click", function (event) {
    var v = event.target.closest("[data-view]"), a = event.target.closest("[data-approve]"),
        r = event.target.closest("[data-reject]"), d = event.target.closest("[data-delete]");
    if (v) {
      var p = DB.get("guestPhotos", v.getAttribute("data-view"));
      var dlg = K.open("view-dialog");
      dlg.querySelector("#view-title").textContent = p.title || "Untitled";
      dlg.querySelector(".dialog__header p").textContent = p.caption || "No caption";
      dlg.querySelector(".dialog__body > div").className = K.ph(p.ph);
    } else if (a) {
      var x = DB.get("guestPhotos", a.getAttribute("data-approve"));
      DB.update("guestPhotos", x.id, { status: "approved", reason: "", reviewedAt: DB.now() });
      DB.log("photo.approved", x.guest, x.title || "Untitled");
      render();
      K.toast("Approved — it now appears in the Guest photos album (without the guest's name).");
    } else if (r) {
      current = r.getAttribute("data-reject");
      K.open("reject-dialog").querySelector("form").reset();
    } else if (d) {
      current = d.getAttribute("data-delete");
      K.open("delete-dialog");
    }
  });

  document.querySelector("#reject-dialog form").addEventListener("submit", function (event) {
    event.preventDefault();
    var x = DB.get("guestPhotos", current);
    K.close("reject-dialog");
    if (!x) return;
    var reason = document.getElementById("reject-reason").value.trim();
    DB.update("guestPhotos", x.id, { status: "rejected", reason: reason, reviewedAt: DB.now() });
    DB.log("photo.rejected", x.guest, reason ? "Reason: " + reason : "No reason given");
    render();
    K.toast("Photo rejected. The guest sees the reason in My photos.");
  });

  document.querySelector("[data-delete-confirm]").addEventListener("click", function () {
    var x = DB.get("guestPhotos", current);
    K.close("delete-dialog");
    if (!x) return;
    DB.remove("guestPhotos", x.id);
    DB.log("photo.deleted", x.guest, x.title || "Untitled guest photo");
    render();
    K.toast("Guest photo deleted.");
  });

  render();
})();
