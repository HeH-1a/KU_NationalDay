/**
 * Ranks & attendance — counts per rank, thresholds, attendance per year, ranked guests.
 * Read from and saved on the server (GET /api/ranks/get, POST /api/ranks/thresholds;
 * Ceremony & ranks). A guest's rank = the National Days they attended (check-ins and years added
 * by an administrator) against the thresholds; saving new thresholds changes every rank at once.
 */
(function () {
  "use strict";
  var K = window.KUND_KIT, API = window.KUND_API;
  if (!K || !API) return;

  var ORDER = ["silver", "gold", "platinum", "crystal", "none"];
  var rankFilter = K.param("rank");
  var thForm = document.querySelector("[data-thresholds]");
  var searchForm = document.querySelector('[aria-labelledby="ranked-title"] form[role="search"]');
  var searchInput = searchForm.querySelector("input");
  var rankedBody = document.querySelector('[aria-labelledby="ranked-title"] tbody');
  var yearsBody = document.querySelector('[aria-labelledby="years-title"] tbody');
  searchInput.value = K.param("q");
  // Found by data-rank-tiles: the aria-label is translated on the Arabic page
  var tiles = document.querySelectorAll("[data-rank-tiles] a");
  var data = null;

  function emblem(rank) {
    return '<span class="rank-emblem rank-emblem--sm' + (rank === "silver" ? "" : " rank-emblem--" + rank) + '" aria-hidden="true"></span>';
  }
  function fillThresholds(t) {
    ["silver", "gold", "platinum", "crystal"].forEach(function (r) { thForm.querySelector("#th-" + r).value = t[r]; });
  }

  function render() {
    var t = data.thresholds;
    var guests = data.guests.filter(function (x) { return x.active; });
    var byRank = { silver: 0, gold: 0, platinum: 0, crystal: 0, none: 0 };
    guests.forEach(function (x) { byRank[K.rank(x.attendance.length, t)]++; });

    // Rank tiles (each one filters the list below)
    tiles.forEach(function (a, i) {
      var r = ORDER[i];
      a.querySelector(".stat__value").textContent = byRank[r];
      a.classList.toggle("card--sea", r === rankFilter);
      a.setAttribute("href", r === rankFilter ? "ranks.html" : "?rank=" + r);
      if (r === rankFilter) a.setAttribute("aria-current", "true"); else a.removeAttribute("aria-current");
    });

    // Attendance per year: check-ins vs added by an administrator
    yearsBody.innerHTML = data.years.length ? data.years.map(function (v) {
      return "<tr><td>" + v.year + '</td><td class="num">' + v.checkins + '</td><td class="num">' + v.admin + '</td><td class="num">' + (v.checkins + v.admin) + "</td></tr>";
    }).join("") : '<tr><td colspan="4" class="muted">No attendance recorded yet.</td></tr>';

    // Guests by rank
    var q = searchInput.value.trim().toLowerCase();
    var ranked = guests.filter(function (x) {
      var r = K.rank(x.attendance.length, t);
      if (rankFilter ? r !== rankFilter : r === "none") return false;
      return !q || (x.id + " " + x.name).toLowerCase().indexOf(q) !== -1;
    }).sort(function (a, b) { return b.attendance.length - a.attendance.length || (a.id < b.id ? -1 : 1); });
    rankedBody.innerHTML = ranked.length ? ranked.map(function (x) {
      var r = K.rank(x.attendance.length, t);
      return '<tr><td><div class="cell-main"><span class="code-tag">' + K.esc(x.id) + "</span><strong>" + K.esc(x.name) + '</strong></div></td><td><span class="cell-main">' +
        emblem(r) + K.RANK_LABEL[r] + '</span></td><td class="num">' + x.attendance.length + '</td><td class="small">' +
        x.attendance.join(", ") + '</td><td class="actions"><a class="btn btn--ghost btn--sm" href="' + K.staffUrl("guest-detail.html", x.id) + '">Open</a></td></tr>';
    }).join("") : '<tr><td colspan="5" class="muted" style="text-align:center;padding:var(--s-6)">No guests match.</td></tr>';
    var pag = document.querySelector('[aria-labelledby="ranked-title"] .pagination');
    if (pag) pag.innerHTML = K.count("Ranked guests shown:", ranked.length) + (rankFilter ? " · <span>" + K.RANK_LABEL[rankFilter] + "</span>" : "");
  }

  function load() {
    return API.get("ranks/get").then(function (r) {
      if (!r.ok) { rankedBody.innerHTML = '<tr><td colspan="5" class="muted">' + K.esc(r.data.error.message) + "</td></tr>"; return; }
      data = r.data;
      fillThresholds(data.thresholds);
      render();
    });
  }

  // Save thresholds: whole numbers 1–100, each higher than the one before (the server checks too)
  var saveBtn = thForm.querySelector('[type="submit"]');
  thForm.addEventListener("submit", function (event) {
    event.preventDefault();
    if (!thForm.reportValidity() || !data) return;
    var v = {};
    ["silver", "gold", "platinum", "crystal"].forEach(function (r) { v[r] = parseInt(thForm.querySelector("#th-" + r).value, 10); });
    if (!(v.silver < v.gold && v.gold < v.platinum && v.platinum < v.crystal)) {
      K.toast("Each rank must need more National Days than the one before."); return;
    }
    if (saveBtn) saveBtn.disabled = true;
    API.post("ranks/thresholds", v).then(function (r) {
      if (saveBtn) saveBtn.disabled = false;
      if (!r.ok) { K.toast(r.data.error.message); return; }
      data.thresholds = r.data.thresholds;
      fillThresholds(data.thresholds);
      render();
      K.toast("Rank thresholds saved — ranks are recalculated.");
    });
  });

  searchForm.addEventListener("submit", function (event) { event.preventDefault(); if (data) render(); });
  searchInput.addEventListener("input", function () { if (data) render(); });
  rankedBody.innerHTML = '<tr><td colspan="5" class="muted" style="text-align:center;padding:var(--s-6)">Loading…</td></tr>';
  load();
})();
