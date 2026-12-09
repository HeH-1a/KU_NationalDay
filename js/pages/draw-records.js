/**
 * draw-records.js — grand prize draw records on the draw page (phase 1: test database, js/admin/db.js).
 *
 * Keeps every draw — Guest ID, name, draw number, entries, time and decision (pending /
 * confirm / cancel) — in the "draws" table, and shows it on the page:
 *   - Draw history (tbody[data-draw-history]), newest first.
 *   - Waiting message ([data-pending-draw]) while a drawn winner has no decision yet.
 *   - Counters: registered guests, eligible entries, winners; the entry pool card.
 * Entry pool: guests checked in for the event year (active or not), not family members, never
 * drawn before this year.
 * Confirming a draw also announces "Grand prize" to the winner (Winners page).
 * Also sets the wheel's entry sample (data-entries) and already-drawn list (data-drawn).
 *
 * Phase 2: the server returns the same data; this file is replaced, draw-wheel.js stays.
 */
(function () {
  "use strict";

  var DB = window.KUND_DB, K = window.KUND_KIT;
  if (!DB) return;

  var banner = document.querySelector("[data-pending-draw]");
  var tbody = document.querySelector("[data-draw-history]");
  var wheel = document.querySelector("[data-wheel]");
  var STATUS = {
    pending: ["badge--warn", "Awaiting decision"],
    confirm: ["badge--ok", "Confirmed"],
    cancel: ["badge--danger", "Cancelled · absent"]
  };

  function draws() { return DB.all("draws").sort(function (a, b) { return b.no - a.no; }); }
  function find(id) { return draws().filter(function (d) { return d.guest === id; })[0] || null; }
  function drawnIds() { return draws().map(function (d) { return d.guest; }); }

  /**
   * The entry pool: guests checked in for the event year, not family members, and not drawn
   * before this year (confirmed or cancelled). A guest deactivated after check-in stays in.
   */
  function pool() {
    var drawn = drawnIds();
    return DB.all("guests").filter(function (g) {
      return !g.parent && !!g.checkIn && drawn.indexOf(g.id) === -1;
    });
  }

  function esc(s) { return K ? K.esc(s) : String(s); }
  function time(iso) { var m = /T(\d{2}:\d{2})/.exec(iso || ""); return m ? m[1] : ""; }

  function render() {
    var list = draws();
    if (tbody) {
      tbody.innerHTML = list.length ? list.map(function (d) {
        var s = STATUS[d.status];
        return '<tr data-draw-row="' + d.guest + '"><td class="num">' + d.no + '</td><td><div class="cell-main"><span class="code-tag">' + d.guest +
          "</span><strong>" + esc(d.name) + '</strong></div></td><td class="num">' + d.entries + '</td><td><span class="badge ' + s[0] + '" data-draw-status>' +
          s[1] + '</span></td><td class="small">' + time(d.at) + '</td><td class="small' + (d.decidedBy ? "" : " muted") + '" data-draw-by>' + esc(d.decidedBy || "—") + "</td></tr>";
      }).join("") : '<tr><td colspan="6" class="muted" style="text-align:center;padding:var(--s-5)">No draws yet.</td></tr>';
    }

    var stats = document.querySelectorAll('[aria-label="Draw counters"] .stat__value');
    if (stats.length === 3) {
      stats[0].textContent = DB.all("guests").length;
      stats[1].textContent = pool().length;
      stats[2].textContent = list.filter(function (d) { return d.status === "confirm"; }).length;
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
    if (countEl || listEl) {
      var ids = pool().map(function (g) { return g.id; });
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
    }

    // The wheel's segments show a sample of the real entry pool; decided draws never appear
    if (wheel) {
      wheel.setAttribute("data-entries", pool().map(function (g) { return g.id; }).slice(0, 40).join(" "));
      wheel.setAttribute("data-drawn", api.decidedIds().join(" "));
    }
  }

  var api = {
    /** The drawn winner still waiting for a decision, or null — { no, id, name, at }. */
    pending: function () {
      var p = draws().filter(function (d) { return d.status === "pending"; })[0];
      return p ? { no: p.no, id: p.guest, guest: p.guest, name: p.name, at: p.at } : null;
    },
    decidedIds: function () { return draws().filter(function (d) { return d.status !== "pending"; }).map(function (d) { return d.guest; }); },
    lastNo: function () { return draws().reduce(function (m, d) { return Math.max(m, d.no); }, 0); },
    /** Entry pool for the next draw (used by draw-service.js). */
    pool: function () { return pool().map(function (g) { return { id: g.id, name: g.name }; }); },
    /** A winner was drawn: record it as waiting for a decision. */
    record: function (id, name, no) {
      if (!find(id)) {
        var entries = pool().length;
        DB.insert("draws", { id: DB.nextId("draws", "D-"), no: no, guest: id, name: name, entries: entries, at: DB.now(), status: "pending", decidedBy: "" });
        DB.log("draw.drawn", id, "Draw #" + no + " · " + name);
      }
      render();
    },
    /** Confirm or cancel: record the decision; a confirmed winner is announced the grand prize. */
    decide: function (id, kind) {
      var d = find(id);
      if (!d || d.status !== "pending") { render(); return; }
      DB.update("draws", d.id, { status: kind, decidedBy: DB.actor });
      if (kind === "confirm") {
        DB.insert("winners", { id: DB.nextId("winners", "W-"), guest: d.guest, name: d.name, prize: "Grand prize", message: "", at: DB.now(), seen: false });
        DB.log("draw.finalized", d.guest, "Draw #" + d.no + " confirmed · grand prize announced");
      } else {
        DB.log("draw.cancelled", d.guest, "Draw #" + d.no + " · winner absent");
      }
      render();
    }
  };

  window.KUND_DRAW_RECORDS = api;
  render();
})();
