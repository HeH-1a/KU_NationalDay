/**
 * kit.js — small helpers shared by the staff page scripts (js/admin/pages/*.js).
 * Phase 1: used with the test database (db.js). Phase 2 keeps these helpers.
 */
(function () {
  "use strict";

  var MONTHS = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];
  var CATEGORY = { student: "Student", visitor: "Visitor", graduate: "Graduate", staff: "University staff" };
  var ROLE = { admin: "Administrator", reception: "Reception", itdesk: "IT Desk" };
  var ROLE_BADGE = { admin: "badge--sea", reception: "badge--info", itdesk: "badge--ok" };
  var root = document.documentElement.getAttribute("data-root") || "./";

  var kit = {
    CATEGORY: CATEGORY,
    ROLE: ROLE,
    ROLE_BADGE: ROLE_BADGE,
    /** Escape text for safe use inside HTML. */
    esc: function (s) {
      return String(s == null ? "" : s).replace(/[&<>"']/g, function (c) {
        return { "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c];
      });
    },
    initials: function (name) {
      var parts = String(name || "").replace(/^(Dr\.|Mr\.|Mrs\.|Ms\.)\s+/i, "").trim().split(/\s+/)
        .filter(function (p) { return !/^\d+$/.test(p); });            // "IT Desk 1" → IT, D
      if (parts.length && /^[A-Z]{2,}$/.test(parts[0])) return parts[0].slice(0, 2); // "IT Desk 1" → IT
      return ((parts[0] || "")[0] || "").toUpperCase() + ((parts.length > 1 ? parts[parts.length - 1][0] : "") || "").toUpperCase();
    },
    /** "2026-11-26T10:42" → "26 Nov, 10:42" (withYear → "26 Nov 2026, 10:42"). */
    when: function (iso, withYear) {
      if (!iso) return "—";
      var m = /^(\d{4})-(\d{2})-(\d{2})T?(\d{2}:\d{2})?/.exec(iso);
      if (!m) return iso;
      return parseInt(m[3], 10) + " " + MONTHS[parseInt(m[2], 10) - 1] + (withYear ? " " + m[1] : "") + (m[4] ? ", " + m[4] : "");
    },
    time: function (iso) { var m = /T(\d{2}:\d{2})/.exec(iso || ""); return m ? m[1] : ""; },
    category: function (c) { return CATEGORY[c] || c || ""; },
    /** Read ?name= from the address. */
    param: function (name) {
      var m = new RegExp("[?&]" + name + "=([^&]*)").exec(location.search);
      return m ? decodeURIComponent(m[1].replace(/\+/g, " ")) : "";
    },
    staffUrl: function (page, id) { return root + "pages/staff/" + page + (id ? "?id=" + encodeURIComponent(id) : ""); },
    /** "g1042", "1042", "G-1042" → "G-1042". */
    normaliseGuestId: function (v) {
      var m = String(v || "").trim().replace(/^NDG:/i, "").match(/^g?-?(\d{4,})$/i);
      return m ? "G-" + m[1] : "";
    },
    /** Temporary password shown once (letters and digits, no look-alikes). */
    /** Password rule: at least 8 characters, with a letter and a digit. */
    strongPassword: function (p) { return String(p || "").length >= 8 && /[A-Za-z]/.test(p) && /\d/.test(p); },
    /**
     * Phase 1 stand-in for the server's password_hash(): salted SHA-256, "sha256:<salt>:<hex>".
     * Only the hash is stored, never the password. Same format as js/session.js (guest sign-in).
     * Phase 2 replaces this with PHP password_hash() / password_verify().
     */
    hashPassword: function (pass, salt) {
      if (!salt) {
        var b = new Uint8Array(16); window.crypto.getRandomValues(b);
        salt = Array.prototype.map.call(b, function (n) { return ("0" + n.toString(16)).slice(-2); }).join("");
      }
      return window.crypto.subtle.digest("SHA-256", new TextEncoder().encode(salt + ":" + pass)).then(function (buf) {
        return "sha256:" + salt + ":" + Array.prototype.map.call(new Uint8Array(buf), function (n) { return ("0" + n.toString(16)).slice(-2); }).join("");
      });
    },
    tempPassword: function () {
      var chars = "abcdefghjkmnpqrstuvwxyzABCDEFGHJKLMNPQRSTUVWXYZ23456789", out = "";
      var buf = new Uint32Array(8);
      (window.crypto || {}).getRandomValues ? window.crypto.getRandomValues(buf) : buf.forEach(function (_, i) { buf[i] = Math.random() * 1e9; });
      for (var i = 0; i < 8; i++) out += chars[buf[i] % chars.length];
      return /\d/.test(out) ? out : out.slice(0, 7) + "7";
    },
    /** Toast: the message is translated; detail (a name, ID or number) is shown as it is. */
    toast: function (msg, detail) { if (window.KUND && window.KUND.toast) window.KUND.toast(msg, detail); },
    /** "Label: N" with the number apart, so the label translates in Arabic (js/i18n). */
    count: function (label, n) { return "<span>" + label + '</span> <span class="tabular">' + n + "</span>"; },
    /**
     * Guests (account holders) with the same email, or the same mobile number (last 8 digits).
     * Used before creating a Guest ID: a returning guest must keep their permanent Guest ID.
     */
    sameContact: function (guests, phone, email) {
      var e = String(email || "").trim().toLowerCase(), p = String(phone || "").replace(/\D/g, "").slice(-8);
      return (guests || []).filter(function (g) {
        if (g.parent) return false;
        return (e && (g.email || "").toLowerCase() === e) || (p.length === 8 && (g.phone || "").replace(/\D/g, "").slice(-8) === p);
      });
    },
    /**
     * Ask once before creating a second Guest ID for someone who may already have one: the first
     * submit shows the matching guests in the form; submitting again with the same details goes
     * ahead. Returns true when the form may create the guest.
     */
    confirmNew: function (form, matches, key) {
      var box = form.querySelector("[data-same-contact]");
      if (!box) {
        box = document.createElement("div");
        box.className = "alert alert--warn";
        box.setAttribute("data-same-contact", "");
        box.setAttribute("role", "alert");
        var at = form.querySelector(".form-actions"), body = form.querySelector(".dialog__body");
        if (at) at.parentNode.insertBefore(box, at); else (body || form).appendChild(box);
      }
      if (!matches.length || form.getAttribute("data-same-ok") === key) {
        box.hidden = true;
        form.removeAttribute("data-same-ok");
        return true;
      }
      form.setAttribute("data-same-ok", key);
      box.hidden = false;
      box.innerHTML = '<svg class="icon" aria-hidden="true"><use href="' + root + 'assets/icons/icons.svg#info"/></svg><div>' +
        '<p class="alert__title">This person may already have a Guest ID</p><p><span>A guest with the same mobile number or email already exists:</span> ' +
        matches.map(function (g) { return '<span class="code-tag">' + g.id + "</span> " + kit.esc(g.name); }).join(", ") + "</p>" +
        "<p>Guest IDs are permanent: use the existing Guest ID if it is the same person. If it is a different person, submit again to create a new Guest ID.</p></div>";
      return false;
    },
    /**
     * Award rule: at least the year's "wins needed" (default 4, out of at most 6 games).
     * The limits come from Event settings (KUND_DB.gameRules); rules can be passed in.
     */
    eligible: function (guest, rules) {
      var r = rules || (window.KUND_DB && window.KUND_DB.gameRules ? window.KUND_DB.gameRules() : { max: 6, wins: 4 });
      return (guest.won || 0) >= r.wins;
    },
    /** The year's game limits → { max, wins } (defaults 6 and 4). */
    gameRules: function () { return window.KUND_DB && window.KUND_DB.gameRules ? window.KUND_DB.gameRules() : { max: 6, wins: 4 }; },
    winRate: function (guest) { return guest.played > 0 ? Math.round((guest.won / guest.played) * 1000) / 10 + "%" : "—"; },
    /** Rank from the number of National Days attended (thresholds from Ranks settings). */
    rank: function (attended, thresholds) {
      var t = thresholds || { silver: 1, gold: 2, platinum: 3, crystal: 5 };
      if (attended >= t.crystal) return "crystal";
      if (attended >= t.platinum) return "platinum";
      if (attended >= t.gold) return "gold";
      if (attended >= t.silver) return "silver";
      return "none";
    },
    RANK_LABEL: { crystal: "Crystal", platinum: "Platinum", gold: "Gold", silver: "Silver", none: "No rank yet" },
    /** Placeholder image class for sample photos (ph, ph--2 … ph--6). */
    ph: function (n) { return "ph" + (n > 1 ? " ph--" + n : ""); },
    /** Turn a name into a short id: "Night market" → "night-market". */
    slug: function (s) { return String(s || "").toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "") || "item"; },
    /** Open / close a <dialog> by id. */
    open: function (id) { var d = document.getElementById(id); if (d && !d.open) d.showModal(); return d; },
    close: function (id) { var d = document.getElementById(id); if (d && d.open) d.close(); }
  };

  window.KUND_KIT = kit;
})();
