/**
 * session.js — guest signed-in state (phase 1 stand-in for a real server session).
 * Loaded synchronously in <head>, after i18n, so it runs before the page is shown.
 *
 * Each public/guest page says who it is for on <html data-page-access="...">:
 *   guest    My pass, Rewards, My photos, Profile — opening one marks the guest as signed in
 *   visitor  Home, Sign in, Register — a signed-in guest is sent to My pass instead
 *   shared   Programme, Gallery, Album, Not found — include.js loads the guest header
 *            (and phone tab bar) when signed in, the public header otherwise
 *
 * While signed in, [data-visitor-only] items (footer Register / Guest sign in) are hidden.
 * Any [data-guest-signout] link clears the state. Phase 2 replaces the stored flag
 * with the server session; the page markup stays the same.
 */
(function () {
  "use strict";

  var KEY = "kund-guest";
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
    } catch (e) { /* storage unavailable: stays signed out */ }
  }

  if (access === "guest") write(true);
  var signedIn = read();

  window.KUND_SESSION = { signedIn: signedIn };
  if (signedIn) html.classList.add("is-guest-signed-in"); // hides [data-visitor-only] links

  if (access === "visitor" && signedIn) {
    location.replace(root + "pages/guest/pass.html");
    return;
  }

  document.addEventListener("click", function (event) {
    if (event.target.closest && event.target.closest("[data-guest-signout]")) write(false);
  });
})();
