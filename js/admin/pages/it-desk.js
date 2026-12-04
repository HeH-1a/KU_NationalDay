/** IT Desk — find & select a guest, record games one at a time, results table (phase 1: test database).
 *  Each game is added with DB.addGame / removed with DB.undoGame, so two desks never overwrite
 *  each other's totals. The win-rate display is in js/pages/it-desk.js (KUND_ITDESK.show). */
(function () {
  "use strict";
  var DB = window.KUND_DB, K = window.KUND_KIT;
  if (!DB || !K) return;

  var findForm = document.querySelector("[data-find-form]");
  var matches = document.querySelector("[data-matches]");
  var recorder = document.getElementById("recorder");
  var gameList = recorder.querySelector("[data-game-list]");
  var addButtons = recorder.querySelectorAll("[data-add-game]");
  var chips = document.querySelectorAll("nav.chips .chip");
  var tableSearch = document.querySelector('[aria-labelledby="records-title"] input[type="search"]');
  var filter = "all";
  var selected = "";
  var busy = false;

  // Not signed in = Event Administrator in phase 1 (same rule as the test database)
  function isAdmin() {
    var me = window.KUND_STAFF && window.KUND_STAFF.current;
    return !me || me.role === "admin";
  }
  function readOnly() { return !!(DB.readOnly && DB.readOnly()); }
  function show(played, won) { return window.KUND_ITDESK ? window.KUND_ITDESK.show(played, won) : K.eligible({ played: played, won: won }); }

  // Why games can't be added for this guest right now ("" = they can)
  function blockedReason(x) {
    if (!x) return "Find a guest to record their games.";
    if (readOnly()) return "You're viewing a past event. Its records can't be changed.";
    if (!x.active) return "This guest is inactive — results can't be recorded.";
    if (x.award && !isAdmin()) return "This guest already collected their award. Only an administrator can change these results.";
    if (!x.checkIn) return "Check this guest in at Reception first. Results are recorded for checked-in guests only.";
    if ((x.played || 0) >= K.gameRules().max) return "This guest has played the maximum number of games.";
    return "";
  }

  function select(id) {
    var x = id ? DB.get("guests", id) : null;
    selected = x ? x.id : "";
    recorder.setAttribute("data-guest", selected);
    var head = document.querySelector("[data-selected]");
    head.innerHTML = x ? "<strong>" + K.esc(x.name) + '</strong><span class="code-tag">' + x.id + "</span>"
      : '<span class="muted">No guest selected</span>';
    show(x ? x.played : 0, x ? x.won : 0);

    var reason = blockedReason(x);
    addButtons.forEach(function (b) { b.disabled = !!reason || busy; });
    var note = document.querySelector("[data-lock-note]");
    note.textContent = reason || (x.award
      ? "This guest already collected their award. As an administrator, you can still change the results."
      : "Once the award is collected, only an administrator can change this guest's results.");
    renderGames(x);
  }

  // This guest's games in the year being viewed, newest first, each with Undo
  function renderGames(x) {
    if (!x) { gameList.innerHTML = ""; return; }
    var games = DB.all("games").filter(function (m) { return m.guest === x.id; })
      .sort(function (a, b) { return (b.touched || 0) - (a.touched || 0); });
    // Locked, inactive or a past year: no Undo. Not checked in still allows Undo of a wrong entry.
    var canUndo = !readOnly() && x.active && !(x.award && !isAdmin());
    var rows = games.map(function (m) {
      return '<li class="list-row"><div class="list-row__main"><strong>' +
        (m.won ? '<span class="badge badge--ok">Won</span>' : '<span class="badge">Lost</span>') +
        '</strong><small><span class="tabular">' + K.esc(K.when(m.at)) + "</span> · <span>" + K.esc(m.by || "") + "</span></small></div>" +
        (canUndo ? '<button class="btn btn--ghost btn--sm" type="button" data-undo-game="' + K.esc(m.id) + '">Undo</button>' : "") + "</li>";
    });
    var earlier = Math.max(0, (x.played || 0) - games.length);
    if (earlier) {
      rows.push('<li class="list-row"><div class="list-row__main"><small class="muted"><span>Recorded earlier as totals (no game-by-game history):</span> <span class="tabular">' +
        earlier + "</span></small></div></li>");
    }
    gameList.innerHTML = rows.length ? rows.join("")
      : '<li class="list-row"><div class="list-row__main"><small class="muted">No games recorded this year.</small></div></li>';
  }

  // After every change: refresh, and send or withdraw the guest's award pop-up
  function afterChange(id, message) {
    var y = DB.get("guests", id);
    var qualifies = y && K.eligible(y);
    if (window.KUND_NOTICES && y) {
      if (qualifies) window.KUND_NOTICES.send({ to: y.id, type: "award" });
      else window.KUND_NOTICES.withdraw(y.id, "award");
    }
    select(id);
    renderTable();
    K.toast(qualifies && !y.award ? message.replace(".", " — this guest qualifies for an award.") : message);
  }

  // Add one game (won or lost)
  addButtons.forEach(function (b) {
    b.addEventListener("click", function () {
      if (busy || !selected) return;
      busy = true;                                         // one click = one game
      var won = b.getAttribute("data-add-game") === "win";
      var res = DB.addGame(selected, won);
      busy = false;
      if (!res.ok) { select(selected); K.toast(res.error); return; }
      afterChange(selected, won ? "Won game recorded." : "Lost game recorded.");
    });
  });

  // Undo one game
  gameList.addEventListener("click", function (event) {
    var b = event.target.closest("[data-undo-game]");
    if (!b || busy) return;
    var res = DB.undoGame(b.getAttribute("data-undo-game"));
    if (!res.ok) { select(selected); K.toast(res.error); return; }
    afterChange(selected, "Game removed.");
  });

  // Find: an exact Guest ID selects the guest; otherwise up to 8 matches are listed
  findForm.addEventListener("submit", function (event) {
    event.preventDefault();
    var text = findForm.querySelector("#find-q").value.trim();
    if (!text) return;
    var all = DB.all("guests"), id = K.normaliseGuestId(text);
    if (id) {
      if (all.some(function (x) { return x.id === id; })) { select(id); matches.innerHTML = ""; matches.hidden = true; return; }
    }
    var low = text.toLowerCase();
    var found = all.filter(function (x) { return (x.id + " " + x.name).toLowerCase().indexOf(low) !== -1; }).slice(0, 8);
    matches.hidden = false;
    matches.innerHTML = found.length ? found.map(function (x) {
      return '<li class="list-row"><span class="code-tag">' + x.id + '</span><div class="list-row__main"><strong>' + K.esc(x.name) + "</strong><small>" +
        (x.played ? x.played + " played · " + x.won + " won" : "No results yet") + '</small></div><button class="btn btn--outline btn--sm" type="button" data-select="' + x.id + '">Select</button></li>';
    }).join("") : '<li class="list-row"><div class="list-row__main"><small class="muted">No guests match “' + K.esc(text) + '”.</small></div></li>';
  });
  matches.addEventListener("click", function (event) {
    var b = event.target.closest("[data-select]");
    if (b) { select(b.getAttribute("data-select")); recorder.scrollIntoView({ behavior: "smooth", block: "center" }); }
  });

  // Recorded results table
  function renderTable() {
    var q = (tableSearch.value || "").trim().toLowerCase();
    var rows = DB.all("guests").filter(function (x) { return x.played > 0; });
    document.querySelector("[data-records-count]").textContent = rows.length + (rows.length === 1 ? " guest" : " guests");
    rows = rows.filter(function (x) {
      var el = K.eligible(x);
      if (filter === "eligible" && !el) return false;
      if (filter === "not-eligible" && el) return false;
      if (filter === "to-collect" && !(el && !x.award)) return false;
      if (filter === "collected" && !x.award) return false;
      return !q || (x.id + " " + x.name).toLowerCase().indexOf(q) !== -1;
    }).sort(function (a, b) { return (b.touched || 0) - (a.touched || 0) || (a.id < b.id ? -1 : 1); });
    document.querySelector('[aria-labelledby="records-title"] tbody').innerHTML = rows.length ? rows.map(function (x) {
      var badge = x.award ? '<span class="badge badge--ok">Collected</span>' : K.eligible(x) ? '<span class="badge badge--warn">To collect</span>' : '<span class="badge">Not eligible</span>';
      return '<tr><td><div class="cell-main"><span class="code-tag">' + x.id + "</span><strong>" + K.esc(x.name) + '</strong></div></td><td class="num">' + x.played +
        '</td><td class="num">' + x.won + '</td><td class="num">' + K.winRate(x) + "</td><td>" + badge + '</td><td class="small muted">' +
        (x.resultsAt ? K.when(x.resultsAt) : "—") + '</td></tr>';
    }).join("") : '<tr><td colspan="6" class="muted" style="text-align:center;padding:var(--s-6)">No results match.</td></tr>';
  }
  var FILTERS = ["all", "eligible", "not-eligible", "to-collect", "collected"];
  chips.forEach(function (chip, i) {
    chip.addEventListener("click", function (event) {
      event.preventDefault();
      filter = FILTERS[i];
      chips.forEach(function (c) { c.classList.toggle("is-active", c === chip); });
      renderTable();
    });
  });
  tableSearch.addEventListener("input", renderTable);

  matches.innerHTML = ""; matches.hidden = true;
  var start = K.param("id");
  select(start && DB.get("guests", start) ? start : DB.get("guests", "G-1042") ? "G-1042" : "");
  renderTable();
})();
