/**
 * access.js — the staff portal's page permissions, the sections switched off for now, and the
 * event year a staff page shows. Loaded on every staff page before kit.js and staff-session.js.
 *
 * Permissions: the same list as server/lib/permissions.php (the server checks every request;
 * this list only decides the menu and which pages open):
 *   Administrator = everything; IT Desk = every section except Event content (Programme,
 *   Announcements) and System (Staff accounts, Activity log, Event settings).
 *
 * Event years: the active year and its game limits come from the server (GET /api/session,
 * remembered here by staff-session.js). Staff can view a past year's records (Event settings →
 * View records); the chosen year is kept for this browser tab (sessionStorage) and sent to the
 * server as ?year=…, which answers read-only for a past year and refuses changes to it.
 */
(function () {
  "use strict";

  // Pages IT Desk may open; every other staff page is for administrators only
  var PAGE_ROLES = {};
  [
    "dashboard",                                                        // Overview
    "reception", "it-desk", "awards",                                   // Event desks
    "draw", "winners", "ranks",                                         // Ceremony & ranks
    "registrations", "guests",                                          // People
    "gallery-photos", "gallery-albums", "gallery-categories", "photo-approval"  // Gallery library
  ].forEach(function (id) { PAGE_ROLES[id] = "admin itdesk"; });
  var HOME = { admin: "dashboard.html", itdesk: "dashboard.html" };

  /* Sections turned off for now: NOT deleted — their pages and scripts stay as they are. For
   * every role a section listed here is left out of the menu, links to it are hidden, and
   * opening its page goes to the home page (js/admin/staff-session.js). The server refuses
   * them too (server/lib/permissions.php, KUND_SECTIONS_OFF). They are not connected to the
   * server yet: bringing one back means building its server part first. */
  var SECTIONS_OFF = [
    "it-desk",   // IT Desk results (pages/staff/it-desk.html) — off since December 2026
    "awards"     // Awards (pages/staff/awards.html) — off since December 2026
  ];

  var STATE_KEY = "kund-event-state";   // localStorage: {year, games, years} from the server
  var VIEW_KEY = "kund-view-year";      // sessionStorage: a past year this tab is viewing
  var DEFAULT_GAMES = { max: 6, wins: 4 };

  function readState() {
    try { var s = JSON.parse(window.localStorage.getItem(STATE_KEY) || "null"); return s && typeof s === "object" ? s : {}; } catch (e) { return {}; }
  }
  function writeState(s) { try { window.localStorage.setItem(STATE_KEY, JSON.stringify(s)); } catch (e) { /* storage blocked */ } }
  function viewed() {
    var v = null;
    try { v = parseInt(window.sessionStorage.getItem(VIEW_KEY), 10); } catch (e) { v = null; }
    var s = readState();
    var known = (s.years || []).indexOf(v) !== -1;
    return known && v !== s.year ? v : null;
  }

  var api = {
    SECTIONS_OFF: SECTIONS_OFF.slice(),
    sectionOff: function (pageId) { return SECTIONS_OFF.indexOf(pageId) !== -1; },
    /** May this role open the page (body data-nav)? */
    canOpen: function (pageId, role) {
      return role === "admin" || (PAGE_ROLES[pageId] || "").split(" ").indexOf(role) !== -1;
    },
    homeFor: function (role) { return HOME[role] || "dashboard.html"; },
    /** The active event year (null until the server has answered once). */
    get ACTIVE_YEAR() { return readState().year || null; },
    /** The year this page shows: a past year while viewing one, otherwise the active year. */
    get YEAR() { return viewed() || readState().year || null; },
    /** Viewing a past year: its records can't be changed. */
    readOnly: function () { return viewed() !== null; },
    /** View a past year's records; null (or the active year) = back to the active year. */
    setViewYear: function (year) {
      try {
        if (year && year !== readState().year) window.sessionStorage.setItem(VIEW_KEY, String(year));
        else window.sessionStorage.removeItem(VIEW_KEY);
      } catch (e) { /* ignore */ }
    },
    /** The active year's game limits {max, wins}. */
    gameRules: function () {
      var g = readState().games;
      return g && g.max > 0 && g.wins > 0 ? { max: g.max, wins: g.wins } : DEFAULT_GAMES;
    },
    /**
     * Remember what the server said: {year, games} (session) and/or {years: [2026, 2025…]}
     * (Event settings). Returns true when the active year or game limits changed, so the page
     * can load again with them.
     */
    remember: function (info) {
      if (!info) return false;
      var s = readState(), before = JSON.stringify([s.year, s.games]);
      if (info.year !== undefined) s.year = info.year;
      if (info.games) s.games = { max: info.games.max, wins: info.games.wins };
      if (info.years) s.years = info.years.slice();
      writeState(s);
      return JSON.stringify([s.year, s.games]) !== before;
    }
  };

  // Browsers that used the Phase 1 stand-in database: its copy is no longer used, remove it
  try { window.localStorage.removeItem("kund-db"); } catch (e) { /* ignore */ }

  window.KUND_ACCESS = api;
})();
