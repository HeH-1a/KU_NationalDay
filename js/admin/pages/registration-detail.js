/**
 * Registration detail — approve (creates or keeps Guest IDs) or reject. Saved on the server:
 * GET /api/registrations/get, POST /api/registrations/approve and /reject (People section).
 *
 * Returning guests: the server lists account holders with the same email or mobile number.
 * Staff choose "the same person" (keep that Guest ID, the default) or "a different person"
 * (a new Guest ID). A different person can't take an email that already belongs to a guest,
 * so that choice is turned off then. Applications of a past event year are read-only.
 */
(function () {
  "use strict";
  var K = window.KUND_KIT, API = window.KUND_API;
  if (!K || !API) return;

  var id = K.param("id");
  var main = document.getElementById("main");
  var BADGE = { pending: "badge--warn badge--dot", approved: "badge--ok", rejected: "badge--danger" };
  var LABEL = { pending: "Pending", approved: "Approved", rejected: "Rejected" };
  // The application's note holds the detail its type asks for
  var NOTE_LABEL = { graduate: "Previous student ID", staff: "Job title" };
  var reg = null, matches = [], emailTaken = false, readOnly = false;

  function notFound(message) {
    main.querySelector(".page-header__text").innerHTML = '<ol class="breadcrumb"><li><a href="registrations.html">Registrations</a></li></ol><h1>' +
      K.esc(message || "Application not found") + "</h1>";
    main.querySelectorAll(".split, section.card, .page-header__actions").forEach(function (el) { el.hidden = true; });
  }

  function render() {
    var r = reg;
    var kids = r.children || [];

    main.querySelector(".breadcrumb li[aria-current]").textContent = r.name;
    main.querySelector(".page-header h1").textContent = r.name;
    var badge = main.querySelector(".page-header .badge");
    if (!badge) {
      badge = document.createElement("span");
      main.querySelector(".page-header .cluster").appendChild(badge);
    }
    badge.className = "badge " + BADGE[r.status]; badge.textContent = LABEL[r.status];
    main.querySelector(".page-header__text > p").innerHTML = "<span>" + K.esc(K.category(r.type)) + "</span>" +
      (kids.length ? " · <span>family application</span>" : "") + ' · <span>submitted</span> <span>' + K.esc(K.when(r.submitted, true)) +
      '</span> · <span class="code-tag">' + K.esc(r.id) + "</span>";
    main.querySelector(".page-header__actions").hidden = r.status !== "pending" || readOnly;

    var kv = main.querySelectorAll(".split .kv");
    kv[0].innerHTML =
      "<dt>Type</dt><dd>" + K.esc(K.category(r.type)) + "</dd><dt>Full name</dt><dd>" + K.esc(r.name) + "</dd>" +
      '<dt>Mobile</dt><dd class="ltr">' + K.esc(r.phone || "—") + '</dd><dt>Email</dt><dd class="ltr">' + K.esc(r.email || "—") + "</dd>" +
      (r.note ? "<dt>" + (NOTE_LABEL[r.type] || "Details") + "</dt><dd>" + K.esc(r.note) + "</dd>" : "") +
      "<dt>Family</dt><dd>" + (kids.length ? '<span>Yes</span> · <span>Family members:</span> <span class="tabular">' + kids.length + "</span>" : "No") + "</dd>" +
      "<dt>Signs in with</dt><dd>" + (r.signIn === "email" ? "Email" : "Mobile number") + "</dd>";
    kv[1].innerHTML =
      "<dt>Status</dt><dd>" + LABEL[r.status] + "</dd>" +
      '<dt>Reviewed by</dt><dd class="' + (r.reviewedBy ? "" : "muted") + '">' + K.esc(r.reviewedBy || "—") + "</dd>" +
      '<dt>Reviewed at</dt><dd class="' + (r.reviewedAt ? "" : "muted") + '">' + K.esc(r.reviewedAt ? K.when(r.reviewedAt, true) : "—") + "</dd>" +
      '<dt>Reason</dt><dd class="' + (r.reason ? "" : "muted") + '">' + K.esc(r.reason || "—") + "</dd>";

    var ids = [r.guestId].concat(r.childIds || []);
    function person(name, role, i) {
      var tag = ids[i]
        ? '<a class="code-tag" href="' + K.staffUrl("guest-detail.html", ids[i]) + '">' + K.esc(ids[i]) + "</a>"
        : '<span class="badge badge--outline">' + (r.status === "rejected" ? "Not created" : "Guest ID after approval") + "</span>";
      return '<li class="list-row"><span class="avatar">' + (i === 0 ? K.esc(K.initials(name)) : i) + '</span><div class="list-row__main"><strong>' +
        K.esc(name) + "</strong><small>" + role + "</small></div>" + tag + "</li>";
    }
    main.querySelector("section.card .list-plain").innerHTML =
      person(r.name, "Account holder", 0) + kids.map(function (c, i) { return person(c, "Family member", i + 1); }).join("");

    // Same mobile number or email as an existing guest → probably a returning guest
    var box = document.querySelector("#approve-dialog [data-existing]");
    box.hidden = !matches.length;
    box.querySelector("[data-existing-ids]").innerHTML = matches.map(function (g) {
      return '<span class="code-tag">' + K.esc(g.id) + "</span> " + K.esc(g.name);
    }).join(", ");
    // Choose: the same person (keep that Guest ID, the default) or a different person (new Guest ID)
    box.querySelector("[data-link-choice]").innerHTML = matches.map(function (g, i) {
      return '<label class="check"><input type="radio" name="link-to" value="' + K.esc(g.id) + '"' + (i === 0 ? " checked" : "") + '> <span><span>The same person: keep</span> <span class="code-tag">' +
        K.esc(g.id) + "</span> " + K.esc(g.name) + (g.active ? "" : ' <span class="badge badge--danger">Inactive</span>') + "</span></label>";
    }).join("") + (matches.length ? '<label class="check"><input type="radio" name="link-to" value="new"' + (emailTaken ? " disabled" : "") +
      '> <span>A different person: create a new Guest ID</span></label>' +
      (emailTaken ? '<p class="field__hint">This email already belongs to a guest, so a different person can\'t use it. If it is not the same person, reject the application.</p>' : "") : "");
    headerText();
  }

  // The approve dialog says what will happen for the chosen option
  function linkTarget() {
    var c = document.querySelector('#approve-dialog input[name="link-to"]:checked');
    return c ? c.value : "new";
  }
  function headerText() {
    if (!reg) return;
    var kids = reg.children || [], people = 1 + kids.length;
    document.querySelector("#approve-dialog .dialog__header p").innerHTML = linkTarget() !== "new"
      ? (kids.length ? "The applicant keeps their Guest ID. Family members already on that account keep theirs; any other family member gets a new Guest ID."
                     : "The applicant keeps their Guest ID. No new Guest ID is created.")
      : people === 1 ? "1 Guest ID will be created. The applicant can then sign in."
      : '<span>Guest IDs to be created:</span> <span class="tabular">' + people + "</span> <span>(the applicant and their family members). The applicant can then sign in.</span>";
  }
  document.querySelector("#approve-dialog").addEventListener("change", headerText);

  function busy(button, on) { button.disabled = on; if (on) button.setAttribute("aria-busy", "true"); else button.removeAttribute("aria-busy"); }
  function refreshBadges() { if (window.KUND_STAFF && window.KUND_STAFF.refreshBadges) window.KUND_STAFF.refreshBadges(true); }

  // Approve: one request; the server creates or keeps every Guest ID together
  var approveBtn = document.querySelector("#approve-dialog [data-approve]");
  approveBtn.addEventListener("click", function () {
    if (!reg || reg.status !== "pending" || readOnly) return;
    busy(approveBtn, true);
    API.post("registrations/approve", { id: reg.id, linkTo: linkTarget() }).then(function (r) {
      busy(approveBtn, false);
      if (!r.ok) { K.toast(r.data.error.message, r.data.error.detail); if (r.status === 409) load(); return; }
      reg = r.data.registration; matches = []; emailTaken = false;
      K.close("approve-dialog");
      render();
      refreshBadges();
      K.toast("Application approved. The Guest IDs are listed under People on this application.");
    });
  });

  // Reject with an optional reason
  var rejectForm = document.querySelector("#reject-dialog form");
  var rejectBtn = rejectForm.querySelector('[type="submit"]');
  rejectForm.addEventListener("submit", function (event) {
    event.preventDefault();
    if (!reg || reg.status !== "pending" || readOnly) return;
    busy(rejectBtn, true);
    API.post("registrations/reject", { id: reg.id, reason: rejectForm.querySelector("textarea").value.trim() }).then(function (r) {
      busy(rejectBtn, false);
      if (!r.ok) { K.toast(r.data.error.message, r.data.error.detail); if (r.status === 409) load(); return; }
      reg = r.data.registration; matches = [];
      K.close("reject-dialog");
      rejectForm.reset();
      render();
      refreshBadges();
      K.toast("Application rejected.");
    });
  });

  function load() {
    if (!id) { notFound(); return; }
    API.get("registrations/get", { id: id }).then(function (r) {
      if (!r.ok) { notFound(r.status === 404 ? "Application not found" : r.data.error.message); return; }
      reg = r.data.registration; matches = r.data.matches || []; emailTaken = !!r.data.emailTaken; readOnly = !!r.data.readOnly;
      render();
    });
  }
  load();
})();
