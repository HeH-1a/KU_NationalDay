/**
 * navigation.js — structural navigation behaviour.
 *  - Mobile drawers (public nav, staff sidebar): [data-drawer-toggle="<id>"]
 *  - Staff menu search (filters the sidebar; Enter opens the first match): [data-nav-search]
 * Uses event delegation so it works with components injected by include.js.
 */
(function () {
  "use strict";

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

  /* ---------- Staff menu search ---------- */
  // Matches the visible page and section names, so it works in English and Arabic.
  // Typing a section name (e.g. "Gallery library") shows every page in that section.
  function filterStaffNav(input) {
    var query = input.value.trim().toLowerCase();
    var sidebar = input.closest(".staff-sidebar");
    var shown = 0;
    function has(el) { return !!el && el.textContent.toLowerCase().indexOf(query) !== -1; }
    sidebar.querySelectorAll(".staff-nav__group").forEach(function (group) {
      var sectionMatch = !query || has(group.querySelector(".staff-nav__label"));
      var groupShown = 0;
      group.querySelectorAll("li").forEach(function (item) {
        var match = sectionMatch || has(item);
        item.hidden = !match;
        if (match) groupShown++;
      });
      group.hidden = groupShown === 0;
      shown += groupShown;
    });
    var empty = sidebar.querySelector("[data-nav-search-empty]");
    if (empty) empty.hidden = shown > 0;
  }

  document.addEventListener("input", function (event) {
    var input = event.target.closest && event.target.closest("[data-nav-search]");
    if (input) filterStaffNav(input);
  });

  document.addEventListener("keydown", function (event) {
    var input = event.target.closest && event.target.closest("[data-nav-search]");
    if (!input) return;
    if (event.key === "Enter") {
      var first = input.closest(".staff-sidebar").querySelector(".staff-nav li:not([hidden]) a");
      if (first && input.value.trim()) { event.preventDefault(); window.location.href = first.href; }
    } else if (event.key === "Escape" && input.value) {
      event.stopPropagation();
      input.value = "";
      filterStaffNav(input);
    }
  });

  /* ---------- Staff menu keeps its scroll position between pages ---------- */
  // Each menu click loads a new page; remember how far the sidebar was scrolled and
  // restore it, then make sure the chosen (active) item is in view.
  var SCROLL_KEY = "kund-sidebar-scroll";
  function saveSidebarScroll() {
    var sidebar = document.querySelector(".staff-sidebar");
    if (!sidebar) return;
    try { window.sessionStorage.setItem(SCROLL_KEY, String(sidebar.scrollTop)); } catch (e) { /* ignore */ }
  }
  document.addEventListener("click", function (event) {
    if (event.target.closest && event.target.closest(".staff-sidebar a")) saveSidebarScroll();
  });
  window.addEventListener("pagehide", saveSidebarScroll);

  function restoreSidebarScroll() {
    var sidebar = document.querySelector(".staff-sidebar");
    if (!sidebar) return;
    var saved = null;
    try { saved = window.sessionStorage.getItem(SCROLL_KEY); } catch (e) { /* ignore */ }
    if (saved !== null) sidebar.scrollTop = parseInt(saved, 10) || 0;
    var active = sidebar.querySelector(".staff-nav a.is-active");
    if (active) {
      var a = active.getBoundingClientRect(), s = sidebar.getBoundingClientRect();
      if (a.top < s.top || a.bottom > s.bottom) active.scrollIntoView({ block: "center" });
    }
  }
  if (window.KUND_COMPONENTS_READY) restoreSidebarScroll();
  else document.addEventListener("components:ready", restoreSidebarScroll);
})();
