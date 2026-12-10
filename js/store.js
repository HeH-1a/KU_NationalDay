/**
 * store.js — the one place page scripts read and write browser storage.
 *
 * All the data lives on the server. The browser keeps only a copy of the guest's sign-in
 * (Guest ID, "must change password") so pages open at once; the sign-in itself is the server
 * session, and js/session.js confirms the copy with the server on every page load.
 *
 * Loaded in <head> on every page, right after the language files.
 */
(function () {
  "use strict";

  var GUEST_KEY = "kund-guest";        // "1" while a guest is signed in (js/session.js)
  var GUEST_ID_KEY = "kund-guest-id";  // the signed-in guest's Guest ID
  var MUST_CHANGE_KEY = "kund-guest-must-change";  // "1" until a reset password is changed

  function get(key) {
    try { return window.localStorage.getItem(key); } catch (e) { return null; }   // storage blocked
  }
  function set(key, value) {
    try { window.localStorage.setItem(key, value); return true; } catch (e) { return false; }
  }
  function remove(key) {
    try { window.localStorage.removeItem(key); } catch (e) { /* storage blocked: nothing to remove */ }
  }
  function getJSON(key, fallback) {
    try { var v = JSON.parse(get(key) || "null"); return v == null ? fallback : v; } catch (e) { return fallback; }
  }
  function setJSON(key, value) { return set(key, JSON.stringify(value)); }

  window.KUND_STORE = {
    get: get,
    set: set,
    remove: remove,
    getJSON: getJSON,
    setJSON: setJSON,
    /** Guest session */
    guestSignedIn: function () { return get(GUEST_KEY) === "1"; },
    guestId: function () { return get(GUEST_ID_KEY); },
    signInGuest: function (id) { set(GUEST_KEY, "1"); if (id) set(GUEST_ID_KEY, id); },
    guestMustChange: function () { return get(MUST_CHANGE_KEY) === "1"; },
    setGuestMustChange: function (on) { if (on) set(MUST_CHANGE_KEY, "1"); else remove(MUST_CHANGE_KEY); },
    /** Sign the guest out; with an id, only if that guest is the one signed in. */
    signOutGuest: function (id) {
      if (id && get(GUEST_ID_KEY) !== id) return;
      remove(GUEST_KEY);
      remove(GUEST_ID_KEY);
      remove(MUST_CHANGE_KEY);
    }
  };
})();
