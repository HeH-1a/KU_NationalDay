/**
 * Dashboard — live figures for the event year staff are viewing, from the server
 * (GET /api/dashboard/summary?year=…; Overview: administrators and IT Desk).
 */
(function () {
  "use strict";
  var K = window.KUND_KIT, API = window.KUND_API, DB = window.KUND_ACCESS;
  if (!K || !API) return;

  var CATS = ["student", "visitor", "graduate", "staff"];
  var CLASS = { student: "c-student", visitor: "c-visitor", graduate: "c-graduate", staff: "c-staff" };
  var LABEL = { student: "Students", visitor: "Visitors", graduate: "Graduates", staff: "University staff" };
  var picker = document.querySelector('[aria-labelledby="regstats-title"] select');

  var data = null;
  function render() {
    if (!data) return;
    var d = data;
    var v = document.querySelectorAll(".stat-grid .stat__value"), m = document.querySelectorAll(".stat-grid .stat__meta");
    v[0].textContent = d.guests; m[0].innerHTML = '<span class="tabular">' + d.online + "</span> <span>online</span> · " + '<span class="tabular">' + (d.guests - d.online) + "</span> <span>at desks</span>";
    v[1].textContent = d.checkedIn; m[1].innerHTML = '<span class="tabular">' + (d.guests ? Math.round(d.checkedIn * 100 / d.guests) : 0) + "%</span> <span>of guests</span>";
    v[2].textContent = d.results;
    v[3].textContent = d.qualified;
    v[4].textContent = d.collected; m[4].innerHTML = K.count("Still to collect:", d.qualified - d.collected);
    v[5].textContent = d.winners;

    // Registration statistics by category
    var stats = d.categories;
    var total = d.guests || 1;
    var bar = document.querySelector(".share-bar");
    bar.innerHTML = stats.map(function (s) { return '<span class="' + CLASS[s.category] + '" style="--v:' + Math.round(s.approved * 100 / total) + '"></span>'; }).join("");
    bar.setAttribute("aria-hidden", "true");             // the legend below gives the same figures as text
    document.querySelector(".legend").innerHTML = stats.map(function (s) {
      // Every registration type can have family members
      return '<li><i class="' + CLASS[s.category] + '"></i><span><span>' + LABEL[s.category] + '</span> · <span class="tabular">' + s.approved + "</span>" +
        (s.children ? ' (<span>family members:</span> <span class="tabular">' + s.children + "</span>)" : "") + "</span></li>";
    }).join("");
    var only = picker.value;
    document.querySelector('[aria-labelledby="regstats-title"] tbody').innerHTML = stats.filter(function (s) { return !only || s.category === only; }).map(function (s) {
      return "<tr><td>" + LABEL[s.category] + '</td><td class="num">' + s.approved + '</td><td class="num">' + s.checked + '</td><td class="num">' + s.online +
        '</td><td class="num">' + s.desk + '</td><td class="num">' + (s.families || "—") + '</td><td class="num">' + s.pending + "</td></tr>";
    }).join("");

    // Check-ins per hour on event day (16:00–23:00)
    var max = Math.max.apply(null, d.hours.map(function (h) { return h.count; }).concat(1));
    document.querySelector(".bars").innerHTML = d.hours.map(function (h) {
      return '<div class="bars__col"><span class="bars__bar" style="--h:' + Math.round(h.count * 100 / max) + '%" data-value="' + h.count + '"></span><span class="bars__label">' + h.hour + ":00</span></div>";
    }).join("");

    // Recent activity (latest 4 entries of the activity log)
    document.querySelector('[aria-labelledby="recent-title"] .list-plain').innerHTML = d.recent.length ? d.recent.map(function (a) {
      return '<li class="list-row"><span class="avatar">' + K.esc(K.initials(a.actor)) + '</span><div class="list-row__main"><strong>' +
        K.esc(a.detail || a.action) + '</strong><small><span class="code-tag">' + K.esc(a.action) + "</span> · " + K.esc(a.actor) + (a.target ? " · " + K.esc(a.target) : "") +
        '</small></div><time class="small muted">' + K.esc(K.time(a.at)) + "</time></li>";
    }).join("") : '<li class="list-row"><div class="list-row__main"><small class="muted">No activity yet.</small></div></li>';
  }

  picker.addEventListener("change", render);
  API.get("dashboard/summary", { year: DB && DB.YEAR }).then(function (r) {
    if (!r.ok) { K.toast(r.data.error.message); return; }
    data = r.data;
    render();
  });
})();
