/**
 * staff-session.js — who is signed in to the staff portal.
 * Loaded on every staff page after api.js, db.js and kit.js.
 *
 *  - Staff sign-in (pages/staff/login.html, form[data-staff-login]) goes to the server
 *    (POST /api/staff/login): username + password, checked against the password hash; after 5
 *    wrong passwords sign-in is locked for 1 minute. The server's message is shown in
 *    [data-login-error]. The form never puts the username or password in the address.
 *  - The signed-in staff member (id, name, username, role) is kept in this browser
 *    (localStorage "kund-staff") so pages open at once; on every page load (and when the tab
 *    comes back into view) the server confirms it. Signed out, expired (2 hours idle) or
 *    deactivated → sent to the sign-in page; role or name changed → the page loads again.
 *    The server checks the role again on every request.
 *  - NOT signed in: every staff page goes to the sign-in page (?next= brings you back).
 *  - The menu shows only the pages for the role. Roles and pages are one list in
 *    js/admin/db.js ("Staff permissions"), the same as server/lib/permissions.php:
 *    Administrator = everything, IT Desk = every section except Event content and System.
 *  - Sign out (sidebar icon) ends the staff session on the server.
 *  - Menu badges (and [data-pending-count] badges): pending registrations and guest photos, live.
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

  var API = window.KUND_API;
  var saved = read(KEY);           // {id, name, username, role}, saved at sign-in; the server confirms it below
  var me = saved && saved.id && saved.role ? saved : null;
  var isLogin = !!document.querySelector("form[data-staff-login]");
  var thisPage = window.location.pathname.split("/").pop() || "dashboard.html";
  // Not signed in: the sign-in page, then back here
  if (!me && !isLogin) {
    window.location.replace("login.html?next=" + encodeURIComponent(thisPage));
    return;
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
  // The server confirms who is signed in: signed out, expired or deactivated → sign-in page;
  // role or name changed → load again so the checks above use the new role.
  // The server can't be reached → the page stays (the server refuses changes on its own).
  function confirmSession(fresh) {
    if (!API || !me) return;
    API.session(fresh).then(function (s) {
      if (s.offline) return;
      if (!s.staff) {
        write(KEY, null);
        try { window.sessionStorage.setItem(ENDED_KEY, "1"); } catch (e) { /* ignore */ }
        window.location.replace("login.html?next=" + encodeURIComponent(thisPage));
        return;
      }
      if (s.staff.id !== me.id || s.staff.role !== me.role || s.staff.name !== me.name) {
        write(KEY, s.staff);
        window.location.reload();
        return;
      }
      // Temporary bridge (until Stage 4): the server's active year and game limits, copied into
      // the browser stand-in; load again when they changed so the page shows them
      if (DB.mirrorServer && DB.mirrorServer({ year: s.year, games: s.games })) window.location.reload();
    });
  }
  if (me && !isLogin) {
    confirmSession(false);
    document.addEventListener("visibilitychange", function () { if (document.visibilityState === "visible") confirmSession(true); });
    // Signed in or out in another tab: load again
    window.addEventListener("storage", function (event) { if (event.key === KEY) window.location.reload(); });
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
  // POST /api/staff/login. Refusals (wrong username or password, locked for 1 minute after 5
  // failures, inactive account, server not reachable) show the server's message.
  var form = document.querySelector("form[data-staff-login]");
  if (form) {
    write(LOCK, null);                       // clear any lock left by an earlier version
    // ?next= only ever points to another staff page of this portal
    var nextMatch = /[?&]next=([^&]+)/.exec(window.location.search);
    var next = nextMatch ? decodeURIComponent(nextMatch[1]) : "";
    if (!/^[a-z-]+\.html$/.test(next) || next === "login.html") next = "";
    form.addEventListener("submit", function (event) {
      event.preventDefault();
      var user = form.querySelector("#staff-user"), pass = form.querySelector("#staff-password");
      var box = document.querySelector("[data-login-error]"), text = box && box.querySelector("[data-login-error-text]");
      var button = form.querySelector('[type="submit"]');
      if (box) box.hidden = true;
      if (!API) return;
      button.disabled = true;
      button.setAttribute("aria-busy", "true");
      API.post("staff/login", { username: user.value.trim(), password: pass.value }).then(function (r) {
        button.disabled = false;
        button.removeAttribute("aria-busy");
        if (r.ok && r.data.staff) {
          write(KEY, r.data.staff);
          window.location.href = next || DB.homeFor(r.data.staff.role);
          return;
        }
        if (text) text.textContent = r.data.error.message;
        if (box) box.hidden = false;
        pass.value = "";
        (user.value.trim() ? pass : user).focus();
      });
    });
    // Sent here because the session ended (signed out elsewhere, 2 hours idle, or deactivated)
    var ended = false;
    try { ended = window.sessionStorage.getItem(ENDED_KEY) === "1"; window.sessionStorage.removeItem(ENDED_KEY); } catch (e) { /* ignore */ }
    if (ended) {
      var sayEnded = function () { if (window.KUND && window.KUND.toast) window.KUND.toast("Your session has ended. Please sign in again."); };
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
    if (signOut) signOut.addEventListener("click", function (event) {
      event.preventDefault();
      var go = function () { write(KEY, null); window.location.href = signOut.href; };
      if (API) API.post("staff/logout", {}).then(go); else go();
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

  // Menu badges: applications waiting (from the server, Stage 3b) and guest photos waiting
  // (still the browser stand-in until the Gallery is connected). fresh = ask the server again.
  function badges(fresh) {
    if (!API) { showBadges(0); return; }
    API.session(fresh === true).then(function (s) {
      showBadges(s && s.pending ? s.pending.registrations || 0 : 0);
    });
  }
  function showBadges(pendingRegs) {
    var pendingPhotos = DB.all("guestPhotos").filter(function (p) { return p.status === "pending"; }).length;
    [["registrations", pendingRegs], ["photo-approval", pendingPhotos]].forEach(function (b) {
      var link = document.querySelector('.staff-nav a[data-nav-id="' + b[0] + '"]');
      if (!link) return;
      var count = link.querySelector(".staff-nav__count");
      if (!b[1]) { if (count) count.remove(); return; }
      if (!count) { count = document.createElement("span"); count.className = "staff-nav__count"; link.appendChild(count); }
      count.textContent = b[1];
    });
    // The same counts on other buttons, e.g. the dashboard's quick actions (hidden at 0)
    [["registrations", pendingRegs], ["photo-approval", pendingPhotos]].forEach(function (b) {
      document.querySelectorAll('[data-pending-count="' + b[0] + '"]').forEach(function (el) {
        el.textContent = b[1];
        el.hidden = !b[1];
      });
    });
  }
  window.KUND_STAFF.refreshBadges = badges;

  if (window.KUND_COMPONENTS_READY) onReady();
  else document.addEventListener("components:ready", onReady);
})();
