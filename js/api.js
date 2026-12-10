/**
 * api.js — how pages talk to the server (PHP API at /api/…, see server/api/).
 *
 *   KUND_API.session()            → Promise of {csrf, year, games, staff, guest} (asked once per page)
 *   KUND_API.get("staff/list")     → Promise of {ok, status, data} (a reading request)
 *   KUND_API.post("photos/upload", formData) also sends files (a FormData body)
 *   KUND_API.post("staff/login", {username, password})
 *                                 → Promise of {ok, status, data}; on refusal data.error.message
 *                                   is a plain English message (js/i18n translates it on screen)
 *
 * Every POST sends the session's CSRF token (X-CSRF-Token) and JSON, with the cookie of this
 * site only. A missing/expired token is fetched again and the request tried once more.
 * The server can't be reached (offline, or the site opened without the PHP server):
 * {ok: false, status: 0, data: {error: {code: "offline", message: "…"}}}.
 *
 * Loaded before js/session.js (public and guest pages) and js/admin/staff-session.js (staff).
 */
(function () {
  "use strict";

  // The API lives next to the js/ folder: ".../js/api.js" → ".../api/"
  var me = document.currentScript && document.currentScript.src;
  var BASE = me ? me.replace(/js\/api\.js(\?.*)?$/, "api/") : "/api/";
  var OFFLINE = "The server can't be reached. Check your connection and try again.";

  var current = null;      // Promise of the session reply
  var token = "";

  function call(method, path, body) {
    var headers = { Accept: "application/json" };
    var isForm = typeof window.FormData !== "undefined" && body instanceof window.FormData;
    if (method === "POST") {
      headers["X-CSRF-Token"] = token;
      if (!isForm) headers["Content-Type"] = "application/json";   // files: the browser sets the form type
    }
    return window.fetch(BASE + path, {
      method: method,
      headers: headers,
      credentials: "same-origin",
      cache: "no-store",
      body: method === "POST" ? (isForm ? body : JSON.stringify(body || {})) : undefined
    }).then(function (res) {
      return res.json().catch(function () { return {}; }).then(function (data) {
        if (data && typeof data.csrf === "string") token = data.csrf;
        if (!res.ok && !(data && data.error)) data = { error: { code: "server", message: res.status === 404 ? OFFLINE : "Something went wrong. Please try again." } };
        return { ok: res.ok, status: res.status, data: data || {} };
      });
    }, function () {
      return { ok: false, status: 0, data: { error: { code: "offline", message: OFFLINE } } };
    });
  }

  function session(fresh) {
    if (!current || fresh) {
      current = call("GET", "session").then(function (r) {
        return r.ok ? r.data : { offline: true, error: r.data.error, staff: undefined, guest: undefined };
      });
    }
    return current;
  }

  function post(path, body) {
    return (token ? Promise.resolve() : session()).then(function () {
      return call("POST", path, body);
    }).then(function (r) {
      if (r.status !== 403 || !r.data.error || r.data.error.code !== "csrf") return r;
      return session(true).then(function () { return call("POST", path, body); });   // token expired: once more
    });
  }

  /** GET a reading request, e.g. get("activity/list", {action: "staff.created"}). */
  function get(path, params) {
    var q = params ? Object.keys(params).filter(function (k) { return params[k] != null && params[k] !== ""; })
      .map(function (k) { return encodeURIComponent(k) + "=" + encodeURIComponent(params[k]); }).join("&") : "";
    return call("GET", path + (q ? "?" + q : ""));
  }

  /**
   * The address of a gallery picture: media("photo", "P-12") or media("guest", "S-3", true)
   * (true = the 480 px thumbnail). The server checks who may see each one.
   */
  function media(kind, id, thumb) {
    return BASE + "media/" + (kind === "guest" ? "guest" : "photo") + "?id=" + encodeURIComponent(id) + (thumb ? "&size=t" : "");
  }

  window.KUND_API = { session: session, get: get, post: post, media: media, OFFLINE: OFFLINE };
})();
