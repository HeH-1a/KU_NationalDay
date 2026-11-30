/**
 * include.js — loads shared HTML components into pages.
 *
 * Usage in a page:
 *   <html data-root="../../">            path from this page back to the project root
 *   <body data-nav="programme">          id of the nav item to highlight
 *   <div data-include="site-header"></div>
 *
 * The placeholder is replaced by components/<name>.html. Inside components,
 * {{root}} is replaced with the page's data-root so links work at any depth.
 * Fires "components:ready" on document once every include has loaded.
 *
 * Note: fetch() does not work on file:// URLs, so pages must be served over
 * HTTP (VS Code Live Server, or `python -m http.server` — see README).
 */
(function () {
  "use strict";

  var root = document.documentElement.getAttribute("data-root") || "./";

  // Signed-in guests get the guest version of a component on shared pages (see session.js):
  //   <div data-include="site-header" data-include-guest="guest-header"></div>
  //   <div data-include-guest="guest-tabbar"></div>   (loaded only when signed in)
  var signedIn = !!(window.KUND_SESSION && window.KUND_SESSION.signedIn);

  function loadInclude(el) {
    var name = el.getAttribute("data-include");
    if (signedIn && el.hasAttribute("data-include-guest")) name = el.getAttribute("data-include-guest");
    if (!name) { el.remove(); return Promise.resolve(); }
    return fetch(root + "components/" + name + ".html")
      .then(function (res) {
        if (!res.ok) throw new Error("Component not found: " + name);
        return res.text();
      })
      .then(function (html) {
        var tpl = document.createElement("template");
        tpl.innerHTML = html.split("{{root}}").join(root).trim();
        el.replaceWith(tpl.content);
      })
      .catch(function (err) {
        console.error(err);
      });
  }

  function markActiveNav() {
    var current = document.body.getAttribute("data-nav");
    if (!current) return;
    document.querySelectorAll("[data-nav-id]").forEach(function (link) {
      if (link.getAttribute("data-nav-id") === current) {
        link.classList.add("is-active");
        link.setAttribute("aria-current", "page");
      }
    });
  }

  function showFileProtocolNotice() {
    var note = document.createElement("div");
    note.className = "dev-notice";
    note.setAttribute("role", "status");
    note.innerHTML =
      "<strong>Shared header, sidebar and footer can't load from a file:// address.</strong> " +
      "Open the project through a local server (VS Code “Live Server”, or run " +
      "<code>python -m http.server 5500</code> in the project folder).";
    document.body.prepend(note);
  }

  function init() {
    var placeholders = Array.prototype.slice.call(document.querySelectorAll("[data-include], [data-include-guest]"));
    if (signedIn && document.documentElement.getAttribute("data-page-access") === "shared") {
      document.body.classList.add("layout-guest"); // room for the phone tab bar
    }
    if (location.protocol === "file:" && placeholders.length) showFileProtocolNotice();

    Promise.all(placeholders.map(loadInclude)).then(function () {
      markActiveNav();
      window.KUND_COMPONENTS_READY = true;
      document.dispatchEvent(new CustomEvent("components:ready"));
    });
  }

  if (document.readyState === "loading") {
    document.addEventListener("DOMContentLoaded", init);
  } else {
    init();
  }
})();
