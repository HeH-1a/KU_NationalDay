/** Awards — to collect / collected / all eligible, mark collected once, undo (phase 1: test database). */
(function () {
  "use strict";
  var DB = window.KUND_DB, K = window.KUND_KIT;
  if (!DB || !K) return;

  var search = document.querySelector('.card__body input[type="search"]');
  var pending = null; // Guest ID in the open dialog

  // Can the signed-in account use everything on this page? True for both roles (the Event desks
  // section belongs to administrators and IT Desk); false for an account deactivated mid-session.
  // Not signed in = false (and staff-session.js sends the page to sign-in).
  function canManage() { return DB.canOpen("awards"); }

  function row(x, right) {
    return '<li class="list-row"><span class="code-tag">' + x.id + '</span><div class="list-row__main"><strong>' + K.esc(x.name) + "</strong><small>" +
      right.sub + "</small></div>" + right.action + "</li>";
  }
  function empty(text) { return '<li class="list-row"><div class="list-row__main"><small class="muted">' + text + "</small></div></li>"; }

  function render() {
    var q = (search.value || "").trim().toLowerCase();
    var guests = DB.all("guests").sort(function (a, b) { return a.id < b.id ? -1 : 1; });
    var eligible = guests.filter(function (x) { return x.active && K.eligible(x); });
    // Every collected award is listed, even if an administrator later lowered the results
    var collected = guests.filter(function (x) { return x.award; });
    var toCollect = eligible.filter(function (x) { return !x.award; });

    var stats = document.querySelectorAll(".stat-grid .stat__value");
    stats[0].textContent = eligible.length; stats[1].textContent = collected.length; stats[2].textContent = toCollect.length;
    var counts = document.querySelectorAll("[data-tabs] .tab__count");
    counts[0].textContent = toCollect.length; counts[1].textContent = collected.length; counts[2].textContent = eligible.length;

    var match = function (x) { return !q || (x.id + " " + x.name).toLowerCase().indexOf(q) !== -1; };
    var score = function (x) { return x.won + " of " + x.played + " won · " + K.winRate(x); };

    document.querySelector("#panel-collect ul").innerHTML = toCollect.filter(match).map(function (x) {
      return row(x, { sub: score(x), action: '<button class="btn btn--success btn--sm" type="button" data-collect="' + x.id + '">Mark as collected</button>' });
    }).join("") || empty(q ? "No guests match." : "Nobody is waiting to collect an award.");

    document.querySelector("#panel-collected ul").innerHTML = collected.filter(match).map(function (x) {
      return row(x, { sub: "<span>Collected</span> <span>" + K.esc(K.time(x.award.at)) + "</span> · <span>by</span> <span>" + K.esc(x.award.by) + "</span>",
        action: canManage() ? '<button class="btn btn--danger btn--sm" type="button" data-undo="' + x.id + '">Undo</button>' : "" });
    }).join("") || empty(q ? "No guests match." : "No awards collected yet.");

    document.querySelector("#panel-eligible ul").innerHTML = eligible.filter(match).map(function (x) {
      return row(x, { sub: score(x), action: x.award ? '<span class="badge badge--ok">Collected</span>' : '<span class="badge badge--warn">To collect</span>' });
    }).join("") || empty(q ? "No guests match." : "No eligible guests yet.");
  }

  document.addEventListener("click", function (event) {
    var c = event.target.closest("[data-collect]"), u = event.target.closest("[data-undo]");
    if (c) {
      pending = c.getAttribute("data-collect");
      var x = DB.get("guests", pending);
      document.querySelector("#collect-dialog .dialog__header p").textContent =
        x.name + " · " + x.id + " · " + K.winRate(x) + ". If another desk already marked this guest, you'll be told and nothing changes.";
      K.open("collect-dialog");
    }
    if (u && canManage()) {
      pending = u.getAttribute("data-undo");
      var y = DB.get("guests", pending);
      document.querySelector("#undo-dialog .dialog__header p").textContent =
        y.name + " will appear in “To collect” again. The change is recorded in the activity log.";
      K.open("undo-dialog");
    }
  });

  document.querySelector("[data-collect-confirm]").addEventListener("click", function () {
    var x = DB.get("guests", pending);
    K.close("collect-dialog");
    if (!x) return;
    if (x.award) { K.toast("This guest already collected an award.", x.name); render(); return; }
    if (!K.eligible(x)) { K.toast("This guest doesn't have enough wins for an award yet."); render(); return; }
    if (!x.active) { K.toast("This guest is inactive — the award can't be collected."); render(); return; }
    DB.update("guests", x.id, { award: { at: DB.now(), by: DB.actor } });
    DB.log("award.collected", x.id, x.name);
    render();
    K.toast("Award collected:", x.name);
  });

  document.querySelector("[data-undo-confirm]").addEventListener("click", function () {
    var x = DB.get("guests", pending);
    K.close("undo-dialog");
    if (!x || !x.award || !canManage()) return;
    DB.update("guests", x.id, { award: null });
    DB.log("award.undone", x.id, x.name);
    render();
    K.toast("Collection undone. The guest is back in “To collect”:", x.name);
  });

  search.addEventListener("input", render);
  render();
})();
