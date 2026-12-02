/** Registrations list — tabs, search, type filter (phase 1: test database). */
(function () {
  "use strict";
  var DB = window.KUND_DB, K = window.KUND_KIT;
  if (!DB || !K) return;

  var status = K.param("status") || "pending";
  var q = K.param("q").toLowerCase();
  var type = K.param("type");

  var regs = DB.all("registrations");
  var counts = { pending: 0, approved: 0, rejected: 0, all: regs.length };
  regs.forEach(function (r) { counts[r.status]++; });

  // Tabs: counts and the active one
  document.querySelectorAll("nav.tabs a.tab").forEach(function (a) {
    var s = (/status=(\w+)/.exec(a.getAttribute("href")) || [])[1];
    var c = a.querySelector(".tab__count");
    if (c) c.textContent = counts[s] || 0;
    var on = s === status;
    a.classList.toggle("is-active", on);
    if (on) a.setAttribute("aria-current", "page"); else a.removeAttribute("aria-current");
  });

  // Keep the current tab when searching
  var form = document.querySelector("form.toolbar");
  var hidden = document.createElement("input");
  hidden.type = "hidden"; hidden.name = "status"; hidden.value = status;
  form.appendChild(hidden);
  form.querySelector("[name=q]").value = K.param("q");
  form.querySelector("[name=type]").value = type;

  function children(r) { return (r.children || []).join(" ").toLowerCase(); }
  var rows = regs.filter(function (r) {
    if (status !== "all" && r.status !== status) return false;
    if (type && r.type !== type) return false;
    if (q) {
      var hay = [r.name, r.email, r.phone, r.note, (r.guestIds || []).join(" "), children(r)].join(" ").toLowerCase();
      if (hay.indexOf(q) === -1) return false;
    }
    return true;
  });

  var BADGE = { pending: "badge--warn badge--dot", approved: "badge--ok", rejected: "badge--danger" };
  var LABEL = { pending: "Pending", approved: "Approved", rejected: "Rejected" };
  var tbody = document.querySelector("table tbody");
  tbody.innerHTML = rows.length ? rows.map(function (r) {
    var people = 1 + (r.children || []).length;
    var id = r.signIn === "email" ? r.email : r.phone;
    return '<tr><td><div class="cell-main"><span class="avatar">' + K.esc(K.initials(r.name)) + '</span><span><strong>' + K.esc(r.name) +
      '</strong><small>' + K.esc(r.note || "") + '</small></span></div></td><td>' + K.esc(K.category(r.type)) +
      '</td><td class="ltr small">' + K.esc(id || "—") + '</td><td class="num">' + people + '</td><td class="small">' + K.esc(K.when(r.submitted)) +
      '</td><td><span class="badge ' + BADGE[r.status] + '">' + LABEL[r.status] + '</span></td><td class="actions"><a class="btn btn--outline btn--sm" href="' +
      K.staffUrl("registration-detail.html", r.id) + '">' + (r.status === "pending" ? "Review" : "Open") + '</a></td></tr>';
  }).join("") : '<tr><td colspan="7" class="muted" style="text-align:center;padding:var(--s-6)">No applications match.</td></tr>';

  var showing = document.querySelector(".pagination span");
  if (showing) showing.textContent = rows.length ? "Showing 1–" + rows.length + " of " + rows.length : "Showing 0 of 0";
})();
