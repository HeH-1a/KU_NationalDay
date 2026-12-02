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
    var id = normaliseId((form.querySelector("[name=identifier]") || {}).value);
    write(true);
    try { window.localStorage.setItem(ID_KEY, id || SAMPLE_ID); } catch (e) { /* ignore */ }
    window.location.href = nextPage() ? root + "pages/guest/" + nextPage() : form.getAttribute("action");
  });
})();
