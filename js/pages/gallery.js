/**
 * gallery.js — the public Gallery, from the server (GET /api/gallery/public and
 * /api/gallery/album?id=…); pictures from /api/media/photo and /api/media/guest.
 *
 *  - gallery.html and the home page preview: one card per official album (cover = newest
 *    photos; an empty album says "No photos yet"), then the Guest photos album.
 *  - album.html?album=<id>: the album's photos, category chips (only when the album uses more
 *    than one category; photos whose category was deleted appear under "All" only) and the
 *    lightbox with Previous / Next.
 *  - album.html?album=guests: approved guest photos of every year, shown as soon as they are
 *    approved. View only: no saving, dragging or long-press menu on them (.no-save). Sharers
 *    are never shown.
 * Album and category names show in Arabic on the Arabic page when they have an Arabic name.
 */
(function () {
  "use strict";
  var API = window.KUND_API;
  if (!API) return;

  var root = document.documentElement.getAttribute("data-root") || "./";
  var I18N = window.KUND_I18N;
  function ar() { return !!(I18N && I18N.locale && I18N.locale() === "ar"); }
  function name(x) { return ar() && x.nameAr ? x.nameAr : x.nameEn; }
  function esc(s) { return String(s == null ? "" : s).replace(/[&<>"']/g, function (c) { return { "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]; }); }
  // One text node, so the Arabic dictionary can apply number agreement ("صورتان", "27 صورة")
  function countHtml(n) { return '<span class="tabular">' + n + " " + (n === 1 ? "photo" : "photos") + "</span>"; }
  function thumbs(kind, ids) {
    return ids.map(function (id) { return '<img src="' + esc(API.media(kind, id, true)) + '" alt="" loading="lazy" style="width:100%;height:100%;object-fit:cover">'; }).join("");
  }
  var EMPTY_COVER = '<svg class="icon icon--lg" aria-hidden="true"><use href="' + root + 'assets/icons/icons.svg#image"/></svg>';

  /* ---------- Gallery page and home page: album cards ---------- */
  var guestCard = document.querySelector("[data-guest-album]");
  var publicData = null;
  function renderCards() {
    if (!guestCard || !publicData) return;
    var holder = guestCard.parentNode;
    var albumHref = guestCard.getAttribute("href").replace(/album=guests$/, "album=");
    holder.querySelectorAll("[data-official-album]").forEach(function (el) { el.remove(); });
    // On the home page show the newest few albums; the Gallery page shows them all
    var list = root === "./" ? publicData.albums.slice(0, 3) : publicData.albums;   // the home page is the site root
    list.forEach(function (a) {
      var card = document.createElement("a");
      card.className = "album-card";
      card.setAttribute("data-official-album", "");
      card.href = albumHref + encodeURIComponent(a.id);
      card.innerHTML = (a.cover.length ? '<div class="album-card__cover">' + thumbs("photo", a.cover) + "</div>"
        : '<div class="album-card__cover album-card__cover--empty">' + EMPTY_COVER + "</div>") +
        '<div class="album-card__body"><h2 class="album-card__title"><bdi>' + esc(name(a)) + '</bdi> <span class="badge">' + countHtml(a.photos) + "</span></h2>" +
        '<p class="muted small">' + (a.photos ? (a.year ? '<span class="tabular">' + a.year + "</span>" : "") : "No photos yet") + "</p></div>";
      holder.insertBefore(card, guestCard);
    });
    var g = publicData.guest;
    guestCard.querySelector("[data-guest-count]").innerHTML = countHtml(g.photos);
    var cover = guestCard.querySelector(".album-card__cover");
    if (g.cover.length) {
      cover.classList.remove("album-card__cover--empty");
      cover.innerHTML = thumbs("guest", g.cover);
      cover.classList.add("no-save");                     // guest photos: view only
    } else {
      cover.classList.add("album-card__cover--empty");
      cover.innerHTML = EMPTY_COVER;
      guestCard.querySelector("[data-guest-text]").textContent = "No guest photos yet.";
    }
  }
  if (guestCard) {
    API.get("gallery/public").then(function (r) { if (r.ok) { publicData = r.data; renderCards(); } });
  }

  /* ---------- Album page: album.html?album=… ---------- */
  var grid = document.querySelector("[data-album-grid]");
  // View-only pictures (.no-save): no right-click "Save image", no dragging the picture out
  ["contextmenu", "dragstart"].forEach(function (type) {
    document.addEventListener(type, function (e) {
      if (e.target.closest && e.target.closest(".no-save img, img.no-save")) e.preventDefault();
    });
  });

  var albumId = new URLSearchParams(window.location.search).get("album");
  var album = null, photos = [], categories = [], filter = "", shown = [], at = 0;
  var box = document.getElementById("lightbox");

  function renderAlbum() {
    if (!album) return;
    var guests = album.id === "guests";
    var title = guests ? "Guest photos" : name(album);
    document.title = title + " · Gallery · KU National Day";
    document.querySelector("[data-album-title]").textContent = title;
    document.querySelector("[data-album-intro]").textContent = guests
      ? "Shared by guests and approved by the organisers. Sharers are never shown."
      : (album.year ? String(album.year) : "");

    // Category chips: only when the album uses more than one category
    var chips = document.querySelector("[data-album-chips]");
    chips.hidden = guests || categories.length < 2;
    chips.innerHTML = chips.hidden ? "" : ['<button class="chip' + (filter ? "" : " is-active") + '" type="button" data-chip="">All</button>']
      .concat(categories.map(function (c) {
        return '<button class="chip' + (filter === c.id ? " is-active" : "") + '" type="button" data-chip="' + esc(c.id) + '"><bdi>' + esc(name(c)) + "</bdi></button>";
      })).join("");

    shown = photos.filter(function (p) { return !filter || p.category === filter; });
    var kind = guests ? "guest" : "photo";
    grid.classList.toggle("no-save", guests);              // guest photos: view only
    if (box) box.classList.toggle("no-save", guests);
    grid.innerHTML = shown.length ? shown.map(function (p, i) {
      var t = p.title ? esc(p.title) : "Untitled photo";
      return '<figure class="photo-tile" style="margin:0"><button class="photo-tile__img" type="button" data-open="' + i + '" aria-label="' + t + '" style="padding:0;border:0;overflow:hidden">' +
        '<img src="' + esc(API.media(kind, p.id, true)) + '" alt="" loading="lazy" style="width:100%;height:100%;object-fit:cover;display:block"></button>' +
        '<figcaption class="photo-tile__body"><span class="photo-tile__title">' + t + "</span></figcaption></figure>";
    }).join("") : '<p class="muted">' + (guests ? "No guest photos yet." : "No photos yet") + "</p>";
  }

  function showLightbox(i) {
    if (!box || !shown.length) return;
    at = (i + shown.length) % shown.length;
    var p = shown[at], t = p.title || "Untitled photo";
    box.querySelector("[data-lightbox-bar]").textContent = (at + 1) + " / " + shown.length + " · " + t;
    var holder = box.querySelector(".lightbox__img");
    var img = holder.tagName === "IMG" ? holder : document.createElement("img");
    if (img !== holder) { img.className = "lightbox__img"; holder.replaceWith(img); }
    img.src = API.media(album.id === "guests" ? "guest" : "photo", p.id);
    img.alt = t;
    box.querySelector("[data-lightbox-caption]").textContent = p.caption || "";
    if (!box.open) box.showModal();
  }

  if (grid && albumId) {
    grid.addEventListener("click", function (e) {
      var btn = e.target.closest("[data-open]");
      if (btn) showLightbox(+btn.getAttribute("data-open"));
    });
    document.querySelector("[data-album-chips]").addEventListener("click", function (e) {
      var chip = e.target.closest("[data-chip]");
      if (!chip) return;
      filter = chip.getAttribute("data-chip");
      renderAlbum();
    });
    if (box) {
      var buttons = box.querySelectorAll(".lightbox__bar:last-child button");
      if (buttons[0]) buttons[0].addEventListener("click", function () { showLightbox(at - 1); });
      if (buttons[1]) buttons[1].addEventListener("click", function () { showLightbox(at + 1); });
      box.addEventListener("keydown", function (e) {
        if (e.key === "ArrowLeft" || e.key === "ArrowRight") {
          var forward = (e.key === "ArrowRight") !== (document.documentElement.dir === "rtl");
          showLightbox(at + (forward ? 1 : -1));
        }
      });
    }
    API.get("gallery/album", { id: albumId }).then(function (r) {
      if (!r.ok) {
        document.querySelector("[data-album-title]").textContent = "Album not found";
        document.querySelector("[data-album-chips]").hidden = true;
        grid.innerHTML = "";
        return;
      }
      album = r.data.album; photos = r.data.photos; categories = r.data.categories;
      renderAlbum();
    });
  }

  // Album and category names follow the page language
  document.addEventListener("locale:change", function () { renderCards(); renderAlbum(); });
})();
