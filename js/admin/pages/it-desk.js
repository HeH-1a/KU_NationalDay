/** IT Desk — find & select a guest, enter their totals, results table (phase 1: test database).
 *  Totals (games played, games won) are counted from the guest's physical game tickets and saved
 *  with DB.setResults. The desk sends the totals it showed, so a save is refused if another desk
 *  changed them in the meantime. The win-rate display is in js/pages/it-desk.js (KUND_ITDESK.show). */
(function () {
  "use strict";
  var DB = window.KUND_DB, K = window.KUND_KIT;
  if (!DB || !K) return;

  var findForm = document.querySelector("[data-find-form]");
  var matches = document.querySelector("[data-matches]");
  var recorder = document.getElementById("recorder");
  var totalsForm = recorder.querySelector("[data-totals-form]");
  var playedIn = totalsForm.querySelector("#t-played"), wonIn = totalsForm.querySelector("#t-won");
  var saveBtn = totalsForm.querySelector("[data-save-totals]");
  var chips = document.querySelectorAll("nav.chips .chip");
  var tableSearch = document.querySelector('[aria-labelledby="records-title"] input[type="search"]');
  var filter = "all";
  var selected = "";
  var shown = null; // { played, won } as last shown for the selected guest

  // Can the signed-in account use everything on this page? True for both roles (the Event desks
  // section belongs to administrators and IT Desk); false for an account deactivated mid-session.
  // Not signed in = Event Administrator in phase 1.
  function canManage() { return DB.canOpen("it-desk"); }
  function readOnly() { return !!(DB.readOnly && DB.readOnly()); }
  function show(played, won) { return window.KUND_ITDESK ? window.KUND_ITDESK.show(played, won) : K.eligible({ played: played, won: won }); }
  // The browser shows field messages itself, so translate them here (js/i18n/i18n.js)
  function tr(s) { return window.KUND_I18N && window.KUND_I18N.t ? window.KUND_I18N.t(s) : s; }

  // Why results can't be entered for this guest right now ("" = they can)
  function blockedReason(x) {
    if (!x) return "Find a guest to enter their results.";
    if (readOnly()) return "You're viewing a past event. Its records can't be changed.";
    if (!x.active) return "This guest is inactive — results can't be recorded.";
    if (x.award && !canManage()) return "This guest already collected their award. Your account can't change these results.";
    if (!x.checkIn) return "Check this guest in at Reception first. Results are recorded for checked-in guests only.";
    return "";
  }

  function select(id) {
    var x = id ? DB.get("guests", id) : null;
    selected = x ? x.id : "";
    shown = x ? { played: x.played || 0, won: x.won || 0 } : null;
    recorder.setAttribute("data-guest", selected);
    var head = document.querySelector("[data-selected]");
    head.innerHTML = x ? "<strong>" + K.esc(x.name) + '</strong><span class="code-tag">' + x.id + "</span>"
      : '<span class="muted">No guest selected</span>';
    show(x ? x.played : 0, x ? x.won : 0);

    var reason = blockedReason(x), max = K.gameRules().max;
    playedIn.max = max; wonIn.max = max;
    playedIn.value = x ? x.played || 0 : ""; wonIn.value = x ? x.won || 0 : "";
    [playedIn, wonIn, saveBtn].forEach(function (el) { el.disabled = !!reason; });
    checkTotals();
    var note = document.querySelector("[data-lock-note]");
    note.textContent = reason || (x.award
      ? "This guest already collected their award. As an administrator, you can still change the results."
      : "Once the award is collected, only an administrator can change this guest's results.");
  }

  // Field messages: whole numbers, played within the maximum games, won no more than played
  function checkTotals() {
    var max = K.gameRules().max, p = Number(playedIn.value), w = Number(wonIn.value);
    var whole = function (el, n) { return el.value !== "" && n >= 0 && Math.floor(n) === n; };
    playedIn.setCustomValidity(!whole(playedIn, p) ? tr("Enter whole numbers of 0 or more.")
      : p > max ? tr("Games played can't be more than the maximum games.") : "");
    wonIn.setCustomValidity(!whole(wonIn, w) ? tr("Enter whole numbers of 0 or more.")
      : whole(playedIn, p) && w > p ? tr("Games won can't be more than games played.") : "");
  }
  totalsForm.addEventListener("input", checkTotals);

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

  // Save the totals counted from the guest's tickets
  totalsForm.addEventListener("submit", function (event) {
    event.preventDefault();
    if (!selected) return;
    checkTotals();
    if (!totalsForm.reportValidity()) return;
    var res = DB.setResults(selected, playedIn.value, wonIn.value, shown);
    if (!res.ok) { select(selected); renderTable(); K.toast(res.error); return; }
    if (res.unchanged) { K.toast("No change. These are already the saved results."); return; }
    afterChange(selected, "Results saved.");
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
    document.querySelector("[data-records-count]").innerHTML = K.count("Guests:", rows.length);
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
