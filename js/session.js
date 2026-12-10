/**
 * session.js — the guest's signed-in state on public and guest pages.
 * Loaded synchronously in <head>, after i18n, store.js and api.js, so it runs before the page is shown.
 *
 * Each public/guest page says who it is for on <html data-page-access="...">:
 *   guest    My pass, Rewards, My photos, Profile — signed-out visitors are sent to Sign in
 *            (?next= brings them back to that page after signing in)
 *   visitor  Home, Sign in, Register — a signed-in guest is sent to My pass instead
 *   shared   Programme, Gallery, Album, Not found — include.js loads the guest header
 *            (and phone tab bar) when signed in, the public header otherwise
 *
 * Sign-in ([data-guest-login] form) goes to the server (POST /api/guest/login): a Guest ID,
 * email or mobile number and the password, all checked by the server; 5 wrong passwords lock
 * the account for 1 minute. Inactive accounts can't sign in, and a family member signs in
 * through the account holder. The server's message is shown in [data-login-error]. The form
 * never puts the identifier or password in the page address.
 *
 * The signed-in Guest ID (and "must change password") is kept in this browser (js/store.js)
 * so pages open at once; on every page load the server confirms it, and a guest who is signed
 * out, expired (12 hours idle) or deactivated is signed out here too.
 *
 * Temporary passwords (a reset, a walk-in at Reception, a guest added by an administrator):
 * the guest must choose a new password on Profile (POST /api/guest/password) before using the
 * other guest pages. Any [data-guest-signout] link ends the session on the server.
 *
 * [data-year-text="… {year} …"] elements show the active event year from the server
 * (staff pages: js/admin/staff-session.js).
 */
(function () {
  "use strict";

  var STORE = window.KUND_STORE;   // js/store.js: the only place browser storage is touched
  var API = window.KUND_API;       // js/api.js: the server
  var html = document.documentElement;
  var root = html.getAttribute("data-root") || "./";
  var access = html.getAttribute("data-page-access");
  var page = location.pathname.split("/").pop();

  var signedIn = STORE.guestSignedIn();
  function signOutHere() { STORE.signOutGuest(); }

  // ?next= only ever points to one of our own guest pages (never another site)
  function nextPage() {
    var m = /[?&]next=([^&]+)/.exec(location.search);
    var p = m ? decodeURIComponent(m[1]) : "";
    return /^(pass|rewards|photos|profile)\.html$/.test(p) ? p : "";
  }
  function toLogin(next) {
    location.replace(root + "pages/public/login.html" + (next ? "?next=" + encodeURIComponent(next) : ""));
  }

  // Guest pages need a signed-in guest: send visitors to Sign in, then back here
  if (access === "guest" && !signedIn) {
    toLogin(page || "pass.html");
    return;
  }
  if (access === "visitor" && signedIn) {
    location.replace(root + "pages/guest/" + (nextPage() || "pass.html"));
    return;
  }
  // After a password reset, the guest must choose a new password first
  if (access === "guest" && signedIn && STORE.guestMustChange() && page !== "profile.html") {
    location.replace(root + "pages/guest/profile.html");
    return;
  }

  window.KUND_SESSION = { signedIn: signedIn, guestId: signedIn ? (STORE.guestId() || null) : null };
  if (signedIn) html.classList.add("is-guest-signed-in"); // hides [data-visitor-only] links

  /* ---------- The server confirms the sign-in, and gives the active year ---------- */
  var year = null;
  function fillYears() {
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

  if (API) {
    API.session().then(function (s) {
      if (s.offline) return;                                   // can't tell: keep the page as it is
      year = s.year || null;
      if (document.readyState !== "loading") fillYears();
      var g = s.guest;
      if (signedIn && (!g || g.id !== STORE.guestId())) {
        // Signed out on the server (signed out elsewhere, expired, or deactivated)
        signOutHere();
        if (access === "guest") { toLogin(page); return; }
        location.reload();
        return;
      }
      if (g) {
        STORE.setGuestMustChange(g.mustChangePassword);
        if (access === "guest" && g.mustChangePassword && page !== "profile.html") location.replace(root + "pages/guest/profile.html");
      }
    });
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

  // Sign out: end the session on the server, then follow the link
  document.addEventListener("click", function (event) {
    var link = event.target.closest && event.target.closest("[data-guest-signout]");
    if (!link) return;
    event.preventDefault();
    var go = function () { signOutHere(); window.location.href = link.href || root + "pages/public/login.html"; };
    if (API) API.post("guest/logout", {}).then(go); else go();
  });

  /* ---------- Sign-in form ---------- */
  document.addEventListener("submit", function (event) {
    var form = event.target.closest && event.target.closest("[data-guest-login]");
    if (!form) return;
    event.preventDefault();
    var idField = form.querySelector("[name=identifier]"), pw = form.querySelector("[name=password]");
    var error = form.parentNode.querySelector("[data-login-error]");
    var text = error && error.querySelector("[data-login-error-text]");
    var button = form.querySelector('[type="submit"]');
    if (error) error.hidden = true;
    if (!API) return;
    if (button) { button.disabled = true; button.setAttribute("aria-busy", "true"); }
    API.post("guest/login", { identifier: (idField && idField.value || "").trim(), password: pw ? pw.value : "" }).then(function (r) {
      if (button) { button.disabled = false; button.removeAttribute("aria-busy"); }
      if (r.ok && r.data.guest) {
        STORE.signInGuest(r.data.guest.id);
        STORE.setGuestMustChange(r.data.guest.mustChangePassword);
        window.location.href = r.data.guest.mustChangePassword ? root + "pages/guest/profile.html"
          : nextPage() ? root + "pages/guest/" + nextPage() : form.getAttribute("action");
        return;
      }
      if (text) text.textContent = r.data.error.message;
      if (error) error.hidden = false;
      if (pw) { pw.value = ""; pw.focus(); }
    });
  });

  /* ---------- Profile: change password ---------- */
  if (page === "profile.html" && signedIn) {
    document.addEventListener("DOMContentLoaded", function () {
      var form = document.querySelector("form[data-password-form]");
      if (!form) return;
      form.removeAttribute("data-preview");
      var box = document.querySelector("[data-must-change]");
      var forced = STORE.guestMustChange();
      if (box && forced) box.hidden = false;
      if (forced) form.querySelector("#pw-current").focus();
      function say(msg) { if (window.KUND && window.KUND.toast) window.KUND.toast(msg); }
      form.addEventListener("submit", function (event) {
        event.preventDefault();
        if (!form.reportValidity() || !API) return;
        var current = form.querySelector("#pw-current").value, next = form.querySelector("#pw-new").value;
        if (next !== form.querySelector("#pw-confirm").value) { say("The new passwords don't match."); return; }
        if (next.length < 8 || !/[A-Za-z]/.test(next) || !/\d/.test(next)) { say("The password needs at least 8 characters, with a letter and a digit."); return; }
        if (next === current) { say("Choose a password that is different from the current one."); return; }
        var button = form.querySelector('[type="submit"]');
        if (button) button.disabled = true;
        API.post("guest/password", { current: current, password: next }).then(function (r) {
          if (button) button.disabled = false;
          if (!r.ok) { say(r.data.error.message); return; }
          form.reset();
          STORE.setGuestMustChange(false);
          if (box) box.hidden = true;
          say("Your password has been changed.");
          if (forced) setTimeout(function () { window.location.href = "pass.html"; }, 1200);
        });
      });
    });
  }
})();
