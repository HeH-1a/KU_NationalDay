/**
 * photos.js — My photos: choose photos, agree to the photo consent, send them for approval
 * (phase 1: test database, js/admin/db.js).
 *
 * Every upload asks for consent first (#consent-dialog):
 *  - the checkbox starts unticked and "Agree and send" stays disabled until it is ticked;
 *  - Cancel, Escape or closing the dialog sends nothing;
 *  - only after agreeing is a consent record saved (Guest ID, agreed, time, consent version,
 *    event year), and each photo is saved with that consent's ID. The test database refuses
 *    a guest photo without the uploader's own agreed consent (KUND_DB.insert), so the upload
 *    can't skip the dialog.
 * Phase 1 keeps no image files: each photo gets a placeholder picture, like the sample data.
 * Phase 2: the server checks the consent ID on every upload request and stores the files.
 */
(function () {
  "use strict";
  var DB = window.KUND_DB;
  var session = window.KUND_SESSION || {};
  var form = document.querySelector("[data-upload-form]");
  if (!DB || !form || !session.guestId) return;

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
  function me() { return DB.get("guests", session.guestId); }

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
    var guest = me();
    var consent = DB.recordConsent(session.guestId);       // the guest agreed: record it
    var name = guest ? guest.name : "Guest";
    var actor = DB.actor;
    DB.actor = name;
    chosen.forEach(function (c) {
      DB.insert("guestPhotos", {
        id: DB.nextId("guestPhotos", "S-"), guest: session.guestId, name: name,
        title: (c.title || "").trim(), caption: (c.caption || "").trim(),
        ph: 1 + Math.floor(Math.random() * 6), at: DB.now(), status: "pending", consent: consent.id
      });
    });
    DB.log("photos.submitted", session.guestId, chosen.length + " photo" + (chosen.length === 1 ? "" : "s") + " · consent " + consent.id);
    DB.actor = actor;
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
    var rows = DB.allYears("guestPhotos").filter(function (p) { return p.guest === session.guestId; })
      .sort(function (a, b) { return (b.touched || 0) - (a.touched || 0) || (a.at < b.at ? 1 : -1); });
    document.querySelector("[data-my-count]").textContent = rows.length + (rows.length === 1 ? " photo" : " photos");   // one text node: Arabic number agreement
    mine.innerHTML = rows.length ? rows.map(function (p) {
      var badge = p.status === "approved" ? '<span class="badge badge--ok badge--dot">Approved</span>'
        : p.status === "rejected" ? '<span class="badge badge--danger badge--dot">Not approved</span>'
        : '<span class="badge badge--warn badge--dot">Pending review</span>';
      return '<article class="photo-tile"><span class="photo-tile__img ph' + (p.ph > 1 ? " ph--" + p.ph : "") + '" role="img" aria-label="' + esc(p.title || "Untitled photo") + '"></span>' +
        '<div class="photo-tile__body"><span class="photo-tile__title">' + (p.title ? esc(p.title) : "Untitled") + "</span>" + badge +
        (p.status === "rejected" && p.reason ? '<p class="small muted"><span>Reason:</span> ' + esc(p.reason) + "</p>" : "") +
        (p.status === "pending" ? '<div class="photo-tile__actions"><button class="btn btn--danger btn--sm" type="button" data-withdraw="' + p.id + '">Withdraw</button></div>' : "") +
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
    var p = withdrawId && DB.get("guestPhotos", withdrawId);
    if (p && p.guest === session.guestId && p.status === "pending") {
      DB.remove("guestPhotos", p.id);
      say("Photo withdrawn.");
    }
    withdrawId = null;
    renderMine();
  });

  renderChosen();
  renderMine();
})();
