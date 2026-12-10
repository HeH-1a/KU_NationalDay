/**
 * Activity log — every recorded action, newest first, filter by action.
 * From the server's audit log (GET /api/activity/list; administrators only). Until Stage 4 it
 * also shows the actions still recorded by the browser stand-in (pages not connected yet),
 * merged by time.
 */
(function () {
  "use strict";
  var DB = window.KUND_DB, K = window.KUND_KIT, API = window.KUND_API;
  if (!DB || !K || !API) return;

  var GROUPS = [
    ["Guests", /^(guest|attendance)\./], ["Registrations", /^registration\./], ["Prizes", /^(results|award|draw|winner)\./],
    ["Programme & news", /^(activity|announcement)\./], ["Gallery", /^(photo|photos|album|category)\./],
    ["System", /^(staff|ranks|settings|event|system|testdata)\./]
  ];
  var filter = K.param("action");
  var select = document.getElementById("action-filter");
  var tbody = document.querySelector("table tbody");
  var local = DB.all("activity");            // browser stand-in (until Stage 4)

  function options(actions) {
    var used = {};
    var html = '<option value="">All actions</option>' + GROUPS.map(function (g) {
      var items = actions.filter(function (a) { return g[1].test(a) && !used[a]; });
      items.forEach(function (a) { used[a] = true; });
      return items.length ? '<optgroup label="' + g[0] + '">' + items.map(function (a) { return "<option>" + K.esc(a) + "</option>"; }).join("") + "</optgroup>" : "";
    }).join("");
    var other = actions.filter(function (a) { return !used[a]; });
    if (other.length) html += '<optgroup label="Other">' + other.map(function (a) { return "<option>" + K.esc(a) + "</option>"; }).join("") + "</optgroup>";
    select.innerHTML = html;
    select.value = filter;
  }

  function render(rows, total) {
    tbody.innerHTML = rows.length ? rows.map(function (a) {
      return '<tr><td class="small nowrap">' + K.esc(K.when(a.at)) + "</td><td" + (a.system ? ' class="muted"' : "") + ">" + K.esc(a.actor) +
        '</td><td><span class="code-tag">' + K.esc(a.action) + '</span></td><td class="small">' + K.esc([a.target, a.detail].filter(Boolean).join(" · ")) + "</td></tr>";
    }).join("") : '<tr><td colspan="4" class="muted" style="text-align:center;padding:var(--s-6)">No activity recorded' + (filter ? " for this action" : "") + ".</td></tr>";
    document.querySelector(".pagination").innerHTML = K.count("Entries shown:", rows.length + " / " + total);
  }

  tbody.innerHTML = '<tr><td colspan="4" class="muted" style="text-align:center;padding:var(--s-6)">Loading…</td></tr>';
  API.get("activity/list", { action: filter }).then(function (r) {
    if (!r.ok) { K.toast(r.data.error.message); render([], 0); return; }
    var mine = local.filter(function (a) { return !filter || a.action === filter; }).map(function (a) {
      return { at: a.at, actor: a.actor, system: a.actor === "System", action: a.action, target: a.target || "", detail: a.detail || "" };
    });
    var actions = r.data.actions.slice();
    local.forEach(function (a) { if (actions.indexOf(a.action) === -1) actions.push(a.action); });
    actions.sort();
    options(actions);
    var rows = r.data.rows.concat(mine).sort(function (a, b) { return a.at < b.at ? 1 : a.at > b.at ? -1 : 0; });
    render(rows, r.data.total + local.length);
  });
})();
