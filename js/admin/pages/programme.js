/** Programme — add, edit, hide/show, delete activities; missing-Arabic flag (phase 1: test database). */
(function () {
  "use strict";
  var DB = window.KUND_DB, K = window.KUND_KIT;
  if (!DB || !K) return;

  var dialog = document.getElementById("activity-dialog");
  var form = dialog.querySelector("form");
  var editing = null, deleting = null;
  var DAYS = ["Sunday", "Monday", "Tuesday", "Wednesday", "Thursday", "Friday", "Saturday"];
  var MONTHS = ["January", "February", "March", "April", "May", "June", "July", "August", "September", "October", "November", "December"];

  function dayLabel(iso) {
    var p = iso.split("-"), d = new Date(+p[0], +p[1] - 1, +p[2]);
    return DAYS[d.getDay()] + " " + d.getDate() + " " + MONTHS[d.getMonth()] + " " + d.getFullYear();
  }
  function minutes(t) { var p = t.split(":"); return +p[0] * 60 + +p[1]; }
  function allEvening(a) { return minutes(a.end) - minutes(a.start) >= 180; }

  function render() {
    var list = DB.all("activities").sort(function (a, b) { return (a.date + a.start) < (b.date + b.start) ? -1 : 1; });
    var dates = [];
    list.forEach(function (a) { if (dates.indexOf(a.date) === -1) dates.push(a.date); });
    document.querySelector("#day-title").lastChild.textContent = dates.length === 1 ? dayLabel(dates[0]) : dates.length ? dates.length + " days" : "No activities yet";
    document.querySelector("[data-activity-count]").textContent = list.length + (list.length === 1 ? " activity" : " activities");
    var html = "", lastDate = null;
    list.forEach(function (a) {
      if (dates.length > 1 && a.date !== lastDate) {
        html += '<tr><th colspan="6" scope="colgroup" style="background:var(--c-pearl)">' + dayLabel(a.date) + "</th></tr>";
        lastDate = a.date;
      }
      var ar = a.titleAr ? '<small class="muted" lang="ar" dir="rtl">' + K.esc(a.titleAr) + "</small>" : '<small class="muted">No Arabic title</small>';
      var status = (a.visible ? '<span class="badge badge--ok">Visible</span>' : '<span class="badge">Hidden</span>') +
        (allEvening(a) ? ' <span class="badge badge--info">All evening</span>' : "") +
        (!a.titleAr ? ' <span class="badge badge--warn">Missing Arabic</span>' : "");
      html += '<tr><td class="tabular nowrap">' + a.start + "–" + a.end + "</td><td><strong>" + K.esc(a.titleEn) + "</strong><br>" + ar + "</td><td>" +
        K.esc(a.locEn || "—") + "</td><td>" + K.esc(a.category) + "</td><td>" + status + '</td><td class="actions">' +
        '<button class="btn btn--ghost btn--sm" type="button" data-dialog-open="activity-dialog" data-edit="' + a.id + '">Edit</button>' +
        '<button class="btn btn--ghost btn--sm" type="button" data-toggle="' + a.id + '">' + (a.visible ? "Hide" : "Show") + "</button>" +
        '<button class="btn btn--ghost btn--sm" type="button" data-delete="' + a.id + '">Delete</button></td></tr>';
    });
    document.querySelector("table tbody").innerHTML = html || '<tr><td colspan="6" class="muted" style="text-align:center;padding:var(--s-6)">No activities yet. Use “Add activity”.</td></tr>';
  }

  var FIELDS = { titleEn: "#act-title-en", titleAr: "#act-title-ar", locEn: "#act-loc-en", locAr: "#act-loc-ar", descEn: "#act-desc-en", descAr: "#act-desc-ar",
    category: "#act-category", date: "#act-date", start: "#act-start", end: "#act-end" };

  document.addEventListener("click", function (event) {
    var opener = event.target.closest('[data-dialog-open="activity-dialog"]');
    if (opener) {
      editing = opener.getAttribute("data-edit");
      var a = editing ? DB.get("activities", editing) : null;
      form.reset();
      dialog.querySelector("#activity-title").textContent = a ? "Edit activity" : "Add activity";
      Object.keys(FIELDS).forEach(function (k) { if (a) form.querySelector(FIELDS[k]).value = a[k] || ""; });
      if (!a) form.querySelector("#act-date").value = "2026-12-16";
      form.querySelector("input[type=checkbox]").checked = a ? a.visible : true;
      return;
    }
    var t = event.target.closest("[data-toggle]");
    if (t) {
      var x = DB.get("activities", t.getAttribute("data-toggle"));
      DB.update("activities", x.id, { visible: !x.visible });
      DB.log(x.visible ? "activity.hidden" : "activity.shown", x.id, x.titleEn);
      render();
      K.toast(x.visible ? "Activity hidden from the public programme." : "Activity visible on the public programme.");
      return;
    }
    var d = event.target.closest("[data-delete]");
    if (d) {
      deleting = d.getAttribute("data-delete");
      var y = DB.get("activities", deleting);
      K.open("delete-activity-dialog").querySelector("#delete-activity-title").textContent = "Delete “" + y.titleEn + "”?";
    }
  });

  form.addEventListener("submit", function (event) {
    event.preventDefault();
    if (!form.reportValidity()) return;
    var v = {};
    Object.keys(FIELDS).forEach(function (k) { v[k] = form.querySelector(FIELDS[k]).value.trim(); });
    v.visible = form.querySelector("input[type=checkbox]").checked;
    if (minutes(v.end) <= minutes(v.start)) { K.toast("The end time must be after the start time."); return; }
    if (editing) {
      DB.update("activities", editing, v);
      DB.log("activity.updated", editing, v.titleEn);
      K.toast("Activity saved.");
    } else {
      v.id = DB.nextId("activities", "A-");
      DB.insert("activities", v);
      DB.log("activity.created", v.id, v.titleEn);
      K.toast("Activity added.");
    }
    dialog.close();
    render();
  });

  document.querySelector("[data-delete-confirm]").addEventListener("click", function () {
    var a = DB.get("activities", deleting);
    K.close("delete-activity-dialog");
    if (!a) return;
    DB.remove("activities", a.id);
    DB.log("activity.deleted", a.id, a.titleEn);
    render();
    K.toast("Activity deleted.");
  });

  render();
})();
