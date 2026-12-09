/**
 * staff-session.js — who is signed in to the staff portal (phase 1 stand-in for the server session).
 * Loaded on every staff page after db.js and kit.js.
 *
 *  - Staff sign-in (pages/staff/login.html, form[data-staff-login]): phase 1 checks only the
 *    username — an active staff member's username opens the portal as that person; an unknown,
 *    empty or inactive username is refused (no password check yet).
 *    Phase 2: the server checks the hashed password, and 5 failed attempts lock sign-in for
 *    1 minute. The form never puts the username or password in the address.
 *  - Once signed in, the test database records actions under that person's name, and the menu
 *    shows only the pages for their role. Roles, pages and allowed saves are ONE list in
 *    js/admin/db.js ("Staff permissions"): Administrator = everything, IT Desk = the "Event
 *    desks" section (Reception desk, IT Desk results, Awards), Reception = the "People" section
 *    (Registrations, Guests). Every save is checked there too.
 *  - Role changes and deactivation count at once: the role is read again on every page load
 *    and every save, and an open page reloads when its staff member's record changes.
 *    A deactivated account is signed out and sent to the sign-in page.
 *  - Not signed in: pages still work as "Event Administrator" so everything can be tested.
 *  - Sign out (sidebar icon) ends the staff session.
 *  - Menu badges: pending registrations and pending guest photos, live.
 *  - Year labels: [data-year-text="… {year} …"] shows the active event year (sidebar, sign-in
 *    page); [data-view-year-text] shows the year the page is showing (a past year while viewing).
 *  - Viewing a past event year (Event settings → View records): a banner says so, with a
 *    button back to the active year; any change is refused by the test database (read-only).
 */
(function () {
  "use strict";
  var DB = window.KUND_DB;
  if (!DB) return;

  var KEY = "kund-staff", LOCK = "kund-staff-lock", ENDED_KEY = "kund-staff-ended";

  function read(k) { try { return JSON.parse(window.localStorage.getItem(k) || "null"); } catch (e) { return null; } }
  function write(k, v) { try { if (v == null) window.localStorage.removeItem(k); else window.localStorage.setItem(k, JSON.stringify(v)); } catch (e) { /* ignore */ } }

  var session = read(KEY);
  var me = session ? DB.get("staff", session.id) : null;
  var isLogin = !!document.querySelector("form[data-staff-login]");
  // Deactivated (or removed): signed out and sent to sign in — never carried on as the administrator
  if (session && (!me || !me.active)) {
    write(KEY, null); me = null;
    if (!isLogin) {
      try { window.sessionStorage.setItem(ENDED_KEY, "1"); } catch (e) { /* ignore */ }
      window.location.replace("login.html");
      return;
    }
  }
  if (me) DB.actor = me.name;

  window.KUND_STAFF = { current: me };

  /* ---------- Page access by role ---------- */
  // Hiding a menu item is not enough: a page opened by its address is checked too
  // (DB.canOpen, page = body data-nav). Phase 2: the server refuses every request the role may not make.
  var NOTICE_KEY = "kund-staff-denied";
  var pageId = document.body && document.body.getAttribute("data-nav");
  // A section turned off for now (DB.SECTIONS_OFF in js/admin/db.js) is closed to every role
  if (pageId && DB.sectionOff && DB.sectionOff(pageId)) {
    try { window.sessionStorage.setItem(NOTICE_KEY, "off"); } catch (e) { /* ignore */ }
    window.location.replace(me ? DB.homeFor(me.role) : "dashboard.html");
    return;
  }
  if (me && pageId && !DB.canOpen(pageId, me.role)) {
    try { window.sessionStorage.setItem(NOTICE_KEY, "1"); } catch (e) { /* ignore */ }
    DB.log("staff.access_denied", me.username, pageId);
    window.location.replace(DB.homeFor(me.role));
    return;
  }
  // The staff member's record changed in another tab (role, deactivation): load the page again,
  // so the checks above run with the new role
  if (me) {
    window.addEventListener("storage", function (event) {
      if (event.key !== "kund-db") return;
      try {
        var d = JSON.parse(event.newValue || "null");
        var now = d && (d.staff || []).filter(function (s) { return s.id === me.id; })[0];
        if (!now || !now.active || now.role !== me.role) window.location.reload();
      } catch (e) { /* ignore */ }
    });
  }
  var notice = null;
  try { notice = window.sessionStorage.getItem(NOTICE_KEY); window.sessionStorage.removeItem(NOTICE_KEY); } catch (e) { /* ignore */ }
  if (notice) {
    var sayDenied = function () {
      if (!window.KUND || !window.KUND.toast) return;
      window.KUND.toast(notice === "off" ? "That section isn't available at the moment." : "Your role doesn't have access to that page.");
    };
    if (window.KUND_COMPONENTS_READY) sayDenied(); else document.addEventListener("components:ready", sayDenied);
  }

  /* ---------- Year labels ---------- */
  function fillYears() {
    [["data-year-text", DB.ACTIVE_YEAR], ["data-view-year-text", DB.YEAR]].forEach(function (pair) {
      document.querySelectorAll("[" + pair[0] + "]").forEach(function (el) {
        var text = el.getAttribute(pair[0]).replace("{year}", pair[1]);
        if (el.getAttribute("data-year-shown") !== text) {   // set once; i18n then translates it
          el.setAttribute("data-year-shown", text);
          el.textContent = text;
        }
      });
    });
  }
  fillYears();                                           // this page's own labels
  document.addEventListener("components:ready", fillYears); // the sidebar

  /* ---------- Sign-in page ---------- */
  // Phase 1: the username only, no password check and no lock.
  //   - username of an active staff member         → signed in as that person (their role's menu)
  //   - empty, unknown or inactive username         → refused ([data-login-unknown]), and logged
  // Phase 2 (server): real password check; after 5 failed attempts sign-in is locked for 1 MINUTE.
  var form = document.querySelector("form[data-staff-login]");
  if (form) {
    write(LOCK, null);                       // clear any lock left by an earlier version
    form.addEventListener("submit", function (event) {
      event.preventDefault();
      var username = form.querySelector("#staff-user").value.trim().toLowerCase();
      var staff = username ? DB.all("staff").filter(function (s) { return s.username === username && s.active; })[0] : null;
      var refused = document.querySelector("[data-login-unknown]");
      if (!staff) {
        if (refused) refused.hidden = false;
        DB.log("staff.sign_in_refused", username, "No active staff account with that username");
        form.querySelector("#staff-user").focus();
        return;
      }
      if (refused) refused.hidden = true;
      write(KEY, { id: staff.id });
      DB.actor = staff.name;
      DB.log("staff.signed_in", staff.username, window.KUND_KIT ? window.KUND_KIT.ROLE[staff.role] : staff.role);
      window.location.href = DB.homeFor(staff.role);
    });
    // Sent here because the account was deactivated
    var ended = false;
    try { ended = window.sessionStorage.getItem(ENDED_KEY) === "1"; window.sessionStorage.removeItem(ENDED_KEY); } catch (e) { /* ignore */ }
    if (ended) {
      var sayEnded = function () { if (window.KUND && window.KUND.toast) window.KUND.toast("Your staff account is no longer active. Ask an administrator."); };
      if (window.KUND_COMPONENTS_READY || document.readyState === "complete") setTimeout(sayEnded, 300); else window.addEventListener("load", sayEnded);
    }
    return;
  }

  /* ---------- Every other staff page: menu, sign out, badges ---------- */
  // Sections turned off for now: drop them from the menu (so the menu search can't bring them
  // back) and hide every link to their pages, e.g. dashboard quick actions. The links are
  // hidden, not removed, because page scripts may still set them up. Anything else that
  // belongs to a section is marked data-section="<page id>" and hidden the same way.
  function hideSectionsOff() {
    (DB.SECTIONS_OFF || []).forEach(function (id) {
      document.querySelectorAll('.staff-nav a[data-nav-id="' + id + '"]').forEach(function (a) {
        var li = a.closest("li");
        if (li) li.remove();
      });
      document.querySelectorAll("a[href]").forEach(function (a) {
        var file = a.getAttribute("href").split(/[?#]/)[0].split("/").pop();
        if (file === id + ".html") a.hidden = true;
      });
      // Other parts of a page that belong to the section, e.g. dashboard figures (kept in the
      // page, hidden, because page scripts fill them by position)
      document.querySelectorAll('[data-section="' + id + '"]').forEach(function (el) { el.hidden = true; });
    });
    document.querySelectorAll(".staff-nav__group").forEach(function (g) { if (!g.querySelector("li")) g.hidden = true; });
  }

  function onReady() {
    hideSectionsOff();
    if (me) {
      // Menu: only the pages this role may open (same list as page access), no empty groups
      document.querySelectorAll(".staff-nav a[data-nav-id]").forEach(function (a) {
        a.closest("li").hidden = !DB.canOpen(a.getAttribute("data-nav-id"), me.role);
      });
      document.querySelectorAll(".staff-nav__group").forEach(function (g) { g.hidden = !g.querySelector("li:not([hidden])"); });
      // The portal's home link goes to this role's own page
      var brand = document.querySelector(".staff-sidebar__brand");
      if (brand) brand.setAttribute("href", brand.getAttribute("href").replace("dashboard.html", DB.homeFor(me.role)));
      var who = document.querySelector(".staff-sidebar__user strong");
      if (who) who.textContent = me.name;
      var role = document.querySelector("[data-role-label]");
      if (role && window.KUND_KIT) role.textContent = window.KUND_KIT.ROLE[me.role];
      var av = document.querySelector(".staff-sidebar__user .avatar");
      if (av && window.KUND_KIT) av.textContent = window.KUND_KIT.initials(me.name);
    }
    var signOut = document.querySelector('.staff-sidebar__user a[href$="login.html"]');
    if (signOut) signOut.addEventListener("click", function () {
      if (me) DB.log("staff.signed_out", me.username, "");
      write(KEY, null);
    });
    badges();
    yearBanner();
  }

  // Viewing a past event year: say so on every staff page
  function yearBanner() {
    var content = document.querySelector(".staff-content");
    if (!content || !DB.readOnly || !DB.readOnly()) return;
    var box = document.createElement("div");
    box.className = "alert alert--warn";
    box.setAttribute("role", "status");
    box.setAttribute("data-viewing-year", "");
    box.style.marginBottom = "var(--s-4)";
    box.style.alignItems = "center";
    box.style.flexWrap = "wrap";
    box.innerHTML = '<svg class="icon" aria-hidden="true"><use href="../../assets/icons/icons.svg#lock"/></svg>' +
      '<div style="flex:1 1 16rem"><p class="alert__title">Viewing a past event: <span class="code-tag">' + DB.YEAR + "</span></p>" +
      "<p>Its records are read-only. New records are saved in the active year.</p></div>" +
      '<button class="btn btn--sea btn--sm" type="button" data-view-active>Back to the active event <span class="code-tag">' + DB.ACTIVE_YEAR + "</span></button>";
    content.insertBefore(box, content.firstChild);
    box.querySelector("[data-view-active]").addEventListener("click", function () {
      DB.setViewYear(null);
      window.location.reload();
    });
  }

  // A change refused by the test database (a past year, or not allowed for this role): say why
  var REFUSED = ["Your role can't make this change.", "Your staff account is no longer active. Sign in again.",
    "At least one active administrator is required.", "You can't deactivate yourself or remove your own administrator role."];
  function readOnlyMessage(message) {
    message = String(message || "");
    var say = function (m) { if (window.KUND && window.KUND.toast) window.KUND.toast(m); };
    if (message.indexOf(DB.READ_ONLY) !== -1) { say("You're viewing a past event. Its records can't be changed."); return true; }
    var hit = REFUSED.filter(function (m) { return message.indexOf(m) !== -1; })[0];
    if (hit) { say(hit); return true; }
    return false;
  }
  window.addEventListener("error", function (event) { if (readOnlyMessage(event.message)) event.preventDefault(); });
  window.addEventListener("unhandledrejection", function (event) {
    if (readOnlyMessage(event.reason && event.reason.message)) event.preventDefault();
  });

  function badges() {
    var pendingRegs = DB.all("registrations").filter(function (r) { return r.status === "pending"; }).length;
    var pendingPhotos = DB.all("guestPhotos").filter(function (p) { return p.status === "pending"; }).length;
    [["registrations", pendingRegs], ["photo-approval", pendingPhotos]].forEach(function (b) {
      var link = document.querySelector('.staff-nav a[data-nav-id="' + b[0] + '"]');
      if (!link) return;
      var count = link.querySelector(".staff-nav__count");
      if (!b[1]) { if (count) count.remove(); return; }
      if (!count) { count = document.createElement("span"); count.className = "staff-nav__count"; link.appendChild(count); }
      count.textContent = b[1];
    });
  }
  window.KUND_STAFF.refreshBadges = badges;

  if (window.KUND_COMPONENTS_READY) onReady();
  else document.addEventListener("components:ready", onReady);
})();
