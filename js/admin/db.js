/**
 * db.js — PHASE 1 TEST DATABASE for the staff control panel (browser only).
 *
 * Every admin page reads from and writes to this store, so actions really work and
 * changes show up across pages and survive a reload. It is a stand-in for the Phase 2
 * PHP + MySQL server: the page scripts call KUND_DB the way they will call the API.
 *
 * !! PHASE 2: delete this file and ALL sample data below before building on the real
 * server (see README "Next phase", step 0). The real system starts empty.
 *
 * Storage: localStorage "kund-db". KUND_DB.reset() restores the sample data.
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
 *  - Version 1 data (from before event years) is converted once: a copy is kept first in
 *    "kund-db-backup-v1", every value is checked after converting, and if anything does not
 *    match the saved data is left exactly as it was.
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
  var BACKUP_KEY = "kund-db-backup-v1";
  var VIEW_KEY = "kund-view-year";
  var GAME_DEFAULTS = { max: 6, wins: 4 };  // per event year; changed in Event settings (gameRules)         // sessionStorage: a past year staff are viewing
  var YEAR = 2026;                         // the event all sample (and version 1) records belong to
  var READ_ONLY = "KUND_READ_ONLY";       // error message when a past year is changed
  // Tables whose rows belong to one event year
  var SCOPED = { registrations: 1, draws: 1, winners: 1, participation: 1, consents: 1, games: 1 };
  // Tables that keep the year as a label only (every year's rows always show)
  var LABELLED = { guestPhotos: 1 };
  // A guest's per-year fields (kept in "participation", not on the guest)
  var PART = ["checkIn", "played", "won", "award"];
  // Photo consent text version (js/pages/photos.js shows the same version)
  var CONSENT_VERSION = "photo-consent-2026-1";

  /* ---------- Sample data (DELETE IN PHASE 2) ---------- */
  function g(id, name, category, extra) {
    var base = {
      id: id, name: name, category: category, phone: "", email: "", notes: "",
      parent: null, source: "online", active: true,
      attendance: [], checkIn: null, played: 0, won: 0, award: null,
      created: "2026-11-20T10:00:00"
    };
    for (var k in extra) base[k] = extra[k];
    return base;
  }
  function seed() {
    var CHECKIN = function (at, by) { return { at: "2026-12-16T" + at, by: by }; };
    return {
      version: 1,
      guests: [
        g("G-1001", "Hamad Ali", "student", { email: "hamad.ali@ku.edu.bh", played: 4, won: 2 }),
        g("G-1002", "Sara Jasim", "student", { email: "sara.jasim@ku.edu.bh" }),
        g("G-1003", "Ebrahim Ali", "graduate", { phone: "+973 3311 2040", attendance: [YEAR], checkIn: CHECKIN("16:20", "Reception"), played: 6, won: 3 }),
        g("G-1005", "Reem Khalil", "visitor", { phone: "+973 3900 4512", attendance: [YEAR], checkIn: CHECKIN("16:31", "Reception") }),
        g("G-1009", "Latifa Isa", "visitor", { phone: "+973 3355 9001" }),
        g("G-1012", "Fatima Ahmed", "student", { email: "f.ahmed@ku.edu.bh", attendance: [YEAR], checkIn: CHECKIN("16:40", "Reception"), played: 6, won: 3 }),
        g("G-1017", "Amina Hasan", "staff", { email: "a.hasan@ku.edu.bh", attendance: [YEAR], checkIn: CHECKIN("16:05", "Reception") }),
        g("G-1031", "Salman Rashed", "graduate", { phone: "+973 3988 0012", active: false, notes: "Deactivated at the guest's request" }),
        g("G-1042", "Maryam Yusuf", "visitor", { phone: "+973 3612 4410", email: "maryam.yusuf@example.com", attendance: [YEAR], checkIn: CHECKIN("16:12", "Reception"), played: 6, won: 4, award: { at: "2026-12-16T19:02", by: "IT Desk 1" } }),
        g("G-1043", "Ahmed Yusuf", "visitor", { parent: "G-1042", attendance: [YEAR], checkIn: CHECKIN("16:12", "Reception") }),
        g("G-1044", "Sara Yusuf", "visitor", { parent: "G-1042", attendance: [YEAR], checkIn: CHECKIN("16:12", "Reception") }),
        g("G-1063", "Noora Saleh", "student", { email: "n.saleh@ku.edu.bh", attendance: [YEAR], checkIn: CHECKIN("17:02", "Reception") }),
        g("G-1078", "Hussain Jaffar", "student", { email: "h.jaffar@ku.edu.bh", played: 6, won: 5 }),
        g("G-1104", "Maryam Saleh", "visitor", { phone: "+973 3400 7788" }),
        g("G-1121", "Ahmed Mahdi", "graduate", { phone: "+973 3700 1290", attendance: [YEAR], checkIn: CHECKIN("17:30", "Reception") }),
        g("G-1150", "Yousif Abdulla", "student", { email: "y.abdulla@ku.edu.bh", attendance: [YEAR], checkIn: CHECKIN("17:44", "Reception"), played: 5, won: 4 }),
        g("G-1184", "Hassan Ali", "visitor", { phone: "+973 3200 6655", source: "online" }),
        g("G-1185", "Noora Hassan", "visitor", { parent: "G-1184" }),
        g("G-1186", "Ali Hassan", "visitor", { parent: "G-1184" }),
        g("G-1187", "Zainab Ebrahim", "visitor", { source: "reception", attendance: [YEAR], checkIn: CHECKIN("18:57", "Reception") }),
        g("G-1188", "Khalid Mansoor", "visitor", { phone: "+973 3355 1020", source: "reception", attendance: [YEAR], checkIn: CHECKIN("19:10", "Reception") })
      ],
      registrations: [
        { id: "R-0031", name: "Saeed Al-Mannai", type: "visitor", phone: "+973 3900 1122", email: "saeed.mannai@example.com", signIn: "phone", note: "Family application",
          children: ["Hamad Saeed Al-Mannai", "Shaikha Saeed Al-Mannai", "Rashid Saeed Al-Mannai"], submitted: "2026-11-26T10:42", status: "pending" },
        { id: "R-0030", name: "Layla Hamad", type: "student", email: "layla.hamad@ku.edu.bh", phone: "", signIn: "email", note: "Student ID 2023-1187",
          children: [], submitted: "2026-11-26T09:15", status: "pending" },
        { id: "R-0029", name: "Mohamed Kadhem", type: "graduate", phone: "+973 3644 7781", email: "", signIn: "phone", note: "Graduate · ID 2019-0451",
          children: [], submitted: "2026-11-25T21:03", status: "pending" },
        { id: "R-0028", name: "Dr. Dana Nasser", type: "staff", email: "d.nasser@ku.edu.bh", phone: "", signIn: "email", note: "Assistant Professor",
          children: [], submitted: "2026-11-25T14:27", status: "pending" },
        { id: "R-0021", name: "Hassan Ali", type: "visitor", phone: "+973 3200 6655", email: "", signIn: "phone", note: "Family application",
          children: ["Noora Hassan", "Ali Hassan"], submitted: "2026-11-22T18:02", status: "approved",
          reviewedBy: "Event Administrator", reviewedAt: "2026-11-23T09:41", guestIds: ["G-1184", "G-1185", "G-1186"] },
        { id: "R-0017", name: "Faisal Hameed", type: "student", email: "f.hameed@example.com", phone: "", signIn: "email", note: "Student",
          children: [], submitted: "2026-11-21T12:30", status: "rejected",
          reviewedBy: "Event Administrator", reviewedAt: "2026-11-22T10:05", reason: "Not a Kingdom University email address." }
      ],
      staff: [
        { id: "S-1", name: "Event Administrator", username: "admin", role: "admin", active: true },
        { id: "S-2", name: "Reem Coordinator", username: "reception1", role: "itdesk", active: true },
        { id: "S-3", name: "IT Desk 1", username: "itdesk1", role: "itdesk", active: true },
        { id: "S-4", name: "Volunteer Team", username: "volunteer", role: "itdesk", active: false }
      ],
      // Prize announcements (Winners page); grand prize winners are added when a draw is confirmed
      winners: [
        { id: "W-0003", guest: "G-1121", name: "Ahmed Mahdi", prize: "Grand prize — tablet", message: "", at: "2026-12-16T20:12", seen: false },
        { id: "W-0002", guest: "G-1042", name: "Maryam Yusuf", prize: "Smart watch", message: "Well played at the heritage quiz!", at: "2026-12-16T20:10", seen: true },
        { id: "W-0001", guest: "G-1005", name: "Reem Khalil", prize: "Best traditional dress", message: "", at: "2026-12-16T19:30", seen: true }
      ],
      // Grand prize draws (newest first): pending = drawn, waiting for confirm / cancel
      draws: [
        { id: "D-0005", no: 5, guest: "G-1063", name: "Noora Saleh", entries: 484, at: "2026-12-16T20:14", status: "pending", decidedBy: "" },
        { id: "D-0004", no: 4, guest: "G-1121", name: "Ahmed Mahdi", entries: 485, at: "2026-12-16T20:11", status: "confirm", decidedBy: "Event Administrator" },
        { id: "D-0003", no: 3, guest: "G-1009", name: "Latifa Isa", entries: 486, at: "2026-12-16T20:08", status: "cancel", decidedBy: "Event Administrator" }
      ],
      // Programme activities (3 hours or more = "all evening" attraction)
      activities: [
        { id: "A-0001", titleEn: "Opening ceremony & national anthem", titleAr: "حفل الافتتاح والسلام الوطني", locEn: "Main stage", locAr: "المسرح الرئيسي", descEn: "", descAr: "", category: "Ceremony", date: "2026-12-16", start: "16:00", end: "16:30", visible: true },
        { id: "A-0002", titleEn: "Heritage village & crafts", titleAr: "القرية التراثية والحرف", locEn: "East lawn", locAr: "الحديقة الشرقية", descEn: "", descAr: "", category: "Heritage", date: "2026-12-16", start: "16:00", end: "21:00", visible: true },
        { id: "A-0003", titleEn: "Heritage talk: Bahrain's pearling story", titleAr: "", locEn: "Auditorium", locAr: "", descEn: "", descAr: "", category: "Talk", date: "2026-12-16", start: "18:00", end: "19:00", visible: true },
        { id: "A-0004", titleEn: "Grand prize draw & closing", titleAr: "السحب على الجائزة الكبرى والختام", locEn: "Main stage", locAr: "المسرح الرئيسي", descEn: "", descAr: "", category: "Ceremony", date: "2026-12-16", start: "20:00", end: "20:30", visible: true }
      ],
      announcements: [
        { id: "N-0002", titleEn: "Grand prize draw at 20:00", titleAr: "السحب على الجائزة الكبرى الساعة 20:00", bodyEn: "Be at the main stage — winners must be present to collect their prize.", bodyAr: "", published: true, author: "Event Administrator", at: "2026-12-16T09:00" },
        { id: "N-0001", titleEn: "Parking update for the evening", titleAr: "", bodyEn: "Additional parking will be available at the north car park from 15:30.", bodyAr: "", published: false, author: "Event Administrator", at: "2026-11-25T14:00" }
      ],
      // Gallery. Rules: deleting an album leaves its photos unassigned (album: null);
      // deleting a category leaves its photos without one (category: null, deletedCategory kept
      // so the editor can say which one was removed); a new photo needs a category.
      categories: [
        { id: "ceremony", nameEn: "Ceremony", nameAr: "المراسم" },
        { id: "heritage", nameEn: "Heritage", nameAr: "التراث" },
        { id: "performances", nameEn: "Performances", nameAr: "العروض" },
        { id: "games", nameEn: "Games", nameAr: "" }
      ],
      albums: [
        { id: "2026", nameEn: "National Day 2026", nameAr: "اليوم الوطني 2026", year: 2026, themed: false },
        { id: "2025", nameEn: "National Day 2025", nameAr: "اليوم الوطني 2025", year: 2025, themed: false },
        { id: "lumiere", nameEn: "Lumière — light show", nameAr: "لوميير — عرض الأضواء", year: 2025, themed: true }
      ],
      photos: [
        { id: "P-0001", title: "Flag raising at the opening", caption: "", album: "2025", category: "ceremony", ph: 1, size: "2400 × 1600 · JPG", uploaded: "2025-12-12T10:00", by: "Event Administrator" },
        { id: "P-0002", title: "Opening ceremony crowd", caption: "", album: "2025", category: "ceremony", ph: 3, size: "2400 × 1600 · JPG", uploaded: "2025-12-16T16:20", by: "Event Administrator" },
        { id: "P-0003", title: "Heritage village pottery", caption: "", album: "2025", category: "heritage", ph: 2, size: "2400 × 1600 · JPG", uploaded: "2025-12-16T17:05", by: "Event Administrator" },
        { id: "P-0004", title: "Ardha performers", caption: "", album: "2025", category: "performances", ph: 4, size: "2560 × 1707 · JPG", uploaded: "2025-12-16T17:40", by: "Event Administrator" },
        { id: "P-0005", title: "Ring toss station", caption: "", album: "2025", category: "games", ph: 5, size: "1920 × 1280 · WebP", uploaded: "2025-12-16T18:10", by: "Event Administrator" },
        { id: "P-0006", title: "Night market stalls", caption: "Food and craft stalls lit up after sunset.", album: "2025", category: null, deletedCategory: "Night market", deletedAt: "2026-12-16T09:00", ph: 2, size: "2400 × 1600 · JPG", uploaded: "2025-12-16T19:00", by: "Event Administrator" },
        { id: "P-0007", title: "Henna corner", caption: "", album: "2025", category: null, deletedCategory: "Night market", deletedAt: "2026-12-16T09:00", ph: 6, size: "2400 × 1600 · JPG", uploaded: "2025-12-16T19:20", by: "Event Administrator" },
        { id: "P-0008", title: "Projection on the library", caption: "", album: "lumiere", category: "performances", ph: 4, size: "2560 × 1707 · JPG", uploaded: "2025-12-16T20:30", by: "Event Administrator" },
        { id: "P-0009", title: "Light tunnel", caption: "", album: "lumiere", category: "performances", ph: 5, size: "2560 × 1707 · JPG", uploaded: "2025-12-16T20:40", by: "Event Administrator" },
        { id: "P-0010", title: "Fireworks finale", caption: "", album: "lumiere", category: "ceremony", ph: 3, size: "2560 × 1707 · JPG", uploaded: "2025-12-16T21:00", by: "Event Administrator" },
        { id: "P-0011", title: "Lanterns over the courtyard", caption: "", album: null, category: "performances", ph: 4, size: "2560 × 1707 · JPG", uploaded: "2025-12-16T20:10", by: "Event Administrator" },
        { id: "P-0012", title: "Drummers warming up", caption: "", album: null, category: "performances", ph: 1, size: "2400 × 1600 · JPG", uploaded: "2025-12-16T16:50", by: "Event Administrator" },
        { id: "P-0013", title: "Volunteers' team photo", caption: "", album: null, category: null, deletedCategory: "Behind the scenes", deletedAt: "2026-11-30T12:00", ph: 2, size: "2400 × 1600 · JPG", uploaded: "2025-12-16T21:30", by: "Event Administrator" }
      ],
      // Photos shared by guests (private until approved)
      // Game results, one row per game (IT Desk); the sample guests' totals predate this table
      games: [],
      guestPhotos: [
        { id: "S-0008", guest: "G-1042", name: "Maryam Yusuf", title: "Family at the heritage village", caption: "", ph: 2, at: "2026-12-16T19:40", status: "pending" },
        { id: "S-0007", guest: "G-1078", name: "Hussain Jaffar", title: "", caption: "", ph: 3, at: "2026-12-16T19:22", status: "pending" },
        { id: "S-0006", guest: "G-1012", name: "Fatima Ahmed", title: "Traditional sweets", caption: "Halwa from the heritage village.", ph: 6, at: "2026-12-16T18:55", status: "pending" },
        { id: "S-0005", guest: "G-1150", name: "Yousif Abdulla", title: "Flag selfie", caption: "", ph: 4, at: "2026-12-16T18:30", status: "pending" },
        { id: "S-0004", guest: "G-1003", name: "Ebrahim Ali", title: "Kids at the games", caption: "", ph: 5, at: "2026-12-16T18:10", status: "pending" },
        { id: "S-0003", guest: "G-1005", name: "Reem Khalil", title: "Ardha from the front row", caption: "", ph: 1, at: "2026-12-16T17:30", status: "approved", reviewedAt: "2026-12-16T18:00" },
        { id: "S-0002", guest: "G-1063", name: "Noora Saleh", title: "Sunset over campus", caption: "", ph: 3, at: "2026-12-16T17:10", status: "approved", reviewedAt: "2026-12-16T18:00" },
        { id: "S-0001", guest: "G-1001", name: "Hamad Ali", title: "Crowd at the stage", caption: "", ph: 2, at: "2026-12-16T16:45", status: "rejected", reason: "The photo is too blurry.", reviewedAt: "2026-12-16T17:00" }
      ],
      activity: [
        { at: "2026-12-16T19:10", actor: "Reception", action: "guest.created", target: "G-1188", detail: "Walk-in registered and checked in" },
        { at: "2026-12-16T19:02", actor: "IT Desk 1", action: "award.collected", target: "G-1042", detail: "Award collected" },
        { at: "2026-11-23T09:41", actor: "Event Administrator", action: "registration.approved", target: "R-0021", detail: "3 Guest IDs created (G-1184 to G-1186)" }
      ]
    };
  }

  /* ---------- Version 2: event years (convert version 1 data once, safely) ---------- */
  function partOf(g) {
    return { checkIn: g.checkIn || null, played: g.played || 0, won: g.won || 0, award: g.award || null };
  }
  function migrateV2(src) {
    var d = JSON.parse(JSON.stringify(src));
    if ((d.version || 1) >= 2) return d;
    d.events = d.events || [{ id: String(YEAR), year: YEAR, status: "active", created: "2026-11-20T10:00" }];
    d.participation = d.participation || [];
    (d.guests || []).forEach(function (g) {
      var p = partOf(g);
      if (p.checkIn || p.played || p.won || p.award) {
        d.participation.push({ id: g.id + "@" + YEAR, guest: g.id, year: YEAR, checkIn: p.checkIn, played: p.played, won: p.won, award: p.award });
      }
      PART.forEach(function (f) { delete g[f]; });
    });
    ["registrations", "draws", "winners", "guestPhotos"].forEach(function (t) {
      (d[t] || []).forEach(function (r) { if (r.year == null) r.year = YEAR; });   // all existing records are the 2026 event's
    });
    d.consents = d.consents || [];
    d.version = 2;
    verifyV2(src, d);
    return d;
  }
  // Every record and value must survive the conversion; throws if anything differs
  function verifyV2(before, after) {
    function fail(msg) { throw new Error("Event-year conversion check failed: " + msg); }
    function same(a, b) { return JSON.stringify(a) === JSON.stringify(b); }
    Object.keys(before).forEach(function (t) {
      if (!Array.isArray(before[t])) return;
      if (!Array.isArray(after[t]) || after[t].length !== before[t].length) fail(t + " count");
    });
    (before.guests || []).forEach(function (g, i) {
      var a = after.guests[i], rest = {};
      Object.keys(g).forEach(function (k) { if (PART.indexOf(k) === -1) rest[k] = g[k]; });
      if (!same(rest, a)) fail("guest " + g.id);
      var row = after.participation.filter(function (p) { return p.guest === g.id && p.year === YEAR; })[0];
      var got = row ? partOf(row) : partOf({});
      if (!same(got, partOf(g))) fail("results of " + g.id);
    });
    ["registrations", "draws", "winners", "guestPhotos"].forEach(function (t) {
      (before[t] || []).forEach(function (r, i) {
        var a = JSON.parse(JSON.stringify(after[t][i]));
        if (r.year == null) delete a.year;
        if (!same(r, a)) fail(t + " " + r.id);
      });
    });
  }
  function fresh() { return migrateV2(seed()); }

  /* ---------- Storage ---------- */
  var data;
  function load() {
    var raw = null;
    try { raw = window.localStorage.getItem(KEY); } catch (e) { raw = null; }
    try { data = JSON.parse(raw || "null"); } catch (e) { data = null; }
    if (!data || typeof data !== "object") { data = fresh(); save(); return; }
    if ((data.version || 1) < 2) {
      try {
        // 1. keep a copy of the saved data first; no copy → no conversion
        window.localStorage.setItem(BACKUP_KEY, raw);
        if (window.localStorage.getItem(BACKUP_KEY) !== raw) throw new Error("backup not saved");
        // 2. convert a copy and check every value; only then replace the saved data
        var converted = migrateV2(data);
        window.localStorage.setItem(KEY, JSON.stringify(converted));
        data = converted;
      } catch (e) {
        if (window.console) window.console.error("Test database left unchanged (version 1):", e);
        return;                                          // version 1 data stays exactly as it was
      }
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
   * Phase 1 only: not signed in on a staff page = Event Administrator (so everything can be
   * tested); guest pages (no staff session) may only save their own photos and consent. */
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
  // The signed-in staff member as saved now (null = not signed in)
  function staffNow() {
    var s = window.KUND_STAFF, me = s && s.current;
    if (!me) return null;
    return (savedStaff() || data.staff || []).filter(function (r) { return r.id === me.id; })[0] || { id: me.id, active: false };
  }
  // "admin" | "itdesk" | "guest" (guest pages) | null (signed-in account no longer active)
  function role() {
    if (!STAFF_PAGE) return "guest";
    var s = window.KUND_STAFF;
    if (!s || !s.current) return "admin";        // phase 1: not signed in = Event Administrator
    var me = staffNow();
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
    actor: "Event Administrator",           // phase 1: the signed-in admin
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
    /** Rank thresholds (National Days attended) — set on the Ranks page. */
    thresholds: function () { return api.setting("ranks", { silver: 1, gold: 2, platinum: 3, crystal: 5 }); },
    /** Put all the sample data back (also clears a past year being viewed). */
    reset: function () { data = fresh(); save(); api.setViewYear(null); }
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
