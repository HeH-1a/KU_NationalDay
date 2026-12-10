/**
 * Registrations list — tabs, search, type filter. Read from the server
 * (GET /api/registrations/list?year=…: the event year staff are viewing, default the active year).
 */
(function () {
  "use strict";
  var K = window.KUND_KIT, API = window.KUND_API, DB = window.KUND_ACCESS;
  if (!K || !API) return;

  var status = K.param("status") || "pending";
  var q = K.param("q").toLowerCase();
  var type = K.param("type");
  var tbody = document.querySelector("table tbody");

  // Keep the current tab when searching
  var form = document.querySelector("form.toolbar");
  var hidden = document.createElement("input");
  hidden.type = "hidden"; hidden.name = "status"; hidden.value = status;
  form.appendChild(hidden);
  form.querySelector("[name=q]").value = K.param("q");
  form.querySelector("[name=type]").value = type;

  function emptyRow(text) { return '<tr><td colspan="7" class="muted" style="text-align:center;padding:var(--s-6)">' + K.esc(text) + "</td></tr>"; }
  var BADGE = { pending: "badge--warn badge--dot", approved: "badge--ok", rejected: "badge--danger" };
  var LABEL = { pending: "Pending", approved: "Approved", rejected: "Rejected" };

  function render(regs) {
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

    var rows = regs.filter(function (r) {
      if (status !== "all" && r.status !== status) return false;
      if (type && r.type !== type) return false;
      if (q) {
        var ids = [r.guestId].concat(r.childIds || []).filter(Boolean).join(" ");
        var hay = [r.id, r.name, r.email, r.phone, r.note, ids, (r.children || []).join(" ")].join(" ").toLowerCase();
        if (hay.indexOf(q) === -1) return false;
      }
      return true;
    });

    tbody.innerHTML = rows.length ? rows.map(function (r) {
      var people = 1 + (r.children || []).length;
      var id = r.signIn === "email" ? r.email : r.phone;
      return '<tr><td><div class="cell-main"><span class="avatar">' + K.esc(K.initials(r.name)) + '</span><span><strong>' + K.esc(r.name) +
        '</strong><small>' + K.esc(r.note || "") + '</small></span></div></td><td>' + K.esc(K.category(r.type)) +
        '</td><td class="ltr small">' + K.esc(id || "—") + '</td><td class="num">' + people + '</td><td class="small">' + K.esc(K.when(r.submitted)) +
        '</td><td><span class="badge ' + BADGE[r.status] + '">' + LABEL[r.status] + '</span></td><td class="actions"><a class="btn btn--outline btn--sm" href="' +
        K.staffUrl("registration-detail.html", r.id) + '">' + (r.status === "pending" ? "Review" : "Open") + '</a></td></tr>';
    }).join("") : emptyRow("No applications match.");

    var showing = document.querySelector(".pagination span");
    if (showing) showing.innerHTML = K.count("Applications shown:", rows.length);
  }

  tbody.innerHTML = emptyRow("Loading…");
  API.get("registrations/list", { year: DB && DB.YEAR }).then(function (r) {
    if (!r.ok) { tbody.innerHTML = emptyRow(r.data.error.message); return; }
    render(r.data.registrations);
  });
})();
