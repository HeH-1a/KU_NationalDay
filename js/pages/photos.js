/**
 * photos.js — My photos: choose photos, agree to the photo consent, send them for approval.
 * Saved on the server: GET /api/my-photos/list, POST /api/my-photos/upload (files + consent)
 * and /api/my-photos/withdraw; pictures from /api/media/guest (a guest sees their own).
 *
 * Every upload asks for consent first (#consent-dialog):
 *  - the checkbox starts unticked and "Agree and send" stays disabled until it is ticked;
 *  - Cancel, Escape or closing the dialog sends nothing;
 *  - only after agreeing are the photos sent, with "consent: agreed" and the consent text
 *    version; the server saves the consent record (Guest ID, version, event year, time) and
 *    every photo pointing to it, together — and refuses any upload without it.
 * The server checks each file, turns it upright, resizes it and removes hidden data (location,
 * camera details) before storing it.
 */
(function () {
  "use strict";
  var API = window.KUND_API;
  var session = window.KUND_SESSION || {};
  var form = document.querySelector("[data-upload-form]");
  if (!API || !form || !session.guestId) return;
  var CONSENT_VERSION = "photo-consent-2026-1";   // the consent text on this page (server checks it)

  var MAX_FILES = 10, MAX_BYTES = 4 * 1024 * 1024;
  var TYPES = { "image/jpeg": 1, "image/png": 1, "image/webp": 1 };
  var input = form.querySelector("#guest-files");
  var dropzone = form.querySelector(".dropzone");
  var list = form.querySelector("[data-selected]");
  var dialog = document.getElementById("consent-dialog");
  var consentForm = dialog.querySelector("[data-consent-form]");
  var check = dialog.querySelector("[data-consent-check]");
  var agree = dialog.querySelector("[data-consent-agree]");
  var chosen = [];   // { file, url }
  var agreed = false;

  function say(msg) { if (window.KUND && window.KUND.toast) window.KUND.toast(msg); }
  function esc(s) { return String(s == null ? "" : s).replace(/[&<>"']/g, function (c) { return { "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]; }); }

  /* ---------- Choosing photos ---------- */
  function add(files) {
    var skipped = 0;
    Array.prototype.forEach.call(files, function (f) {
      if (!TYPES[f.type] || f.size > MAX_BYTES || chosen.length >= MAX_FILES) { skipped++; return; }
      chosen.push({ file: f, url: window.URL.createObjectURL(f) });
    });
    if (skipped) say("Some files were skipped: up to 10 photos, JPG, PNG or WebP, 4 MB each.");
    renderChosen();
  }

  function renderChosen() {
    // keep typed titles and captions when the list is redrawn
    list.querySelectorAll("[data-index]").forEach(function (li) {
      var c = chosen[+li.getAttribute("data-index")];
      if (c) { c.title = li.querySelector("[data-title]").value; c.caption = li.querySelector("[data-caption]").value; }
    });
    list.hidden = !chosen.length;
    list.innerHTML = chosen.map(function (c, i) {
      return '<li class="list-row" style="align-items:start" data-index="' + i + '">' +
        '<img src="' + c.url + '" alt="" style="width:88px;aspect-ratio:4/3;object-fit:cover;border-radius:10px;flex:none">' +
        '<div class="list-row__main form-grid">' +
        '<div class="field"><label class="field__label" for="t' + i + '">Title<span class="opt">(optional)</span></label><input class="input" id="t' + i + '" maxlength="100" data-title value="' + esc(c.title) + '"></div>' +
        '<div class="field"><label class="field__label" for="c' + i + '">Caption<span class="opt">(optional)</span></label><input class="input" id="c' + i + '" maxlength="300" data-caption value="' + esc(c.caption) + '"></div>' +
        '</div><button class="icon-btn" type="button" aria-label="Remove photo" data-remove-chosen="' + i + '"><svg class="icon" aria-hidden="true"><use href="../../assets/icons/icons.svg#x"/></svg></button></li>';
    }).join("");
  }

  input.addEventListener("change", function () { add(input.files); input.value = ""; });
  dropzone.addEventListener("dragover", function (e) { e.preventDefault(); });
  dropzone.addEventListener("drop", function (e) { e.preventDefault(); add(e.dataTransfer.files); });
  list.addEventListener("click", function (e) {
    var btn = e.target.closest("[data-remove-chosen]");
    if (!btn) return;
    renderChosen();                                        // save typed text first
    var i = +btn.getAttribute("data-remove-chosen");
    window.URL.revokeObjectURL(chosen[i].url);
    chosen.splice(i, 1);
    list.innerHTML = "";
    renderChosen();
  });

  /* ---------- Send for approval → consent first ---------- */
  form.addEventListener("submit", function (event) {
    event.preventDefault();
    if (!chosen.length) { say("Choose at least one photo first."); return; }
    renderChosen();                                        // keep typed titles and captions
    agreed = false;
    check.checked = false;                                 // never preselected
    agree.disabled = true;
    dialog.showModal();
  });

  check.addEventListener("change", function () { agree.disabled = !check.checked; });

  consentForm.addEventListener("submit", function (event) {
    event.preventDefault();
    if (!check.checked) { agree.disabled = true; return; } // no tick, no upload
    var body = new window.FormData();
    body.append("consent", "agreed");                      // the guest ticked the consent
    body.append("version", CONSENT_VERSION);
    chosen.forEach(function (c) {
      body.append("files[]", c.file);
      body.append("titles[]", (c.title || "").trim());
      body.append("captions[]", (c.caption || "").trim());
    });
    agree.disabled = true;
    agree.setAttribute("aria-busy", "true");
    API.post("my-photos/upload", body).then(function (r) {
      agree.removeAttribute("aria-busy");
      if (!r.ok) { agree.disabled = !check.checked; say(r.data.error.message); return; }
      var count = chosen.length;
      chosen.forEach(function (c) { window.URL.revokeObjectURL(c.url); });
      chosen = [];
      list.innerHTML = "";
      renderChosen();
      agreed = true;
      dialog.close();
      renderMine();
      say(count === 1 ? "Your photo was sent for approval." : "Your photos were sent for approval.");
    });
  });

  // Cancel, Escape or the dialog closing without agreeing: nothing is sent
  dialog.addEventListener("close", function () {
    if (!agreed) say("Upload cancelled. Your photos were not sent.");
    check.checked = false;
    agree.disabled = true;
  });

  /* ---------- My submissions (every year) ---------- */
  var mine = document.querySelector("[data-my-photos]");
  var withdrawId = null;
  function renderMine() {
    API.get("my-photos/list").then(function (r) { if (r.ok) showMine(r.data.photos); });
  }
  function showMine(rows) {
    document.querySelector("[data-my-count]").textContent = rows.length + (rows.length === 1 ? " photo" : " photos");   // one text node: Arabic number agreement
    mine.innerHTML = rows.length ? rows.map(function (p) {
      var badge = p.status === "approved" ? '<span class="badge badge--ok badge--dot">Approved</span>'
        : p.status === "rejected" ? '<span class="badge badge--danger badge--dot">Not approved</span>'
        : '<span class="badge badge--warn badge--dot">Pending review</span>';
      return '<article class="photo-tile"><img class="photo-tile__img" src="' + esc(API.media("guest", p.id, true)) + '" alt="' + esc(p.title || "Untitled photo") + '" loading="lazy" style="object-fit:cover">' +
        '<div class="photo-tile__body"><span class="photo-tile__title">' + (p.title ? esc(p.title) : "Untitled") + "</span>" + badge +
        (p.status === "rejected" && p.reason ? '<p class="small muted"><span>Reason:</span> ' + esc(p.reason) + "</p>" : "") +
        (p.status === "pending" ? '<div class="photo-tile__actions"><button class="btn btn--danger btn--sm" type="button" data-withdraw="' + esc(p.id) + '">Withdraw</button></div>' : "") +
        "</div></article>";
    }).join("") : '<p class="muted">You haven\'t shared any photos yet.</p>';
  }
  mine.addEventListener("click", function (e) {
    var btn = e.target.closest("[data-withdraw]");
    if (!btn) return;
    withdrawId = btn.getAttribute("data-withdraw");
    document.getElementById("withdraw-dialog").showModal();
  });
  document.querySelector("[data-withdraw-confirm]").addEventListener("click", function () {
    var id = withdrawId;
    withdrawId = null;
    if (!id) return;
    API.post("my-photos/withdraw", { id: id }).then(function (r) {
      say(r.ok ? "Photo withdrawn." : r.data.error.message);
      renderMine();
    });
  });

  renderChosen();
  renderMine();
})();
