/**
 * navigation.js — structural navigation behaviour.
 *  - Mobile drawers (public nav, staff sidebar): [data-drawer-toggle="<id>"]
 *  - Staff role preview (shows which menu items each role sees): [data-role-preview]
 * Uses event delegation so it works with components injected by include.js.
 */
(function () {
  "use strict";

  /* ---------- Small storage helpers (storage may be unavailable) ---------- */
  function readPref(key) {
    try { return window.localStorage.getItem(key); } catch (e) { return null; }
  }
  function writePref(key, value) {
    try { window.localStorage.setItem(key, value); } catch (e) { /* ignore */ }
  }

  /* ---------- Drawers ---------- */
  var backdrop = null;

  function openDrawer(drawer, trigger) {
    drawer.classList.add("is-open");
    document.body.classList.add("no-scroll");
    document.querySelectorAll('[data-drawer-toggle="' + drawer.id + '"]').forEach(function (btn) {
      btn.setAttribute("aria-expanded", "true");
    });
    backdrop = document.createElement("div");
    backdrop.className = "drawer-backdrop";
    backdrop.addEventListener("click", function () { closeDrawer(drawer); });
    drawer.parentNode.insertBefore(backdrop, drawer);
    var focusable = drawer.querySelector("a, button");
    if (focusable) focusable.focus();
    drawer._trigger = trigger;
  }

  function closeDrawer(drawer) {
    drawer.classList.remove("is-open");
    document.body.classList.remove("no-scroll");
    document.querySelectorAll('[data-drawer-toggle="' + drawer.id + '"]').forEach(function (btn) {
      btn.setAttribute("aria-expanded", "false");
    });
    if (backdrop) { backdrop.remove(); backdrop = null; }
    if (drawer._trigger) drawer._trigger.focus();
  }

  document.addEventListener("click", function (event) {
    var toggle = event.target.closest("[data-drawer-toggle]");
    if (!toggle) return;
    var drawer = document.getElementById(toggle.getAttribute("data-drawer-toggle"));
    if (!drawer) return;
    if (drawer.classList.contains("is-open")) closeDrawer(drawer);
    else openDrawer(drawer, toggle);
  });

  document.addEventListener("keydown", function (event) {
    if (event.key !== "Escape") return;
    var open = document.querySelector(".site-nav.is-open, .staff-sidebar.is-open");
    if (open) closeDrawer(open);
  });

  /* Language switching lives in js/i18n/i18n.js */

  /* ---------- Staff role preview ---------- */
  function applyRole(role) {
    document.querySelectorAll("[data-roles]").forEach(function (item) {
      var roles = item.getAttribute("data-roles").split(" ");
      item.hidden = roles.indexOf(role) === -1;
    });
    // Hide nav groups that end up empty
    document.querySelectorAll(".staff-nav__group").forEach(function (group) {
      var visible = group.querySelectorAll("li:not([hidden])").length;
      group.hidden = visible === 0;
    });
    document.querySelectorAll("[data-role-preview]").forEach(function (select) { select.value = role; });
    document.querySelectorAll("[data-role-label]").forEach(function (label) {
      label.textContent = { admin: "Administrator", reception: "Reception", itdesk: "IT Desk" }[role] || role;
    });
  }

  document.addEventListener("change", function (event) {
    var select = event.target.closest("[data-role-preview]");
    if (!select) return;
    applyRole(select.value);
    writePref("kund-role", select.value);
  });

  function onReady() {
    if (document.querySelector("[data-role-preview]")) applyRole(readPref("kund-role") || "admin");
  }

  if (window.KUND_COMPONENTS_READY) onReady();
  else document.addEventListener("components:ready", onReady);
})();
