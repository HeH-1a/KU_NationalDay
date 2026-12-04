/** IT Desk — find & select a guest, record results, results table (phase 1: test database).
 *  The live win-rate preview and the guest's award pop-up stay in js/pages/it-desk.js. */
(function () {
  "use strict";
  var DB = window.KUND_DB, K = window.KUND_KIT;
  if (!DB || !K) return;

  var findForm = document.querySelector("[data-find-form]");
  var matches = document.querySelector("[data-matches]");
  var recorder = document.getElementById("recorder");
  var played = recorder.querySelector("#played"), won = recorder.querySelector("#won");
  var chips = document.querySelectorAll("nav.chips .chip");
  var tableSearch = document.querySelector('[aria-labelledby="records-title"] input[type="search"]');
  var filter = "all";
  var selected = K.param("id") || "G-1042";

  function select(id) {
    var x = DB.get("guests", id);
    if (!x) return;
    selected = id;
    recorder.setAttribute("data-guest", id);              // used by the award pop-up (js/pages/it-desk.js)
    var head = document.querySelector("[data-selected]");
    head.innerHTML = "<strong>" + K.esc(x.name) + '</strong><span class="code-tag">' + x.id + "</span>";
    played.value = x.played; won.value = x.won;
    played.dispatchEvent(new Event("input", { bubbles: true })); // refresh the live preview
    // Award lock: once the award is collected, only an administrator can change the results
    var locked = isLocked(x);
    recorder.toggleAttribute("data-locked", locked);        // js/pages/it-desk.js keeps Save disabled
    recorder.querySelectorAll("[data-stepper] input, [data-stepper] button").forEach(function (el) { el.disabled = locked; });
    var note = document.querySelector("[data-lock-note]");
    note.textContent = !x.active ? "This guest is inactive — results can't be recorded."
      : locked ? "This guest already collected their award. Only an administrator can change these results."
      : x.award ? "This guest already collected their award. As an administrator, you can still change the results."
      : "Once the award is collected, only an administrator can change this guest's results.";
    recorder.querySelector("[data-save]").disabled = !x.active || locked;
  }

  // Not signed in = Event Administrator in phase 1 (same rule as the test database)
  function isAdmin() {
    var me = window.KUND_STAFF && window.KUND_STAFF.current;
    return !me || me.role === "admin";
  }
  function isLocked(x) { return !!(x && x.award) && !isAdmin(); }

  // Checked again when saving (the award may have been collected at another desk meanwhile).
  // Runs before every other submit handler, so a refused save sends no award pop-up either.
  document.addEventListener("submit", function (event) {
    if (event.target !== recorder) return;
    var x = DB.get("guests", selected);
    if (!isLocked(x)) return;
    event.preventDefault();
    event.stopImmediatePropagation();
    select(x.id);
    K.toast("This guest already collected their award. Only an administrator can change these results.");
  }, true);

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

  // Save results
  recorder.addEventListener("submit", function (event) {
    event.preventDefault();
    var x = DB.get("guests", selected);
    if (!x || !x.active) return;
    var p = Math.max(0, parseInt(played.value, 10) || 0), w = Math.max(0, parseInt(won.value, 10) || 0);
    if (w > p) return;
    var had = !!x.played;
    DB.update("guests", x.id, { played: p, won: w, resultsAt: DB.now() });
    DB.log(had ? "results.updated" : "results.recorded", x.id, w + " won of " + p + " played");
    var y = DB.get("guests", x.id);
    renderTable();
    K.toast("Results saved for " + x.name + (K.eligible(y) && !y.award ? " — qualifies for an award." : "."));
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
  select(DB.get("guests", selected) ? selected : "G-1042");
  renderTable();
})();
