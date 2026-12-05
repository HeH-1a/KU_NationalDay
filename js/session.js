/**
 * session.js — guest signed-in state (phase 1 stand-in for a real server session).
 * Loaded synchronously in <head>, after i18n, so it runs before the page is shown.
 *
 * Each public/guest page says who it is for on <html data-page-access="...">:
 *   guest    My pass, Rewards, My photos, Profile — signed-out visitors are sent to Sign in
 *            (?next= brings them back to that page after signing in)
 *   visitor  Home, Sign in, Register — a signed-in guest is sent to My pass instead
 *   shared   Programme, Gallery, Album, Not found — include.js loads the guest header
 *            (and phone tab bar) when signed in, the public header otherwise
 *
 * While signed in, [data-visitor-only] items (footer Register / Guest sign in) are hidden.
 * Any [data-guest-signout] link clears the state. Phase 2 replaces the stored flag
 * with the server session; the page markup stays the same.
 *
 * The signed-in Guest ID (for congratulations pop-ups, js/notices.js) comes from the
 * sign-in form [data-guest-login]; pages opened without signing in use the sample guest
 * G-1042. The form never sends the password in the page address.
 *
 * Temporary passwords (an administrator's reset on Reception desk or Guest detail, a walk-in at
 * Reception, a guest added by an administrator): the guest's record in the phase 1 test
 * database (localStorage "kund-db") gets a password hash and "mustChangePassword". Sign-in then
 * checks that password, and the guest must change it on Profile before using the guest pages.
 * Guests with no saved password keep the phase 1 behaviour (no password check). A Guest ID,
 * email or mobile number that matches no guest in the test database is refused (with no test
 * database yet — a browser that never opened the system — the sample guest G-1042 is used).
 * Inactive accounts can't sign in, and a family member's Guest ID can't sign in on its own:
 * family members sign in through the account holder's account. A guest who becomes inactive is signed out.
 * Phase 2: the server checks password_hash() and keeps the "must change" flag.
 *
 * [data-year-text="… {year} …"] elements (and <title>) show the active event year
 * (Event settings → Event years), also inside the shared header. Staff pages do the same in
 * js/admin/staff-session.js. Phase 2: the server writes the active year into the page.
 */
(function () {
  "use strict";

  var KEY = "kund-guest";
  var ID_KEY = "kund-guest-id";
  var SAMPLE_ID = "G-1042";
  var html = document.documentElement;
  var root = html.getAttribute("data-root") || "./";
  var access = html.getAttribute("data-page-access");

  function read() {
    try { return window.localStorage.getItem(KEY) === "1"; } catch (e) { return false; }
  }
  function write(on) {
    try {
      if (on) window.localStorage.setItem(KEY, "1");
      else window.localStorage.removeItem(KEY);
      if (!on) window.localStorage.removeItem(ID_KEY);
    } catch (e) { /* storage unavailable: stays signed out */ }
  }

  // "g1042", "1042" or "G-1042" → "G-1042"; anything else (mobile, email) → null
  function normaliseId(value) {
    var m = String(value || "").trim().match(/^g?-?(\d{4,})$/i);
    return m ? "G-" + m[1] : null;
  }

  var signedIn = read();

  /* ---------- Phase 1 test database (delete in phase 2) ---------- */
  var DB_KEY = "kund-db";
  function readDB() {
    try { var d = JSON.parse(window.localStorage.getItem(DB_KEY) || "null"); return d && d.guests ? d : null; } catch (e) { return null; }
  }
  function findGuest(db, text) {
    if (!db) return null;
    var t = String(text || "").trim(), id = normaliseId(t), low = t.toLowerCase(), digits = t.replace(/\D/g, "");
    return db.guests.filter(function (g) {
      if (id) return g.id === id;
      return (g.email && g.email.toLowerCase() === low) || (digits.length >= 8 && (g.phone || "").replace(/\D/g, "").slice(-digits.length) === digits);
    })[0] || null;
  }
  // Same format as KUND_KIT.hashPassword (staff pages): "sha256:<salt>:<hex>"
  function hashPassword(pass, salt) {
    if (!salt) {
      var b = new Uint8Array(16); window.crypto.getRandomValues(b);
      salt = Array.prototype.map.call(b, function (n) { return ("0" + n.toString(16)).slice(-2); }).join("");
    }
    return window.crypto.subtle.digest("SHA-256", new TextEncoder().encode(salt + ":" + pass)).then(function (buf) {
      return "sha256:" + salt + ":" + Array.prototype.map.call(new Uint8Array(buf), function (n) { return ("0" + n.toString(16)).slice(-2); }).join("");
    });
  }
  function checkPassword(pass, stored) {
    return hashPassword(pass, String(stored).split(":")[1]).then(function (h) { return h === stored; });
  }
  // The active event year; null when the test database has none yet (the page's own year stays)
  function activeYear() {
    var db = readDB();
    var e = db && (db.events || []).filter(function (x) { return x.status === "active"; })[0];
    return e ? e.year : null;
  }
  function fillYears() {
    var year = activeYear();
    if (!year) return;
    document.querySelectorAll("[data-year-text]").forEach(function (el) {
      var text = el.getAttribute("data-year-text").replace("{year}", year);
      if (el.getAttribute("data-year-shown") !== text) {     // set once; i18n then translates it
        el.setAttribute("data-year-shown", text);
        el.textContent = text;
      }
    });
  }
  document.addEventListener("DOMContentLoaded", fillYears);
  document.addEventListener("components:ready", fillYears);   // shared header

  function nowIso() {
    var d = new Date(), p = function (n) { return ("0" + n).slice(-2); };
    return d.getFullYear() + "-" + p(d.getMonth() + 1) + "-" + p(d.getDate()) + "T" + p(d.getHours()) + ":" + p(d.getMinutes());
  }

  // Guest pages need a signed-in guest: send visitors to Sign in, then back here
  if (access === "guest" && !signedIn) {
    var here = location.pathname.split("/").pop() || "pass.html";
    location.replace(root + "pages/public/login.html?next=" + encodeURIComponent(here));
    return;
  }

  var guestId = null;
  try { guestId = window.localStorage.getItem(ID_KEY); } catch (e) { /* ignore */ }
  window.KUND_SESSION = { signedIn: signedIn, guestId: signedIn ? (guestId || SAMPLE_ID) : null };
  if (signedIn) html.classList.add("is-guest-signed-in"); // hides [data-visitor-only] links

  // After an administrator's password reset, the guest must choose a new password first
  var page = location.pathname.split("/").pop();
  var me = signedIn ? findGuest(readDB(), window.KUND_SESSION.guestId) : null;
  // Deactivated (or a family member's Guest ID from an older sign-in): signed out
  if (me && (me.active === false || me.parent)) {
    write(false);
    if (access === "guest") { location.replace(root + "pages/public/login.html"); return; }
    window.KUND_SESSION = { signedIn: false, guestId: null };
    html.classList.remove("is-guest-signed-in");
    me = null;
  }
  if (access === "guest" && me && me.mustChangePassword && page !== "profile.html") {
    location.replace(root + "pages/guest/profile.html");
    return;
  }

  // ?next= only ever points to one of our own guest pages (never another site)
  function nextPage() {
    var m = /[?&]next=([^&]+)/.exec(location.search);
    var page = m ? decodeURIComponent(m[1]) : "";
    return /^(pass|rewards|photos|profile)\.html$/.test(page) ? page : "";
  }

  if (access === "visitor" && signedIn) {
    location.replace(root + "pages/guest/" + (nextPage() || "pass.html"));
    return;
  }

  // Sign-in page: say why the visitor was sent here
  if (nextPage()) {
    document.addEventListener("DOMContentLoaded", function () {
      var box = document.querySelector("[data-login-reason]");
      if (!box) return;
      var reason = box.querySelector('[data-reason="' + (nextPage() === "photos.html" ? "photos" : "other") + '"]');
      if (reason) reason.hidden = false;
      box.hidden = false;
    });
  }

  document.addEventListener("click", function (event) {
    if (event.target.closest && event.target.closest("[data-guest-signout]")) write(false);
  });

  // Sign-in form: remember the Guest ID, then open My pass without putting the
  // identifier or password in the address (phase 2 posts them to the server instead)
  document.addEventListener("submit", function (event) {
    var form = event.target.closest && event.target.closest("[data-guest-login]");
    if (!form) return;
    event.preventDefault();
    var identifier = (form.querySelector("[name=identifier]") || {}).value;
    var id = normaliseId(identifier);
    var db = readDB();
    var guest = findGuest(db, identifier);
    var error = form.parentNode.querySelector("[data-login-error]");
    function signIn() {
      write(true);
      try { window.localStorage.setItem(ID_KEY, guest ? guest.id : (id || SAMPLE_ID)); } catch (e) { /* ignore */ }
      window.location.href = guest && guest.mustChangePassword ? root + "pages/guest/profile.html"
        : nextPage() ? root + "pages/guest/" + nextPage() : form.getAttribute("action");
    }
    function refuse(message) {
      if (!error) return;
      var text = error.querySelector("[data-login-error-text]");
      if (text) text.textContent = message;
      error.hidden = false;
    }
    if (db && !guest) { refuse("The Guest ID or password is not correct."); return; }
    if (guest && guest.active === false) { refuse("This account is not active. Please ask at the IT Desk."); return; }
    if (guest && guest.parent) { refuse("Family members sign in through the main account. Use the account holder's Guest ID."); return; }
    // Only a password saved by the system (a reset, walk-in or added guest) is checked in phase 1
    if (!guest || !guest.passwordHash) { signIn(); return; }
    checkPassword((form.querySelector("[name=password]") || {}).value || "", guest.passwordHash).then(function (ok) {
      if (ok) { signIn(); return; }
      refuse("The Guest ID or password is not correct.");
      var pw = form.querySelector("[name=password]");
      if (pw) { pw.value = ""; pw.focus(); }
    });
  });

  /* ---------- Profile: change password (live for guests whose password was reset) ---------- */
  if (page === "profile.html" && me && me.passwordHash) {
    document.addEventListener("DOMContentLoaded", function () {
      var box = document.querySelector("[data-must-change]");
      if (box && me.mustChangePassword) box.hidden = false;
      var form = document.querySelector("form[data-password-form]");
      if (!form) return;
      form.removeAttribute("data-preview");
      if (me.mustChangePassword) form.querySelector("#pw-current").focus();
      function say(msg) { if (window.KUND && window.KUND.toast) window.KUND.toast(msg); }
      form.addEventListener("submit", function (event) {
        event.preventDefault();
        if (!form.reportValidity()) return;
        var current = form.querySelector("#pw-current").value, next = form.querySelector("#pw-new").value;
        if (next !== form.querySelector("#pw-confirm").value) { say("The new passwords don't match."); return; }
        if (next.length < 8 || !/[A-Za-z]/.test(next) || !/\d/.test(next)) { say("The password needs at least 8 characters, with a letter and a digit."); return; }
        if (next === current) { say("Choose a password that is different from the temporary one."); return; }
        var db = readDB(), guest = db && findGuest(db, me.id);
        if (!guest || !guest.passwordHash) return;
        checkPassword(current, guest.passwordHash).then(function (ok) {
          if (!ok) { say("The current password is not correct."); return null; }
          return hashPassword(next).then(function (hash) {
            var wasForced = guest.mustChangePassword;
            guest.passwordHash = hash;
            guest.mustChangePassword = false;
            db.activity = db.activity || [];
            db.activity.unshift({ at: nowIso(), actor: guest.name, action: "guest.password_changed", target: guest.id, detail: "Changed by the guest" });
            try { window.localStorage.setItem(DB_KEY, JSON.stringify(db)); } catch (e) { /* ignore */ }
            form.reset();
            if (box) box.hidden = true;
            say("Your password has been changed.");
            if (wasForced) setTimeout(function () { window.location.href = "pass.html"; }, 1200);
          });
        });
      });
    });
  }
})();
