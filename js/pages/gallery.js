/**
 * gallery.js — the public "Guest photos" album (phase 1: test database, js/admin/db.js).
 *
 * Shows approved guest photos from every year EXCEPT the active event year: while an event is
 * running, only the official albums (uploaded by the organisers) are public; a year's guest
 * photos appear once another year is made active (Event settings → Event years).
 * Guests still see all their own photos in My photos → My submissions.
 *  - gallery.html: [data-guest-album] card (count, cover, empty text)
 *  - album.html?album=guests: page title, intro and photo grid
 * Phase 2: the server returns only these photos.
 */
(function () {
  "use strict";
  var DB = window.KUND_DB;
  if (!DB) return;

  var active = DB.ACTIVE_YEAR;
  var photos = DB.allYears("guestPhotos")
    .filter(function (p) { return p.status === "approved" && p.year !== active; })
    .sort(function (a, b) { return a.at < b.at ? 1 : -1; });   // newest first

  function esc(s) { return String(s == null ? "" : s).replace(/[&<>"']/g, function (c) { return { "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]; }); }
  function phClass(p) { return "ph" + (p.ph > 1 ? " ph--" + p.ph : ""); }
  // One text node, so the Arabic dictionary can apply number agreement ("صورتان", "27 صورة")
  function countHtml(n) { return '<span class="tabular">' + n + " " + (n === 1 ? "photo" : "photos") + "</span>"; }

  /* ---------- Gallery: the Guest photos card ---------- */
  var card = document.querySelector("[data-guest-album]");
  if (card) {
    card.querySelector("[data-guest-count]").innerHTML = countHtml(photos.length);
    var cover = card.querySelector(".album-card__cover");
    if (photos.length) {
      cover.classList.remove("album-card__cover--empty");
      cover.innerHTML = photos.slice(0, 3).map(function (p) { return '<span class="' + phClass(p) + '"></span>'; }).join("");
    } else {
      cover.classList.add("album-card__cover--empty");
      cover.innerHTML = '<svg class="icon icon--lg" aria-hidden="true"><use href="../../assets/icons/icons.svg#image"/></svg>';
      card.querySelector("[data-guest-text]").textContent = "No guest photos yet.";
    }
  }

  /* ---------- Album page: album.html?album=guests ---------- */
  var params = new URLSearchParams(window.location.search);
  if (params.get("album") !== "guests" || !document.querySelector("[data-album-grid]")) return;

  document.title = "Guest photos · Gallery · KU National Day";
  document.querySelector("[data-album-title]").textContent = "Guest photos";
  document.querySelector("[data-album-intro]").textContent = "Shared by guests and approved by the organisers. Sharers are never shown.";
  document.querySelector("[data-album-chips]").hidden = true;          // guest photos have no categories

  var grid = document.querySelector("[data-album-grid]");
  grid.innerHTML = photos.length ? photos.map(function (p, i) {
    var title = p.title ? esc(p.title) : "Untitled photo";
    return '<figure class="photo-tile" style="margin:0"><button class="photo-tile__img ' + phClass(p) + '" type="button" data-guest-open="' + i + '" aria-label="' + title + '"></button>' +
      '<figcaption class="photo-tile__body"><span class="photo-tile__title">' + title + "</span></figcaption></figure>";
  }).join("") : '<p class="muted">No guest photos yet.</p>';

  // Lightbox: the chosen photo
  var box = document.getElementById("lightbox");
  grid.addEventListener("click", function (e) {
    var btn = e.target.closest("[data-guest-open]");
    if (!btn || !box) return;
    var i = +btn.getAttribute("data-guest-open"), p = photos[i];
    var title = p.title || "Untitled photo";
    box.querySelector("[data-lightbox-bar]").textContent = (i + 1) + " / " + photos.length + " · " + title;
    var img = box.querySelector(".lightbox__img");
    img.className = "lightbox__img " + phClass(p);
    img.setAttribute("aria-label", title);
    box.querySelector("[data-lightbox-caption]").textContent = p.caption || "";
    box.showModal();
  });
})();
