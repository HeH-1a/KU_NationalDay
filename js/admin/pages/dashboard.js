/** Dashboard — live figures from the test database (phase 1). */
(function () {
  "use strict";
  var DB = window.KUND_DB, K = window.KUND_KIT;
  if (!DB || !K) return;

  var CATS = ["student", "visitor", "graduate", "staff"];
  var CLASS = { student: "c-student", visitor: "c-visitor", graduate: "c-graduate", staff: "c-staff" };
  var LABEL = { student: "Students", visitor: "Visitors", graduate: "Graduates", staff: "University staff" };
  var picker = document.querySelector('[aria-labelledby="regstats-title"] select');

  function render() {
    var guests = DB.all("guests");
    var active = guests.filter(function (g) { return g.active; });
    var online = guests.filter(function (g) { return g.source === "online"; }).length;
    var checked = guests.filter(function (g) { return g.checkIn; }).length;
    var results = guests.filter(function (g) { return g.played > 0; }).length;
    var qualified = active.filter(function (g) { return K.eligible(g); });
    var collected = qualified.filter(function (g) { return g.award; }).length;
    var winners = DB.all("draws").filter(function (d) { return d.status === "confirm"; }).length;

    var v = document.querySelectorAll(".stat-grid .stat__value"), m = document.querySelectorAll(".stat-grid .stat__meta");
    v[0].textContent = guests.length; m[0].innerHTML = '<span class="tabular">' + online + "</span> <span>online</span> · " + '<span class="tabular">' + (guests.length - online) + "</span> <span>at desks</span>";
    v[1].textContent = checked; m[1].innerHTML = '<span class="tabular">' + (guests.length ? Math.round(checked * 100 / guests.length) : 0) + "%</span> <span>of guests</span>";
    v[2].textContent = results;
    v[3].textContent = qualified.length;
    v[4].textContent = collected; m[4].innerHTML = K.count("Still to collect:", qualified.length - collected);
    v[5].textContent = winners;

    // Registration statistics by category
    var pending = DB.all("registrations").filter(function (r) { return r.status === "pending"; });
    var stats = CATS.map(function (c) {
      var inCat = guests.filter(function (g) { return g.category === c; });
      return {
        c: c, approved: inCat.length,
        checked: inCat.filter(function (g) { return g.checkIn; }).length,
        online: inCat.filter(function (g) { return g.source === "online"; }).length,
        desk: inCat.filter(function (g) { return g.source !== "online"; }).length,
        children: inCat.filter(function (g) { return g.parent; }).length,
        families: inCat.filter(function (g) { return !g.parent && guests.some(function (k) { return k.parent === g.id; }); }).length,
        pending: pending.filter(function (r) { return r.type === c; }).reduce(function (n, r) { return n + 1 + (r.children || []).length; }, 0)
      };
    });
    var total = guests.length || 1;
    var bar = document.querySelector(".share-bar");
    bar.innerHTML = stats.map(function (s) { return '<span class="' + CLASS[s.c] + '" style="--v:' + Math.round(s.approved * 100 / total) + '"></span>'; }).join("");
    bar.setAttribute("aria-hidden", "true");             // the legend below gives the same figures as text
    document.querySelector(".legend").innerHTML = stats.map(function (s) {
      // Every registration type can have family members
      return '<li><i class="' + CLASS[s.c] + '"></i><span><span>' + LABEL[s.c] + '</span> · <span class="tabular">' + s.approved + "</span>" +
        (s.children ? ' (<span>family members:</span> <span class="tabular">' + s.children + "</span>)" : "") + "</span></li>";
    }).join("");
    var only = picker.value;
    document.querySelector('[aria-labelledby="regstats-title"] tbody').innerHTML = stats.filter(function (s) { return !only || s.c === only; }).map(function (s) {
      return "<tr><td>" + LABEL[s.c] + '</td><td class="num">' + s.approved + '</td><td class="num">' + s.checked + '</td><td class="num">' + s.online +
        '</td><td class="num">' + s.desk + '</td><td class="num">' + (s.families || "—") + '</td><td class="num">' + s.pending + "</td></tr>";
    }).join("");

    // Check-ins per hour on event day (16:00–23:00)
    var hours = [];
    for (var h = 16; h <= 23; h++) hours.push(h);
    var per = hours.map(function (h) {
      return guests.filter(function (g) { return g.checkIn && parseInt((g.checkIn.at.split("T")[1] || "0"), 10) === h; }).length;
    });
    var max = Math.max.apply(null, per.concat(1));
    document.querySelector(".bars").innerHTML = hours.map(function (h, i) {
      return '<div class="bars__col"><span class="bars__bar" style="--h:' + Math.round(per[i] * 100 / max) + '%" data-value="' + per[i] + '"></span><span class="bars__label">' + h + ":00</span></div>";
    }).join("");

    // Recent activity (latest 4 entries of the activity log)
    var log = DB.all("activity").slice(0, 4);
    document.querySelector('[aria-labelledby="recent-title"] .list-plain').innerHTML = log.length ? log.map(function (a) {
      return '<li class="list-row"><span class="avatar">' + K.esc(K.initials(a.actor)) + '</span><div class="list-row__main"><strong>' +
        K.esc(a.detail || a.action) + '</strong><small><span class="code-tag">' + K.esc(a.action) + "</span> · " + K.esc(a.actor) + (a.target ? " · " + K.esc(a.target) : "") +
        '</small></div><time class="small muted">' + K.esc(K.time(a.at)) + "</time></li>";
    }).join("") : '<li class="list-row"><div class="list-row__main"><small class="muted">No activity yet.</small></div></li>';
  }

  picker.addEventListener("change", render);
  render();
})();
