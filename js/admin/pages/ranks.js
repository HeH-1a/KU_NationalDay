/** Ranks & attendance — counts per rank, thresholds, attendance per year, ranked guests (phase 1: test database). */
(function () {
  "use strict";
  var DB = window.KUND_DB, K = window.KUND_KIT;
  if (!DB || !K) return;

  var ORDER = ["silver", "gold", "platinum", "crystal", "none"];
  var rankFilter = K.param("rank");
  var thForm = document.querySelector("[data-thresholds]");
  var searchForm = document.querySelector('[aria-labelledby="ranked-title"] form[role="search"]');
  var searchInput = searchForm.querySelector("input");
  searchInput.value = K.param("q");

  function emblem(rank) {
    return '<span class="rank-emblem rank-emblem--sm' + (rank === "silver" ? "" : " rank-emblem--" + rank) + '" aria-hidden="true"></span>';
  }

  function render() {
    var t = DB.thresholds();
    ["silver", "gold", "platinum", "crystal"].forEach(function (r) { thForm.querySelector("#th-" + r).value = t[r]; });

    var guests = DB.all("guests").filter(function (x) { return x.active; });
    var byRank = { silver: 0, gold: 0, platinum: 0, crystal: 0, none: 0 };
    guests.forEach(function (x) { byRank[K.rank((x.attendance || []).length, t)]++; });

    // Rank tiles (each one filters the list below)
    document.querySelectorAll('nav[aria-label="Filter by rank"] a').forEach(function (a, i) {
      var r = ORDER[i];
      a.querySelector(".stat__value").textContent = byRank[r];
      a.classList.toggle("card--sea", r === rankFilter);
      a.setAttribute("href", r === rankFilter ? "ranks.html" : "?rank=" + r);
      if (r === rankFilter) a.setAttribute("aria-current", "true"); else a.removeAttribute("aria-current");
    });

    // Attendance per year: check-ins (this year) vs added by an administrator
    var years = {}, checkedIn = {};
    DB.allYears("participation").forEach(function (p) { if (p.checkIn) checkedIn[p.guest + "@" + p.year] = true; });
    DB.all("guests").forEach(function (x) {
      (x.attendance || []).forEach(function (y) {
        years[y] = years[y] || { checkins: 0, admin: 0 };
        if (checkedIn[x.id + "@" + y]) years[y].checkins++; else years[y].admin++;
      });
    });
    var list = Object.keys(years).sort().reverse();
    document.querySelector('[aria-labelledby="years-title"] tbody').innerHTML = list.length ? list.map(function (y) {
      var v = years[y];
      return "<tr><td>" + y + '</td><td class="num">' + v.checkins + '</td><td class="num">' + v.admin + '</td><td class="num">' + (v.checkins + v.admin) + "</td></tr>";
    }).join("") : '<tr><td colspan="4" class="muted">No attendance recorded yet.</td></tr>';

    // Guests by rank
    var q = searchInput.value.trim().toLowerCase();
    var ranked = guests.filter(function (x) {
      var r = K.rank((x.attendance || []).length, t);
      if (rankFilter ? r !== rankFilter : r === "none") return false;
      return !q || (x.id + " " + x.name).toLowerCase().indexOf(q) !== -1;
    }).sort(function (a, b) { return (b.attendance || []).length - (a.attendance || []).length || (a.id < b.id ? -1 : 1); });
    document.querySelector('[aria-labelledby="ranked-title"] tbody').innerHTML = ranked.length ? ranked.map(function (x) {
      var r = K.rank((x.attendance || []).length, t);
      return '<tr><td><div class="cell-main"><span class="code-tag">' + x.id + "</span><strong>" + K.esc(x.name) + '</strong></div></td><td><span class="cell-main">' +
        (r === "none" ? emblem("none") : emblem(r)) + K.RANK_LABEL[r] + '</span></td><td class="num">' + (x.attendance || []).length + '</td><td class="small">' +
        (x.attendance || []).slice().sort().join(", ") + '</td><td class="actions"><a class="btn btn--ghost btn--sm" href="' + K.staffUrl("guest-detail.html", x.id) + '">Open</a></td></tr>';
    }).join("") : '<tr><td colspan="5" class="muted" style="text-align:center;padding:var(--s-6)">No guests match.</td></tr>';
    var pag = document.querySelector('[aria-labelledby="ranked-title"] .pagination');
    if (pag) pag.innerHTML = K.count("Ranked guests shown:", ranked.length) + (rankFilter ? " · <span>" + K.RANK_LABEL[rankFilter] + "</span>" : "");
  }

  // Save thresholds: whole numbers 1–100, each higher than the one before
  thForm.addEventListener("submit", function (event) {
    event.preventDefault();
    if (!thForm.reportValidity()) return;
    var v = {};
    ["silver", "gold", "platinum", "crystal"].forEach(function (r) { v[r] = parseInt(thForm.querySelector("#th-" + r).value, 10); });
    if (!(v.silver < v.gold && v.gold < v.platinum && v.platinum < v.crystal)) {
      K.toast("Each rank must need more National Days than the one before."); return;
    }
    DB.setSetting("ranks", v);
    DB.log("ranks.thresholds", "", "Silver " + v.silver + " · Gold " + v.gold + " · Platinum " + v.platinum + " · Crystal " + v.crystal);
    render();
    K.toast("Rank thresholds saved — ranks are recalculated.");
  });

  searchForm.addEventListener("submit", function (event) { event.preventDefault(); render(); });
  searchInput.addEventListener("input", render);
  render();
})();
