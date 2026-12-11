/**
 * draw-records.js — grand prize draw records on the draw page, from the server
 * (GET /api/draws/state?year=…, POST /api/draws/decide, POST /api/draws/redo; Ceremony & ranks).
 *
 * Shows every draw — Guest ID, name, draw number, entries, time and decision (pending /
 * confirm / cancel) — and:
 *   - Draw history (tbody[data-draw-history]), newest first.
 *   - Waiting message ([data-pending-draw]) while a drawn winner has no decision yet.
 *   - Counters: registered guests, eligible entries, winners; the entry pool card.
 * Entry pool (worked out by the server): account holders checked in for the event year (active
 * or not), not drawn this year. Family members are not in the draw. An administrator can put
 * drawn guests back (redo(): a winner loses the win; js/pages/draw-redo.js).
 * The server picks each winner (js/pages/draw-service.js) and records it at once; confirming
 * announces "Grand prize" to the winner (Winners page).
 * Also sets the wheel's entry sample (data-entries) and already-drawn list (data-drawn).
 *
 * window.KUND_DRAW_RECORDS.ready is a promise: the wheel (draw-wheel.js) starts once the
 * records have loaded. Viewing a past event year: readOnly is true and nothing can be drawn.
 */
(function () {
  "use strict";

  var K = window.KUND_KIT, API = window.KUND_API, DB = window.KUND_ACCESS;
  if (!API) return;

  var banner = document.querySelector("[data-pending-draw]");
  var tbody = document.querySelector("[data-draw-history]");
  var wheel = document.querySelector("[data-wheel]");
  // Found by data-draw-counters: the aria-label is translated on the Arabic page
  var stats = document.querySelectorAll("[data-draw-counters] .stat__value");
  var STATUS = {
    pending: ["badge--warn", "Awaiting decision"],
    confirm: ["badge--ok", "Confirmed"],
    cancel: ["badge--danger", "Cancelled · absent"]
  };
  var state = { draws: [], pool: [], registered: 0, confirmed: 0, nextNo: 1, readOnly: false };

  function esc(s) { return K ? K.esc(s) : String(s); }
  function time(iso) { var m = /T(\d{2}:\d{2})/.exec(iso || ""); return m ? m[1] : ""; }
  function toast(msg, detail) { if (K) K.toast(msg, detail); }

  function render() {
    var list = state.draws;
    if (tbody) {
      tbody.innerHTML = list.length ? list.map(function (d) {
        var s = STATUS[d.status];
        return '<tr data-draw-row="' + esc(d.guest) + '"><td class="num">' + d.no + '</td><td><div class="cell-main"><span class="code-tag">' + esc(d.guest) +
          "</span><strong>" + esc(d.name) + '</strong></div></td><td class="num">' + d.entries + '</td><td><span class="badge ' + s[0] + '" data-draw-status>' +
          s[1] + '</span></td><td class="small">' + time(d.at) + '</td><td class="small' + (d.decidedBy ? "" : " muted") + '" data-draw-by>' + esc(d.decidedBy || "—") + "</td></tr>";
      }).join("") : '<tr><td colspan="6" class="muted" style="text-align:center;padding:var(--s-5)">No draws yet.</td></tr>';
    }

    if (stats.length === 3) {
      stats[0].textContent = state.registered;
      stats[1].textContent = state.pool.length;
      stats[2].textContent = state.confirmed;
    }

    if (banner) {
      var p = api.pending();
      banner.hidden = !p;
      if (p) {
        banner.querySelector("[data-pending-id]").textContent = p.guest;
        banner.querySelector("[data-pending-name]").textContent = p.name;
        banner.querySelector("[data-pending-time]").textContent = time(p.at);
      }
    }

    // Entry pool card: count and Guest IDs (first 30)
    var countEl = document.querySelector("[data-pool-count]"), listEl = document.querySelector("[data-pool-list]");
    var ids = state.pool.map(function (g) { return g.id; });
    if (countEl) countEl.textContent = ids.length;
    if (listEl) {
      // One unbreakable span per Guest ID, so an ID never splits across lines ("G-" / "1017")
      listEl.textContent = ids.length ? "" : "—";
      ids.slice(0, 30).forEach(function (id, i) {
        if (i) listEl.appendChild(document.createTextNode(" · "));
        var span = document.createElement("span");
        span.className = "nowrap";
        span.textContent = id;
        listEl.appendChild(span);
      });
      if (ids.length > 30) listEl.appendChild(document.createTextNode(" · …"));
    }

    // The wheel's segments show a sample of the real entry pool; decided draws never appear
    if (wheel) {
      wheel.setAttribute("data-entries", ids.slice(0, 40).join(" "));
      wheel.setAttribute("data-drawn", api.decidedIds().join(" "));
    }
    // Tells the page the records changed (Redo the spin button, js/pages/draw-redo.js)
    document.dispatchEvent(new CustomEvent("kund:draws"));
  }

  function apply(data) {
    if (!data) return;
    ["draws", "pool", "registered", "confirmed", "nextNo"].forEach(function (k) { if (data[k] !== undefined) state[k] = data[k]; });
    if (data.readOnly !== undefined) state.readOnly = !!data.readOnly;
    render();
  }
  function load() {
    return API.get("draws/state", { year: DB && DB.YEAR }).then(function (r) {
      if (!r.ok) { toast(r.data.error.message); return; }
      apply(r.data);
    });
  }

  var api = {
    ready: null,
    /** True while staff view a past event year (nothing can be drawn or decided). */
    readOnly: function () { return state.readOnly; },
    /** The drawn winner still waiting for a decision, or null — { no, id, guest, name, at }. */
    pending: function () {
      var p = state.draws.filter(function (d) { return d.status === "pending"; })[0];
      return p ? { no: p.no, id: p.guest, guest: p.guest, name: p.name, at: p.at } : null;
    },
    decidedIds: function () { return state.draws.filter(function (d) { return d.status !== "pending"; }).map(function (d) { return d.guest; }); },
    lastNo: function () { return state.draws.reduce(function (m, d) { return Math.max(m, d.no); }, 0); },
    /** The number the next draw gets (numbers only count up, even after a redo). */
    nextNo: function () { return Math.max(state.nextNo || 1, api.lastNo() + 1); },
    /** This year's draws, newest first ({no, guest, name, status, …}). */
    draws: function () { return state.draws.slice(); },
    /** Entry pool for the next draw ({id, name}); the server makes the real pick. */
    pool: function () { return state.pool.slice(); },
    /** A winner was drawn by the server (draw-service.js): show it as waiting for a decision. */
    record: function (draw) {
      if (draw && draw.guest && !state.draws.some(function (d) { return d.no === draw.no; })) {
        state.draws.unshift(draw);
        state.pool = state.pool.filter(function (g) { return g.id !== draw.guest; });
      }
      render();
    },
    /** Confirm or cancel the waiting draw on the server; a confirmed winner is announced the grand prize. */
    decide: function (id, kind) {
      var d = state.draws.filter(function (x) { return x.guest === id && x.status === "pending"; })[0];
      if (!d) { render(); return Promise.resolve(false); }
      return API.post("draws/decide", { no: d.no, decision: kind }).then(function (r) {
        if (!r.ok) { toast(r.data.error.message); load(); return false; }
        apply(r.data);
        return true;
      });
    },
    /** Redo the spin for these Guest IDs (administrators): back into the draw; a winner loses the win. */
    redo: function (ids) {
      return API.post("draws/redo", { guests: ids }).then(function (r) {
        if (!r.ok) { toast(r.data.error.message, r.data.error.detail); load(); return false; }
        apply(r.data);
        return true;
      });
    },
    reload: load
  };

  api.ready = load();
  window.KUND_DRAW_RECORDS = api;
})();
