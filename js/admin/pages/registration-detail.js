/** Registration detail — approve (creates Guest IDs) or reject (phase 1: test database). */
(function () {
  "use strict";
  var DB = window.KUND_DB, K = window.KUND_KIT;
  if (!DB || !K) return;

  var id = K.param("id") || (DB.all("registrations").filter(function (r) { return r.status === "pending"; })[0] || DB.all("registrations")[0] || {}).id;
  var main = document.getElementById("main");
  var BADGE = { pending: "badge--warn badge--dot", approved: "badge--ok", rejected: "badge--danger" };
  var LABEL = { pending: "Pending", approved: "Approved", rejected: "Rejected" };

  function render() {
    if (window.KUND_STAFF && window.KUND_STAFF.refreshBadges) window.KUND_STAFF.refreshBadges();
    var r = DB.get("registrations", id);
    if (!r) {
      main.querySelector(".page-header__text").innerHTML = '<ol class="breadcrumb"><li><a href="registrations.html">Registrations</a></li></ol><h1>Application not found</h1>';
      main.querySelectorAll(".split, section.card, .page-header__actions").forEach(function (el) { el.hidden = true; });
      return;
    }
    var kids = r.children || [];
    var people = 1 + kids.length;

    main.querySelector(".breadcrumb li[aria-current]").textContent = r.name;
    main.querySelector(".page-header h1").textContent = r.name;
    var badge = main.querySelector(".page-header .badge");
    badge.className = "badge " + BADGE[r.status]; badge.textContent = LABEL[r.status];
    main.querySelector(".page-header__text > p").textContent =
      K.category(r.type) + (kids.length ? " · family application" : "") + " · submitted " + K.when(r.submitted, true);
    main.querySelector(".page-header__actions").hidden = r.status !== "pending";

    var kv = main.querySelectorAll(".split .kv");
    kv[0].innerHTML =
      "<dt>Type</dt><dd>" + K.esc(K.category(r.type)) + "</dd><dt>Full name</dt><dd>" + K.esc(r.name) + "</dd>" +
      '<dt>Mobile</dt><dd class="ltr">' + K.esc(r.phone || "—") + '</dd><dt>Email</dt><dd class="ltr">' + K.esc(r.email || "—") + "</dd>" +
      (r.note ? "<dt>Details</dt><dd>" + K.esc(r.note) + "</dd>" : "") +
      "<dt>Family</dt><dd>" + (kids.length ? '<span>Yes</span> · <span>Family members:</span> <span class="tabular">' + kids.length + "</span>" : "No") + "</dd>" +
      "<dt>Signs in with</dt><dd>" + (r.signIn === "email" ? "Email" : "Mobile number") + "</dd>";
    kv[1].innerHTML =
      "<dt>Status</dt><dd>" + LABEL[r.status] + "</dd>" +
      '<dt>Reviewed by</dt><dd class="' + (r.reviewedBy ? "" : "muted") + '">' + K.esc(r.reviewedBy || "—") + "</dd>" +
      '<dt>Reviewed at</dt><dd class="' + (r.reviewedAt ? "" : "muted") + '">' + K.esc(r.reviewedAt ? K.when(r.reviewedAt, true) : "—") + "</dd>" +
      '<dt>Reason</dt><dd class="' + (r.reason ? "" : "muted") + '">' + K.esc(r.reason || "—") + "</dd>";

    var ids = r.guestIds || [];
    function person(name, role, i) {
      var tag = ids[i]
        ? '<a class="code-tag" href="' + K.staffUrl("guest-detail.html", ids[i]) + '">' + ids[i] + "</a>"
        : '<span class="badge badge--outline">' + (r.status === "rejected" ? "Not created" : "Guest ID after approval") + "</span>";
      return '<li class="list-row"><span class="avatar">' + (i === 0 ? K.esc(K.initials(name)) : i) + '</span><div class="list-row__main"><strong>' +
        K.esc(name) + "</strong><small>" + role + "</small></div>" + tag + "</li>";
    }
    main.querySelector("section.card .list-plain").innerHTML =
      person(r.name, "Account holder", 0) + kids.map(function (c, i) { return person(c, "Family member", i + 1); }).join("");

    // Same mobile number or email as an existing guest → probably a returning guest
    var email = (r.email || "").trim().toLowerCase(), phone = (r.phone || "").replace(/\D/g, "");
    var existing = r.status !== "pending" ? [] : DB.all("guests").filter(function (g) {
      return !g.parent && ((email && (g.email || "").toLowerCase() === email) || (phone.length >= 8 && (g.phone || "").replace(/\D/g, "") === phone));
    });
    var box = document.querySelector("#approve-dialog [data-existing]");
    box.hidden = !existing.length;
    box.querySelector("[data-existing-ids]").innerHTML = existing.map(function (g) {
      return '<span class="code-tag">' + g.id + "</span> " + K.esc(g.name);
    }).join(", ");
    // Choose: the same person (keep that Guest ID, the default) or a different person (new Guest ID)
    box.querySelector("[data-link-choice]").innerHTML = existing.map(function (g, i) {
      return '<label class="check"><input type="radio" name="link-to" value="' + g.id + '"' + (i === 0 ? " checked" : "") + '> <span><span>The same person: keep</span> <span class="code-tag">' +
        g.id + "</span> " + K.esc(g.name) + (g.active ? "" : ' <span class="badge badge--danger">Inactive</span>') + "</span></label>";
    }).join("") + (existing.length ? '<label class="check"><input type="radio" name="link-to" value="new"> <span>A different person: create a new Guest ID</span></label>' : "");
    headerText();
  }

  // The approve dialog says what will happen for the chosen option
  function linkTarget() {
    var c = document.querySelector('#approve-dialog input[name="link-to"]:checked');
    return c && c.value !== "new" ? c.value : null;
  }
  function headerText() {
    var r = DB.get("registrations", id);
    if (!r) return;
    var kids = r.children || [], people = 1 + kids.length;
    document.querySelector("#approve-dialog .dialog__header p").innerHTML = linkTarget()
      ? (kids.length ? "The applicant keeps their Guest ID. Family members already on that account keep theirs; any other family member gets a new Guest ID."
                     : "The applicant keeps their Guest ID. No new Guest ID is created.")
      : people === 1 ? "1 Guest ID will be created. The applicant can then sign in."
      : '<span>Guest IDs to be created:</span> <span class="tabular">' + people + "</span> <span>(the applicant and their family members). The applicant can then sign in.</span>";
  }
  document.querySelector("#approve-dialog").addEventListener("change", headerText);

  // Approve: a returning applicant keeps their Guest ID (and so do family members already on that
  // account, matched by name); everyone else gets a new Guest ID
  document.querySelector("#approve-dialog [data-approve]").addEventListener("click", function () {
    var r = DB.get("registrations", id);
    if (!r || r.status !== "pending") return;
    var linked = linkTarget();
    if (linked && !DB.get("guests", linked)) linked = null;
    var holderId = linked || DB.nextGuestId();
    var created = [], kept = [];
    if (linked) kept.push(holderId);
    else DB.insert("guests", {
      id: holderId, name: r.name, category: r.type, phone: r.phone || "", email: r.email || "", notes: "",
      parent: null, source: "online", active: true, attendance: [], checkIn: null, played: 0, won: 0, award: null, created: DB.now()
    });
    if (!linked) created.push(holderId);
    var ownKids = linked ? DB.all("guests").filter(function (g) { return g.parent === holderId; }) : [];
    var ids = [holderId];
    (r.children || []).forEach(function (child) {
      var same = ownKids.filter(function (k) { return k.name.trim().toLowerCase() === String(child).trim().toLowerCase() && kept.indexOf(k.id) === -1; })[0];
      if (same) { kept.push(same.id); ids.push(same.id); return; }
      var cid = DB.nextGuestId();
      DB.insert("guests", {
        id: cid, name: child, category: r.type, phone: "", email: "", notes: "",
        parent: holderId, source: "online", active: true, attendance: [], checkIn: null, played: 0, won: 0, award: null, created: DB.now()
      });
      created.push(cid); ids.push(cid);
    });
    DB.update("registrations", id, { status: "approved", reviewedBy: DB.actor, reviewedAt: DB.now(), guestIds: ids });
    DB.log("registration.approved", id, (kept.length ? "Kept " + kept.join(", ") + (created.length ? " · " : "") : "") +
      (created.length ? created.length + " Guest ID" + (created.length > 1 ? "s" : "") + " created (" + created.join(", ") + ")" : ""));
    K.close("approve-dialog");
    render();
    K.toast("Application approved. The Guest IDs are listed under People on this application.");
  });

  // Reject with an optional reason
  var rejectForm = document.querySelector("#reject-dialog form");
  rejectForm.addEventListener("submit", function (event) {
    event.preventDefault();
    var r = DB.get("registrations", id);
    if (!r || r.status !== "pending") return;
    var reason = rejectForm.querySelector("textarea").value.trim();
    DB.update("registrations", id, { status: "rejected", reviewedBy: DB.actor, reviewedAt: DB.now(), reason: reason });
    DB.log("registration.rejected", id, reason ? "Reason: " + reason : "No reason given");
    K.close("reject-dialog");
    rejectForm.reset();
    render();
    K.toast("Application rejected.");
  });

  render();
})();
