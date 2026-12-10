/**
 * db.js — PHASE 1 TEST DATABASE for the staff control panel (browser only).
 *
 * Every admin page reads from and writes to this store, so actions really work and
 * changes show up across pages and survive a reload. It is a stand-in for the Phase 2
 * PHP + MySQL server: the page scripts call KUND_DB the way they will call the API.
 *
 * PHASE 2: the sample data has been removed (Stage 1); every table starts empty. This browser
 * stand-in is replaced by the server API in Stage 3 and deleted in Stage 4.
 *
 * Storage: localStorage "kund-db".
 * Tables are added per batch; a table missing from saved data is filled from the seed,
 * without touching tables that already hold test changes.
 *
 * EVENT YEARS (data version 2)
 *  - "events": one row per National Day year { year, status: active | inactive }. Exactly one
 *    year is active; it decides where new records go. Changing it never deletes or edits
 *    the records of other years.
 *  - Guests (and their permanent Guest IDs) belong to no year. What a guest does in one
 *    year — check-in, game results, award — is a "participation" row { guest, year, ... }.
 *    all("guests") / get("guests") add the viewed year's checkIn, played, won and award to
 *    each guest, and update("guests") saves those four fields in the active year's row, so
 *    the page scripts keep working unchanged.
 *  - Year tables (registrations, draws, winners, participation, consents, games):
 *    every row has a "year"; all() returns the viewed year only, and insert() stamps the
 *    active year.
 *  - The gallery does not follow the active year: albums, gallery photos and guest photos
 *    from every year always show. A guest photo only keeps its year as a label.
 *  - Staff can view a past year (Event settings → View records). While they do, every
 *    insert / update / remove is refused: past events are read-only.
 *  - Data saved in this browser during Phase 1 (versions 1 and 2, full of sample records) is
 *    discarded on load: the database starts empty (version 3).
 *
 * GAME RESULTS (IT Desk) are entered as totals counted from the guest's physical game tickets:
 * setResults() saves games played and games won for the active year. The desk sends the totals
 * it showed, and the save is refused if another desk changed them in the meantime, so desks
 * never overwrite each other unseen. Only checked-in guests can have results; only the Event desks
 * roles (administrators and IT Desk) can save them. Older one-game rows in "games" are kept.
 *
 * GUEST IDs are permanent and never given to anyone else: "lastGuestId" remembers the highest
 * number ever issued, so deleting the newest guest doesn't free their number. A guest can only
 * be deleted while nothing is recorded for them (guestLinks); otherwise they are deactivated.
 *
 * Phase 2: the same design as MySQL tables (event_years, participation with a foreign key to
 * guests and a UNIQUE (guest_id, year)); year switching in one transaction on the server.
 */
(function () {
  "use strict";

  var KEY = "kund-db";
  var VIEW_KEY = "kund-view-year";
  var GAME_DEFAULTS = { max: 6, wins: 4 };  // per event year; changed in Event settings (gameRules)         // sessionStorage: a past year staff are viewing
  var YEAR = 2026;                         // the first event year (the active year when the database is new)
  var READ_ONLY = "KUND_READ_ONLY";       // error message when a past year is changed
  // Tables whose rows belong to one event year
  var SCOPED = { registrations: 1, draws: 1, winners: 1, participation: 1, consents: 1, games: 1 };
  // Tables that keep the year as a label only (every year's rows always show)
  var LABELLED = { guestPhotos: 1 };
  // A guest's per-year fields (kept in "participation", not on the guest)
  var PART = ["checkIn", "played", "won", "award"];
  // Photo consent text version (js/pages/photos.js shows the same version)
  var CONSENT_VERSION = "photo-consent-2026-1";

  /* ---------- Empty database (Phase 2: no sample data) ----------
   * Every table starts empty. Only the active event year exists, so new records have a year.
   * The real data lives in MySQL from Stage 3 on; this browser stand-in is removed in Stage 4. */
  var DATA_VERSION = 3;                    // 3 = Phase 2: no sample data
  function fresh() {
    return {
      version: DATA_VERSION, lastGuestId: 0,
      guests: [], registrations: [], staff: [], winners: [], draws: [], activities: [],
      announcements: [], categories: [], albums: [], photos: [], games: [], guestPhotos: [],
      activity: [], participation: [], consents: [], settings: [],
      events: [{ id: String(YEAR), year: YEAR, status: "active", created: "2026-12-10T00:00" }]
    };
  }

  /* ---------- Storage ---------- */
  var data;
  function load() {
    var raw = null;
    try { raw = window.localStorage.getItem(KEY); } catch (e) { raw = null; }
    try { data = JSON.parse(raw || "null"); } catch (e) { data = null; }
    // Nothing saved, or Phase 1 data (sample records): start empty. Phase 1 data is not kept.
    if (!data || typeof data !== "object" || (data.version || 1) < DATA_VERSION) {
      // Removed first: save() keeps the latest saved staff table, which must not survive here
      try { window.localStorage.removeItem(KEY); } catch (e) { /* ignore */ }
      data = fresh(); save();
      // Phase 1 leftovers kept outside this database (old backup, pop-up notices, draw records)
      ["kund-db-backup-v1", "kund-notices", "kund-draw", "kund-draw-decisions"].forEach(function (k) {
        try { window.localStorage.removeItem(k); } catch (e) { /* ignore */ }
      });
      return;
    }
    var seedData = fresh(), changed = false;
    Object.keys(seedData).forEach(function (t) {        // tables added in later batches
      if (!(t in data)) { data[t] = seedData[t]; changed = true; }
    });
    // The Reception staff role was retired (December 2026): its accounts become IT Desk accounts
    (data.staff || []).forEach(function (s) {
      if (s.role === "reception") { s.role = "itdesk"; changed = true; staffChanged = true; }
    });
    if (changed) save();
  }
  function save() {
    keepLatestStaff();
    staffChanged = false;
    try { window.localStorage.setItem(KEY, JSON.stringify(data)); } catch (e) { /* storage full or blocked */ }
  }
  // Save that reports failure (used where a failed save must undo the change)
  function saveStrict() {
    keepLatestStaff();
    staffChanged = false;
    try { window.localStorage.setItem(KEY, JSON.stringify(data)); return true; } catch (e) { return false; }
  }
  load();

  /* ---------- Event years ---------- */
  function v2() { return (data.version || 1) >= 2; }
  function activeYear() {
    var a = (data.events || []).filter(function (e) { return e.status === "active"; })[0];
    return a ? a.year : YEAR;
  }
  // Staff pages may view a past year (sessionStorage); guest pages always use the active year
  var STAFF_PAGE = !!(document.body && document.body.classList.contains("layout-staff"));
  function viewYear() {
    if (!STAFF_PAGE || !v2()) return activeYear();
    var v = null;
    try { v = parseInt(window.sessionStorage.getItem(VIEW_KEY), 10); } catch (e) { v = null; }
    var known = (data.events || []).some(function (e) { return e.year === v; });
    return known ? v : activeYear();
  }
  function readOnly() { return viewYear() !== activeYear(); }
  function guard() { if (readOnly()) throw new Error(READ_ONLY); }
  /* ---------- Staff permissions: ONE list for the whole staff portal ----------
   * Two roles: admin (everything) and itdesk (every section except "Event content" —
   * Programme, Announcements — and "System" — Staff accounts, Activity log, Event settings).
   * The former Reception role was retired; its accounts are converted to IT Desk on load.
   * The menu, page access (js/admin/staff-session.js) and every save in this test database
   * check this list. Phase 2: the server checks the same list on every request.
   *
   * The signed-in person's role is read from the saved staff table at the moment of each
   * check, so a role change or deactivation made in another tab counts at once.
   * Not signed in on a staff page = no role (nothing may be saved; staff-session.js sends the
   * page to sign-in); guest pages (no staff session) may only save their own photos and consent. */
  var PAGE_ROLES = {};                                                  // pages not listed: admin only
  [
    "dashboard",                                                        // Overview
    "reception", "it-desk", "awards",                                   // Event desks
    "draw", "winners", "ranks",                                         // Ceremony & ranks
    "registrations", "guests",                                          // People
    "gallery-photos", "gallery-albums", "gallery-categories", "photo-approval"  // Gallery library
  ].forEach(function (id) { PAGE_ROLES[id] = "admin itdesk"; });
  // Tables IT Desk may save (the sections above). Event content and System tables stay admin only.
  var ITDESK_TABLES = ["registrations", "guests", "draws", "winners", "photos", "albums", "categories", "guestPhotos"];
  // Settings IT Desk may save: rank thresholds (Ranks page). Event settings stay admin only.
  var ITDESK_SETTINGS = ["ranks"];
  var HOME = { admin: "dashboard.html", itdesk: "dashboard.html" };
  /* ---------- Staff sections turned off for now ----------
   * Temporarily deactivated, NOT deleted: their pages, scripts, data and the permissions
   * above stay as they are. For every role (and when not signed in), a section listed here
   * is left out of the menu, links to its page are hidden, and opening the page by its
   * address goes to the role's home page (js/admin/staff-session.js).
   * To bring a section back, remove its page id from this list. */
  var SECTIONS_OFF = [
    "it-desk",   // IT Desk results (pages/staff/it-desk.html) — off since December 2026
    "awards"     // Awards (pages/staff/awards.html) — off since December 2026
  ];
  var DENIED = "Your role can't make this change.";
  var staffChanged = false;                     // the next save carries this page's own staff change

  function savedStaff() {
    try { var d = JSON.parse(window.localStorage.getItem(KEY) || "null"); return d && d.staff ? d.staff : null; } catch (e) { return null; }
  }
  // A page opened before a role change must not put the old staff table back when it saves
  function keepLatestStaff() {
    if (staffChanged) return;
    var latest = savedStaff();
    if (latest) data.staff = latest;
  }
  // The signed-in staff member (null = not signed in). Confirmed by the server on every page
  // load (js/admin/staff-session.js); the server checks the role again on every request.
  function staffNow() {
    var s = window.KUND_STAFF, me = s && s.current;
    return me ? { id: me.id, name: me.name, username: me.username, role: me.role, active: true } : null;
  }
  // "admin" | "itdesk" | "guest" (guest pages) | null (signed-in account no longer active)
  function role() {
    if (!STAFF_PAGE) return "guest";
    var me = staffNow();                         // not signed in = no role: nothing may be saved
    return me && me.active ? me.role : null;
  }
  function isAdmin() { return role() === "admin"; }
  function canOpen(pageId, r) {
    r = r === undefined ? role() : r;
    return r === "admin" || (PAGE_ROLES[pageId] || "").split(" ").indexOf(r) !== -1;
  }
  // May the signed-in role make this save? (op: insert | update | remove; row = the saved row)
  function canWrite(table, op, row, changes) {
    var r = role();
    if (r === "admin") return true;
    if (r === "guest") return table === "consents" || (table === "guestPhotos" && (op === "insert" || op === "remove"));
    // IT Desk: every section except Event content and System — full control of those sections' tables
    if (r === "itdesk") return ITDESK_TABLES.indexOf(table) !== -1;
    return false;                                                                         // inactive or unknown role
  }
  function requireWrite(table, op, row, changes) {
    if (canWrite(table, op, row, changes)) return;
    var me = staffNow();
    api.log("staff.access_denied", me ? me.username || me.id : "", table + "." + op);
    throw new Error(role() === null ? "Your staff account is no longer active. Sign in again." : DENIED);
  }
  // Staff accounts: at least one active administrator must remain, and nobody changes their own role
  function checkStaffChange(id, changes, removing) {
    var rows = (data.staff || []).map(function (s) {
      if (s.id !== id) return s;
      return removing ? null : Object.assign({}, s, changes);
    }).filter(Boolean);
    if (!rows.some(function (s) { return s.role === "admin" && s.active; })) throw new Error("At least one active administrator is required.");
    var me = staffNow();
    if (me && me.id === id && (removing || (changes.role && changes.role !== me.role) || changes.active === false)) {
      throw new Error("You can't deactivate yourself or remove your own administrator role.");
    }
  }
  function partRow(guestId, year) {
    return (data.participation || []).filter(function (p) { return p.guest === guestId && p.year === year; })[0] || null;
  }
  function decorate(g, year) {
    var p = partRow(g.id, year) || {};
    g.checkIn = p.checkIn || null; g.played = p.played || 0; g.won = p.won || 0; g.award = p.award || null;
    if (p.resultsAt) g.resultsAt = p.resultsAt;
    g.attendance = attendedYears(g);
    return g;
  }
  // National Days attended = years added by an administrator + every year with a check-in record.
  // One source for ranks (Ranks page, Reception, Guest detail) so they always agree.
  function attendedYears(g) {
    var years = (g.attendance || []).slice();
    (data.participation || []).forEach(function (r) {
      if (r.guest === g.id && r.checkIn && years.indexOf(r.year) === -1) years.push(r.year);
    });
    return years.sort(function (a, b) { return a - b; });
  }
  // Save a guest's per-year fields in the ACTIVE year's participation row
  function writePart(guestId, changes) {
    var y = activeYear(), p = partRow(guestId, y);
    var has = PART.some(function (f) { return f in changes; });
    if (!has) return;
    if (!p) {
      p = { id: guestId + "@" + y, guest: guestId, year: y, checkIn: null, played: 0, won: 0, award: null };
      data.participation = data.participation || [];
      data.participation.push(p);
    }
    PART.forEach(function (f) { if (f in changes) p[f] = changes[f]; });
  }
  function splitGuest(row) {
    var rest = {}, part = {};
    Object.keys(row).forEach(function (k) { if (PART.indexOf(k) === -1) rest[k] = row[k]; else part[k] = row[k]; });
    return { rest: rest, part: part };
  }

  /* ---------- Helpers ---------- */
  function clone(x) { return JSON.parse(JSON.stringify(x)); }
  function idNumber(id) { return parseInt(String(id || "").replace(/\D/g, ""), 10) || 0; }
  // Highest Guest ID number ever issued (kept even when that guest is deleted)
  function issuedMax() {
    return (data.guests || []).reduce(function (m, r) { return Math.max(m, idNumber(r.id)); }, Math.max(1000, data.lastGuestId || 0));
  }
  function tick() { data.seq = (data.seq || 0) + 1; return data.seq; }
  function nowIso() {
    var d = new Date(), p = function (n) { return ("0" + n).slice(-2); };
    return d.getFullYear() + "-" + p(d.getMonth() + 1) + "-" + p(d.getDate()) + "T" + p(d.getHours()) + ":" + p(d.getMinutes());
  }

  var api = {
    actor: "Event Administrator",           // replaced by the signed-in staff member's name (staff-session.js)
    /** Rows of a table; year tables return the viewed year only, guests get that year's results. */
    all: function (table) {
      var rows = data[table] || [];
      if (!v2()) return clone(rows);
      var y = viewYear();
      if (SCOPED[table]) rows = rows.filter(function (r) { return r.year === y; });
      var out = clone(rows);
      if (table === "guests") out.forEach(function (g) { decorate(g, y); });
      return out;
    },
    /** Every year's rows of a year table (history views). */
    allYears: function (table) { return clone(data[table] || []); },
    get: function (table, id) {
      var row = (data[table] || []).filter(function (r) { return r.id === id; })[0];
      if (!row) return null;
      var out = clone(row);
      if (table === "guests" && v2()) decorate(out, viewYear());
      return out;
    },
    // Every insert/update stamps "touched" (an increasing number), so lists can show
    // the most recent activity first even though sample times are on event day.
    insert: function (table, row) {
      if (v2()) guard();
      requireWrite(table, "insert", null, row);
      if (table === "staff") { keepLatestStaff(); checkStaffChange(null, {}, false); staffChanged = true; }
      var copy = clone(row);
      if (v2() && table === "guestPhotos") requireConsent(copy);
      if (v2() && (SCOPED[table] || LABELLED[table])) copy.year = activeYear();
      if (v2() && table === "guests") { var s = splitGuest(copy); copy = s.rest; writePart(copy.id, s.part); }
      if (table === "guests") data.lastGuestId = Math.max(issuedMax(), idNumber(copy.id));
      copy.touched = tick();
      data[table] = data[table] || []; data[table].unshift(copy); save();
      return table === "guests" && v2() ? decorate(clone(copy), activeYear()) : clone(copy);
    },
    // keepOrder: change the row without moving it up the "recent" lists (e.g. a password reset)
    update: function (table, id, changes, keepOrder) {
      if (v2()) guard();
      if (table === "staff") keepLatestStaff();
      var row = (data[table] || []).filter(function (r) { return r.id === id; })[0];
      if (!row) return null;
      requireWrite(table, "update", row, changes);
      if (table === "staff") { checkStaffChange(id, changes, false); staffChanged = true; }
      var c = changes;
      if (v2() && table === "guests") {
        // A year with a check-in record stays attended (only this year's check-in can be undone)
        if (changes.attendance) {
          attendedYears(row).forEach(function (y) {
            var p = partRow(id, y), undoing = y === activeYear() && changes.checkIn === null;
            if (changes.attendance.indexOf(y) === -1 && p && p.checkIn && !undoing) throw new Error("Year " + y + " has a check-in record and can't be removed.");
          });
        }
        var s = splitGuest(changes); c = s.rest; writePart(id, s.part);
      }
      if (v2() && (SCOPED[table] || LABELLED[table])) { c = clone(c); delete c.year; }   // a record never moves to another year
      for (var k in c) row[k] = c[k];
      if (!keepOrder) row.touched = tick();
      save();
      return api.get(table, id);
    },
    remove: function (table, id) {
      if (v2()) guard();
      if (table === "staff") keepLatestStaff();
      var existing = (data[table] || []).filter(function (r) { return r.id === id; })[0];
      requireWrite(table, "remove", existing, null);
      if (table === "staff") { checkStaffChange(id, {}, true); staffChanged = true; }
      // A guest with anything recorded is never deleted (deactivate instead)
      if (table === "guests" && api.guestLinks(id).length) throw new Error("This guest has records and can't be deleted.");
      data[table] = (data[table] || []).filter(function (r) { return r.id !== id; });
      // Deleting a guest also deletes their results in every year (as before event years)
      if (v2() && table === "guests") data.participation = (data.participation || []).filter(function (p) { return p.guest !== id; });
      save();
    },

    /* ----- Event years ----- */
    /** All event years, newest first: { year, status }. */
    events: function () { return clone(data.events || []).sort(function (a, b) { return b.year - a.year; }); },
    get ACTIVE_YEAR() { return activeYear(); },
    /** The year pages show (a past year while staff view its records, else the active year). */
    get YEAR() { return viewYear(); },
    readOnly: readOnly,
    READ_ONLY: READ_ONLY,
    /** View a past year's records (staff); null or the active year = back to the active year. */
    setViewYear: function (year) {
      try {
        if (year && year !== activeYear()) window.sessionStorage.setItem(VIEW_KEY, String(year));
        else window.sessionStorage.removeItem(VIEW_KEY);
      } catch (e) { /* ignore */ }
    },
    /** Add an event year (inactive). Administrators only. → { ok, error } */
    addYear: function (year) {
      if (!isAdmin()) return { ok: false, error: "Only administrators can change event settings." };
      if (!v2()) return { ok: false, error: "The test database could not be updated for event years." };
      if (typeof year !== "number" || year % 1 !== 0 || year < 2000 || year > 2100) return { ok: false, error: "Enter a year between 2000 and 2100." };
      if ((data.events || []).some(function (e) { return e.year === year; })) return { ok: false, error: "That event year already exists." };
      var before = clone(data.events || []);
      data.events = before.concat({ id: String(year), year: year, status: "inactive", created: nowIso() });
      if (!saveStrict()) { data.events = before; return { ok: false, error: "The year couldn't be saved. Nothing was changed." }; }
      api.log("event.year_added", String(year), "Inactive");
      return { ok: true };
    },
    /** Make one year active and every other year inactive, all at once. Administrators only. */
    activateYear: function (year) {
      if (!isAdmin()) return { ok: false, error: "Only administrators can change event settings." };
      if (!v2()) return { ok: false, error: "The test database could not be updated for event years." };
      var before = clone(data.events || []);
      if (!before.some(function (e) { return e.year === year; })) return { ok: false, error: "That event year doesn't exist." };
      var previous = activeYear();
      if (previous === year) return { ok: false, error: "That year is already the active event." };
      var next = before.map(function (e) { var c = clone(e); c.status = e.year === year ? "active" : "inactive"; return c; });
      if (next.filter(function (e) { return e.status === "active"; }).length !== 1) return { ok: false, error: "Nothing was changed." };
      data.events = next;
      if (!saveStrict()) { data.events = before; return { ok: false, error: "The change couldn't be saved. Nothing was changed." }; }
      api.setViewYear(null);
      api.log("event.year_activated", String(year), previous + " is now inactive");
      return { ok: true, previous: previous };
    },
    /** Record counts for one year (Event settings). Reads only. */
    yearSummary: function (year) {
      function n(t, f) { return (data[t] || []).filter(function (r) { return r.year === year && (!f || f(r)); }).length; }
      return {
        registrations: n("registrations"),
        checkIns: n("participation", function (p) { return !!p.checkIn; }),
        results: n("participation", function (p) { return p.played > 0; }),
        awards: n("participation", function (p) { return !!p.award; }),
        winners: n("winners"),
        draws: n("draws"),
        photos: n("guestPhotos")
      };
    },
    /** One guest's records in every year, newest first (guest history). */
    /** National Days a guest attended (added years + years with a check-in), oldest first. */
    attendedYears: function (guestId) {
      var g = (data.guests || []).filter(function (r) { return r.id === guestId; })[0];
      return g ? attendedYears(g) : [];
    },
    participation: function (guestId) {
      return clone((data.participation || []).filter(function (p) { return p.guest === guestId; })).sort(function (a, b) { return b.year - a.year; });
    },

    /* ----- Game results (IT Desk): one game at a time ----- */
    /**
     * Game limits for an event year (Event settings): the most games a guest can play, and the
     * wins needed for an award. Defaults: 6 games, 4 wins. → { max, wins }
     */
    gameRules: function (year) {
      var r = api.setting("games:" + (year || viewYear()), null) || {};
      return { max: r.max > 0 ? r.max : GAME_DEFAULTS.max, wins: r.wins > 0 ? r.wins : GAME_DEFAULTS.wins };
    },
    /** Save the active year's game limits (administrators only). → { ok, error } */
    setGameRules: function (max, wins) {
      guard();
      if (!isAdmin()) return { ok: false, error: "Only an administrator can change the game limits." };
      max = parseInt(max, 10); wins = parseInt(wins, 10);
      if (!(max >= 1 && max <= 50)) return { ok: false, error: "Maximum games must be a whole number from 1 to 50." };
      if (!(wins >= 1 && wins <= max)) return { ok: false, error: "Wins needed can't be more than the maximum games." };
      api.setSetting("games:" + activeYear(), { max: max, wins: wins });
      api.log("settings.games", String(activeYear()), "Up to " + max + " games · " + wins + " wins for an award");
      return { ok: true };
    },
    /**
     * Save a guest's totals for the active year: games played and games won, counted from their
     * physical game tickets. "expected" is { played, won } as the desk last showed them: if
     * another desk changed them since, nothing is saved. → { ok, error, unchanged }
     * Refused when: viewing a past year, the guest is inactive or not checked in this year, the
     * numbers are not whole numbers within the year's maximum games, or the role is not
     * administrator or IT Desk.
     */
    setResults: function (guestId, played, won, expected) {
      guard();
      if (["admin", "itdesk"].indexOf(role()) === -1) return { ok: false, error: DENIED };
      var g = (data.guests || []).filter(function (r) { return r.id === guestId; })[0];
      if (!g) return { ok: false, error: "No guest with that Guest ID." };
      if (!g.active) return { ok: false, error: "This guest is inactive — results can't be recorded." };
      var p = partRow(guestId, activeYear());
      if (!p || !p.checkIn) return { ok: false, error: "Check this guest in at Reception first. Results are recorded for checked-in guests only." };
      played = Number(played); won = Number(won);
      var whole = function (n) { return n >= 0 && Math.floor(n) === n; };
      if (!whole(played) || !whole(won)) return { ok: false, error: "Enter whole numbers of 0 or more." };
      if (played > api.gameRules(activeYear()).max) return { ok: false, error: "Games played can't be more than the maximum games." };
      if (won > played) return { ok: false, error: "Games won can't be more than games played." };
      var was = { played: p.played || 0, won: p.won || 0 };
      if (expected && (Number(expected.played) !== was.played || Number(expected.won) !== was.won)) {
        return { ok: false, error: "Another desk changed this guest's results. Check the new totals and enter them again." };
      }
      if (played === was.played && won === was.won) return { ok: true, unchanged: true };
      p.played = played; p.won = won; p.resultsAt = nowIso();
      g.touched = tick();
      save();
      api.log("results.set", guestId, won + " won of " + played + " played (was " + was.won + " of " + was.played + ")");
      return { ok: true };
    },

    /* ----- Photo consent ----- */
    CONSENT_VERSION: CONSENT_VERSION,
    /** Record that a guest agreed to the photo consent (only ever called after they agreed). */
    recordConsent: function (guestId) {
      guard();
      if (!guestId) throw new Error("No guest");
      return api.insert("consents", { id: api.nextId("consents", "C-"), guest: guestId, agreed: true, version: CONSENT_VERSION, at: nowIso() });
    },
    /** Next Guest ID (G-1001, G-1002 …). A number is never issued twice, even after a delete. */
    nextGuestId: function () { return "G-" + (issuedMax() + 1); },
    /**
     * What is recorded for a guest, in any year (empty = the guest may be deleted):
     * check-ins and results, attendance years, awards, prizes, draws, photos, consents,
     * an approved application and family members.
     */
    guestLinks: function (id) {
      var out = [];
      function has(t, f) { return (data[t] || []).some(f); }
      var g = (data.guests || []).filter(function (r) { return r.id === id; })[0] || {};
      if (has("participation", function (p) { return p.guest === id && (p.checkIn || p.played > 0); })) out.push("Check-ins or game results");
      if ((g.attendance || []).length) out.push("Attendance years");
      if (has("participation", function (p) { return p.guest === id && p.award; })) out.push("Collected awards");
      if (has("winners", function (w) { return w.guest === id; })) out.push("Announced prizes");
      if (has("draws", function (d) { return d.guest === id; })) out.push("Grand prize draws");
      if (has("guestPhotos", function (p) { return p.guest === id; })) out.push("Shared photos");
      if (has("consents", function (c) { return c.guest === id; })) out.push("Photo consents");
      if (has("registrations", function (r) { return (r.guestIds || []).indexOf(id) !== -1; })) out.push("An approved application");
      if (has("guests", function (c) { return c.parent === id; })) out.push("Family members");
      return out;
    },
    nextId: function (table, prefix) {
      var max = (data[table] || []).reduce(function (m, r) { return Math.max(m, parseInt(String(r.id).replace(/\D/g, ""), 10) || 0); }, 0);
      return prefix + ("000" + (max + 1)).slice(-4);
    },
    /** Record an action in the activity log. */
    log: function (action, target, detail) {
      data.activity = data.activity || [];
      data.activity.unshift({ at: nowIso(), actor: api.actor, action: action, target: target || "", detail: detail || "" });
      save();
    },
    now: nowIso,
    /** Staff permissions (one list, see "Staff permissions" above) */
    role: role,
    isAdmin: isAdmin,
    canOpen: canOpen,
    canWrite: canWrite,
    homeFor: function (r) { return HOME[r] || "login.html"; },
    /** Staff sections turned off for now (see SECTIONS_OFF) */
    SECTIONS_OFF: SECTIONS_OFF.slice(),
    sectionOff: function (pageId) { return SECTIONS_OFF.indexOf(pageId) !== -1; },
    /** Settings are rows in the "settings" table: { id, value }. */
    setting: function (id, fallback) {
      var row = (data.settings || []).filter(function (r) { return r.id === id; })[0];
      return row && row.value != null ? clone(row.value) : fallback;   // an empty saved value never replaces the defaults
    },
    setSetting: function (id, value) {
      if (v2()) guard();                     // read-only while viewing a past year, like every other change
      if (!isAdmin() && !(role() === "itdesk" && ITDESK_SETTINGS.indexOf(id) !== -1)) throw new Error(DENIED);
      data.settings = data.settings || [];
      var row = data.settings.filter(function (r) { return r.id === id; })[0];
      if (row) row.value = clone(value); else data.settings.push({ id: id, value: clone(value) });
      save();
    },
    /**
     * Temporary bridge (Phase 2, until every section reads the server — removed in Stage 4):
     * copy the server's event years, active year and game limits, and event settings, into this
     * stand-in so pages not connected yet show the same values. No role check (it only copies
     * what the server already decided), no activity-log row. → true when something changed.
     *   state = { year, games: {max, wins}, years: [{year, active, games}], event: {...} }
     */
    mirrorServer: function (state) {
      if (!state) return false;
      var before = JSON.stringify([data.events, data.settings]);
      var years = state.years || (state.year ? [{ year: state.year, active: true, games: state.games }] : []);
      data.events = data.events || [];
      years.forEach(function (y) {
        var row = data.events.filter(function (e) { return e.year === y.year; })[0];
        if (!row) { row = { id: String(y.year), year: y.year, status: "inactive", created: nowIso() }; data.events.push(row); }
        if (y.active) data.events.forEach(function (e) { e.status = e.year === y.year ? "active" : "inactive"; });
        if (y.games) setRow("games:" + y.year, { max: y.games.max, wins: y.games.wins });
      });
      if (state.event) setRow("event", state.event);
      function setRow(id, value) {
        data.settings = data.settings || [];
        var row = data.settings.filter(function (r) { return r.id === id; })[0];
        if (row) row.value = clone(value); else data.settings.push({ id: id, value: clone(value) });
      }
      if (JSON.stringify([data.events, data.settings]) === before) return false;
      return saveStrict();                   // false when storage is blocked (so no reload loop)
    },
    /** Rank thresholds (National Days attended) — set on the Ranks page. */
    thresholds: function () { return api.setting("ranks", { silver: 1, gold: 2, platinum: 3, crystal: 5 }); }
  };

  // A guest photo is only saved with the uploader's own, agreed, current-version consent
  function requireConsent(row) {
    var c = (data.consents || []).filter(function (x) { return x.id === row.consent; })[0];
    if (!c || c.agreed !== true || c.guest !== row.guest || c.version !== CONSENT_VERSION || c.year !== activeYear()) {
      throw new Error("Photo not saved: the guest has not agreed to the photo consent.");
    }
  }

  window.KUND_DB = api;
})();
