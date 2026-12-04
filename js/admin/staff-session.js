/**
 * staff-session.js — who is signed in to the staff portal (phase 1 stand-in for the server session).
 * Loaded on every staff page after db.js and kit.js.
 *
 *  - Staff sign-in (pages/staff/login.html, form[data-staff-login]): phase 1 has no checks —
 *    Sign in always opens the portal (as the named staff member, or as the Event Administrator).
 *    Phase 2: the server checks the hashed password, and 5 failed attempts lock sign-in for
 *    1 minute. The form never puts the username or password in the address.
 *  - Once signed in, the test database records actions under that person's name, and the menu
 *    shows only the pages for their role ([data-roles] on each menu item).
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

  var KEY = "kund-staff", LOCK = "kund-staff-lock";
  var HOME = { admin: "dashboard.html", reception: "reception.html", itdesk: "it-desk.html" };

  function read(k) { try { return JSON.parse(window.localStorage.getItem(k) || "null"); } catch (e) { return null; } }
  function write(k, v) { try { if (v == null) window.localStorage.removeItem(k); else window.localStorage.setItem(k, JSON.stringify(v)); } catch (e) { /* ignore */ } }

  var session = read(KEY);
  var me = session ? DB.get("staff", session.id) : null;
  if (session && (!me || !me.active)) { write(KEY, null); me = null; }   // deactivated → signed out
  if (me) DB.actor = me.name;

  window.KUND_STAFF = { current: me };

  /* ---------- Page access by role ---------- */
  // Hiding a menu item is not enough: a page opened by its address is checked too.
  // Same lists as data-roles in components/staff-sidebar.html (page = body data-nav).
  // Phase 2: the server refuses every request the role may not make.
  var ACCESS = { reception: "admin reception itdesk", "it-desk": "admin itdesk", awards: "admin itdesk" };
  var NOTICE_KEY = "kund-staff-denied";
  var pageId = document.body && document.body.getAttribute("data-nav");
  if (me && pageId && (ACCESS[pageId] || "admin").split(" ").indexOf(me.role) === -1) {
    try { window.sessionStorage.setItem(NOTICE_KEY, "1"); } catch (e) { /* ignore */ }
    DB.log("staff.access_denied", me.username, pageId);
    window.location.replace(HOME[me.role] || "reception.html");
    return;
  }
  var denied = false;
  try { denied = window.sessionStorage.getItem(NOTICE_KEY) === "1"; window.sessionStorage.removeItem(NOTICE_KEY); } catch (e) { /* ignore */ }
  if (denied) {
    var sayDenied = function () { if (window.KUND && window.KUND.toast) window.KUND.toast("Your role doesn't have access to that page."); };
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
  // Phase 1: no checks and no lock — Sign in always opens the staff portal.
  //   - username of an active staff member → signed in as that person (their role's menu)
  //   - empty / unknown username            → the Event Administrator (full menu)
  // Phase 2 (server): real password check; after 5 failed attempts sign-in is locked for 1 MINUTE.
  var form = document.querySelector("form[data-staff-login]");
  if (form) {
    write(LOCK, null);                       // clear any lock left by an earlier version
    form.addEventListener("submit", function (event) {
      event.preventDefault();
      var username = form.querySelector("#staff-user").value.trim().toLowerCase();
      var staff = DB.all("staff").filter(function (s) { return s.username === username && s.active; })[0] ||
                  DB.all("staff").filter(function (s) { return s.role === "admin" && s.active; })[0];
      if (!staff) { window.location.href = "dashboard.html"; return; }
      write(KEY, { id: staff.id });
      DB.actor = staff.name;
      DB.log("staff.signed_in", staff.username, window.KUND_KIT ? window.KUND_KIT.ROLE[staff.role] : staff.role);
      window.location.href = HOME[staff.role] || "dashboard.html";
    });
    return;
  }

  /* ---------- Every other staff page: menu, sign out, badges ---------- */
  function onReady() {
    if (me) {
      document.querySelectorAll(".staff-nav [data-roles]").forEach(function (li) {
        li.hidden = li.getAttribute("data-roles").split(" ").indexOf(me.role) === -1;
      });
      document.querySelectorAll(".staff-nav__group").forEach(function (g) { g.hidden = !g.querySelector("li:not([hidden])"); });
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

  // A change attempted while viewing a past year is refused by the test database
  function readOnlyMessage(message) {
    if (String(message || "").indexOf(DB.READ_ONLY) === -1) return false;
    if (window.KUND && window.KUND.toast) window.KUND.toast("You're viewing a past event. Its records can't be changed.");
    return true;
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
      count.setAttribute("aria-label", b[1] + " pending");
    });
  }
  window.KUND_STAFF.refreshBadges = badges;

  if (window.KUND_COMPONENTS_READY) onReady();
  else document.addEventListener("components:ready", onReady);
})();
