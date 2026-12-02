/**
 * staff-session.js — who is signed in to the staff portal (phase 1 stand-in for the server session).
 * Loaded on every staff page after db.js and kit.js.
 *
 *  - Staff sign-in (pages/staff/login.html, form[data-staff-login]): any ACTIVE username from
 *    Staff accounts signs in; the password is not checked in phase 1 (phase 2: the server checks
 *    the hashed password). Unknown or inactive usernames are refused; 5 failed attempts lock
 *    sign-in for 15 minutes. The form never puts the username or password in the address.
 *  - Once signed in, the test database records actions under that person's name, and the menu
 *    shows only the pages for their role ([data-roles] on each menu item).
 *  - Not signed in: pages still work as "Event Administrator" so everything can be tested.
 *  - Sign out (sidebar icon) ends the staff session.
 *  - Menu badges: pending registrations and pending guest photos, live.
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

  /* ---------- Sign-in page ---------- */
  var form = document.querySelector("form[data-staff-login]");
  if (form) {
    var alertBox = document.querySelector("[data-login-error]");
    function fail(msg) { alertBox.hidden = false; alertBox.querySelector("p").textContent = msg; }
    form.addEventListener("submit", function (event) {
      event.preventDefault();
      if (!form.reportValidity()) return;
      var lock = read(LOCK) || { fails: 0, until: 0 };
      if (lock.until && Date.now() < lock.until) { fail("Too many attempts. Try again in 15 minutes."); return; }
      var username = form.querySelector("#staff-user").value.trim().toLowerCase();
      var staff = DB.all("staff").filter(function (s) { return s.username === username; })[0];
      if (!staff || !staff.active) {
        lock.fails = (lock.fails || 0) + 1;
        if (lock.fails >= 5) { lock.until = Date.now() + 15 * 60 * 1000; lock.fails = 0; }
        write(LOCK, lock);
        DB.actor = "System";   // nobody is signed in yet
        DB.log("staff.sign_in_failed", username || "—", staff ? "Account inactive" : "Unknown username");
        fail(lock.until && Date.now() < lock.until ? "Too many attempts. Try again in 15 minutes." : "The username or password is not correct.");
        return;
      }
      write(LOCK, null);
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
  }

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
