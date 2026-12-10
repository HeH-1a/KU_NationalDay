/**
 * Guest photo approval — pending / approved / rejected, view, approve, reject, delete. Saved on
 * the server (Gallery library): GET /api/guest-photos/list, POST /api/guest-photos/review and
 * /api/guest-photos/delete; pictures from /api/media/guest (staff may see every status).
 * Approved photos join the public Guest photos album once their year is no longer the active
 * one; the sharer's name is never shown there.
 */
(function () {
  "use strict";
  var K = window.KUND_KIT, API = window.KUND_API;
  if (!K || !API) return;

  var status = K.param("status") || "pending";
  var grid = document.querySelector(".photo-grid");
  var all = [], current = null;

  function find(id) { return all.filter(function (p) { return p.id === id; })[0] || null; }

  function render() {
    if (window.KUND_STAFF && window.KUND_STAFF.refreshBadges) window.KUND_STAFF.refreshBadges(true);
    var counts = { pending: 0, approved: 0, rejected: 0 };
    all.forEach(function (p) { counts[p.status]++; });
    document.querySelectorAll("nav.tabs a.tab").forEach(function (a) {
      var s = (/status=(\w+)/.exec(a.getAttribute("href")) || [])[1];
      a.querySelector(".tab__count").textContent = counts[s] || 0;
      a.classList.toggle("is-active", s === status);
      if (s === status) a.setAttribute("aria-current", "page"); else a.removeAttribute("aria-current");
    });

    var list = all.filter(function (p) { return p.status === status; });
    var EMPTY = { pending: "No photos waiting for review.", approved: "No approved photos yet.", rejected: "No rejected photos." };
    grid.innerHTML = list.length ? list.map(function (p) {
      var title = p.title ? '<span class="photo-tile__title">' + K.esc(p.title) + "</span>" : '<span class="photo-tile__title muted">Untitled</span>';
      var note = status === "rejected" && p.reason ? '<br><span class="small">Reason: ' + K.esc(p.reason) + "</span>" : "";
      var id = K.esc(p.id);
      var actions = status === "pending"
        ? '<button class="btn btn--success btn--sm" type="button" data-approve="' + id + '">Approve</button><button class="btn btn--danger btn--sm" type="button" data-reject="' + id + '">Reject</button>'
        : status === "rejected" ? '<button class="btn btn--success btn--sm" type="button" data-approve="' + id + '">Approve instead</button>'
        : '<button class="btn btn--ghost btn--sm" type="button" data-reject="' + id + '">Reject instead</button>';
      return '<article class="photo-tile"><button class="photo-tile__img" type="button" data-view="' + id + '" aria-label="View large: ' + K.esc(p.title || "Untitled photo") + '" style="padding:0;border:0;overflow:hidden">' +
        '<img src="' + K.esc(API.media("guest", p.id, true)) + '" alt="" loading="lazy" style="width:100%;height:100%;object-fit:cover;display:block"></button>' +
        '<div class="photo-tile__body">' + title + '<p class="small muted">' + K.esc(p.name) + ' · <span class="code-tag">' + K.esc(p.guest) + "</span><br><span>Uploaded</span> <span>" +
        K.esc(K.when(p.at)) + "</span>" + note + '</p><div class="photo-tile__actions">' + actions +
        '<button class="icon-btn" type="button" data-delete="' + id + '" aria-label="Delete">' +
        '<svg class="icon" aria-hidden="true"><use href="../../assets/icons/icons.svg#trash"/></svg></button></div></div></article>';
    }).join("") : '<p class="muted">' + EMPTY[status] + "</p>";
  }

  function load() {
    return API.get("guest-photos/list").then(function (r) {
      if (!r.ok) { grid.innerHTML = '<p class="muted">' + K.esc(r.data.error.message) + "</p>"; return; }
      all = r.data.photos;
      render();
    });
  }
  function review(id, decision, reason, toast) {
    API.post("guest-photos/review", { id: id, decision: decision, reason: reason || "" }).then(function (r) {
      if (!r.ok) { K.toast(r.data.error.message); load(); return; }
      load();
      K.toast(toast);
    });
  }

  document.addEventListener("click", function (event) {
    var v = event.target.closest("[data-view]"), a = event.target.closest("[data-approve]"),
        r = event.target.closest("[data-reject]"), d = event.target.closest("[data-delete]");
    if (v) {
      var p = find(v.getAttribute("data-view"));
      if (!p) return;
      var dlg = K.open("view-dialog");
      dlg.querySelector("#view-title").textContent = p.title || "Untitled";
      dlg.querySelector(".dialog__header p").textContent = p.caption || "No caption";
      var holder = dlg.querySelector(".dialog__body > div");
      var img = document.createElement("img");
      img.src = API.media("guest", p.id);
      img.alt = p.title || "";
      img.style.cssText = "width:100%;max-height:70vh;object-fit:contain;display:block";
      holder.className = "";
      holder.replaceChildren(img);
    } else if (a) {
      review(a.getAttribute("data-approve"), "approve", "", "Approved — it now appears in the Guest photos album (without the guest's name).");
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
    K.close("reject-dialog");
    if (!current) return;
    review(current, "reject", document.getElementById("reject-reason").value.trim(), "Photo rejected. The guest sees the reason in My photos.");
  });

  document.querySelector("[data-delete-confirm]").addEventListener("click", function () {
    var id = current;
    K.close("delete-dialog");
    if (!id) return;
    API.post("guest-photos/delete", { id: id }).then(function (r) {
      if (!r.ok) { K.toast(r.data.error.message); load(); return; }
      load();
      K.toast("Guest photo deleted.");
    });
  });

  load();
})();
