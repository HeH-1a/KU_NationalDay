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
 */
(function () {
  "use strict";

  var KEY = "kund-db";
  var YEAR = 2026;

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
        g("G-1012", "Fatima Ahmed", "student", { email: "f.ahmed@ku.edu.bh", attendance: [YEAR], checkIn: CHECKIN("16:40", "Reception"), played: 10, won: 7 }),
        g("G-1017", "Amina Hasan", "staff", { email: "a.hasan@ku.edu.bh", attendance: [YEAR], checkIn: CHECKIN("16:05", "Reception") }),
        g("G-1031", "Salman Rashed", "graduate", { phone: "+973 3988 0012", active: false, notes: "Deactivated at the guest's request" }),
        g("G-1042", "Maryam Yusuf", "visitor", { phone: "+973 3612 4410", email: "maryam.yusuf@example.com", attendance: [YEAR], checkIn: CHECKIN("16:12", "Reception"), played: 8, won: 6, award: { at: "2026-12-16T19:02", by: "IT Desk 1" } }),
        g("G-1043", "Ahmed Yusuf", "visitor", { parent: "G-1042", attendance: [YEAR], checkIn: CHECKIN("16:12", "Reception") }),
        g("G-1044", "Sara Yusuf", "visitor", { parent: "G-1042", attendance: [YEAR], checkIn: CHECKIN("16:12", "Reception") }),
        g("G-1063", "Noora Saleh", "student", { email: "n.saleh@ku.edu.bh", attendance: [YEAR], checkIn: CHECKIN("17:02", "Reception") }),
        g("G-1078", "Hussain Jaffar", "student", { email: "h.jaffar@ku.edu.bh", played: 10, won: 8 }),
        g("G-1104", "Maryam Saleh", "visitor", { phone: "+973 3400 7788" }),
        g("G-1121", "Ahmed Mahdi", "graduate", { phone: "+973 3700 1290", attendance: [YEAR], checkIn: CHECKIN("17:30", "Reception") }),
        g("G-1150", "Yousif Abdulla", "student", { email: "y.abdulla@ku.edu.bh", attendance: [YEAR], checkIn: CHECKIN("17:44", "Reception"), played: 4, won: 3 }),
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
        { id: "S-2", name: "Reem Coordinator", username: "reception1", role: "reception", active: true },
        { id: "S-3", name: "IT Desk 1", username: "itdesk1", role: "itdesk", active: true },
        { id: "S-4", name: "Volunteer Team", username: "volunteer", role: "reception", active: false }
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

  /* ---------- Storage ---------- */
  var data;
  function load() {
    var fresh = seed();
    try { data = JSON.parse(window.localStorage.getItem(KEY) || "null"); } catch (e) { data = null; }
    if (!data || typeof data !== "object") { data = fresh; save(); return; }
    var changed = false;
    Object.keys(fresh).forEach(function (t) {           // tables added in later batches
      if (!(t in data)) { data[t] = fresh[t]; changed = true; }
    });
    if (changed) save();
  }
  function save() {
    try { window.localStorage.setItem(KEY, JSON.stringify(data)); } catch (e) { /* storage full or blocked */ }
  }
  load();

  /* ---------- Helpers ---------- */
  function clone(x) { return JSON.parse(JSON.stringify(x)); }
  function tick() { data.seq = (data.seq || 0) + 1; return data.seq; }
  function nowIso() {
    var d = new Date(), p = function (n) { return ("0" + n).slice(-2); };
    return d.getFullYear() + "-" + p(d.getMonth() + 1) + "-" + p(d.getDate()) + "T" + p(d.getHours()) + ":" + p(d.getMinutes());
  }

  var api = {
    YEAR: YEAR,
    actor: "Event Administrator",           // phase 1: the signed-in admin
    all: function (table) { return clone(data[table] || []); },
    get: function (table, id) {
      var row = (data[table] || []).filter(function (r) { return r.id === id; })[0];
      return row ? clone(row) : null;
    },
    // Every insert/update stamps "touched" (an increasing number), so lists can show
    // the most recent activity first even though sample times are on event day.
    insert: function (table, row) {
      var copy = clone(row); copy.touched = tick();
      data[table] = data[table] || []; data[table].unshift(copy); save(); return clone(copy);
    },
    // keepOrder: change the row without moving it up the "recent" lists (e.g. a password reset)
    update: function (table, id, changes, keepOrder) {
      var row = (data[table] || []).filter(function (r) { return r.id === id; })[0];
      if (!row) return null;
      for (var k in changes) row[k] = changes[k];
      if (!keepOrder) row.touched = tick();
      save();
      return clone(row);
    },
    remove: function (table, id) {
      data[table] = (data[table] || []).filter(function (r) { return r.id !== id; });
      save();
    },
    /** Next free Guest ID (G-1001, G-1002 …). */
    nextGuestId: function () {
      var max = (data.guests || []).reduce(function (m, r) { return Math.max(m, parseInt(r.id.slice(2), 10) || 0); }, 1000);
      return "G-" + (max + 1);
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
    /** Settings are rows in the "settings" table: { id, value }. */
    setting: function (id, fallback) {
      var row = (data.settings || []).filter(function (r) { return r.id === id; })[0];
      return row ? clone(row.value) : fallback;
    },
    setSetting: function (id, value) {
      data.settings = data.settings || [];
      var row = data.settings.filter(function (r) { return r.id === id; })[0];
      if (row) row.value = clone(value); else data.settings.push({ id: id, value: clone(value) });
      save();
    },
    /** Rank thresholds (National Days attended) — set on the Ranks page. */
    thresholds: function () { return api.setting("ranks", { silver: 1, gold: 2, platinum: 3, crystal: 5 }); },
    /** Put all the sample data back. */
    reset: function () { data = seed(); save(); }
  };

  window.KUND_DB = api;
})();
