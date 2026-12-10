/**
 * store.js — the one place page scripts read and write browser storage.
 *
 * The browser stand-in database is js/admin/db.js (KUND_DB) until Phase 2 Stage 3; this file
 * is for the public and guest pages, which don't load db.js, and for small bits of state
 * outside the database (pop-up notices, draw records), plus a copy of the guest's sign-in
 * (Guest ID, "must change password") so pages open at once. The sign-in itself is the server
 * session: js/session.js confirms the copy with the server on every page load.
 *
 * Loaded in <head> on every page, right after the language files.
 */
(function () {
  "use strict";

  var DB_KEY = "kund-db";              // the test database (js/admin/db.js)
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
    /** The whole test database, read-only use (null when there is none yet). */
    readDB: function () { return getJSON(DB_KEY, null); },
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
