/**
 * store.js — the one place page scripts read and write browser storage.
 *
 * Phase 1: everything lives in this browser (localStorage). The test database
 * itself is js/admin/db.js (KUND_DB); this file is for the public and guest pages,
 * which don't load db.js, and for small bits of state outside the database
 * (the guest's signed-in flag, pop-up notices, draw records).
 *
 * Phase 2: replace the bodies of these functions with server calls and sessions.
 * The pages keep calling the same names.
 *
 * Loaded in <head> on every page, right after the language files.
 */
(function () {
  "use strict";

  var DB_KEY = "kund-db";              // the test database (js/admin/db.js)
  var GUEST_KEY = "kund-guest";        // "1" while a guest is signed in (js/session.js)
  var GUEST_ID_KEY = "kund-guest-id";  // the signed-in guest's Guest ID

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
    /** Save the whole test database (only js/session.js does this, for a guest's own password). */
    writeDB: function (data) { return setJSON(DB_KEY, data); },
    /** Guest session */
    guestSignedIn: function () { return get(GUEST_KEY) === "1"; },
    guestId: function () { return get(GUEST_ID_KEY); },
    signInGuest: function (id) { set(GUEST_KEY, "1"); if (id) set(GUEST_ID_KEY, id); },
    /** Sign the guest out; with an id, only if that guest is the one signed in. */
    signOutGuest: function (id) {
      if (id && get(GUEST_ID_KEY) !== id) return;
      remove(GUEST_KEY);
      remove(GUEST_ID_KEY);
    }
  };
})();
