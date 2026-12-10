/**
 * Winners — announce a prize (two steps), withdraw, seen status. Saved on the server
 * (GET /api/winners/list?year=…, POST /api/winners/announce and /withdraw; Ceremony & ranks).
 *
 * Step 1 asks the server to check the Guest ID and prize (nothing is saved) and shows the
 * guest's name; step 2 announces it. The same prize can't be announced twice to one guest in a
 * year. A confirmed grand prize draw adds its winner here too. A past event year is read-only.
 */
(function () {
  "use strict";
  var K = window.KUND_KIT, API = window.KUND_API, DB = window.KUND_ACCESS;
  if (!K || !API) return;

  var form = document.querySelector("[data-announce]");
  var tbody = document.querySelector("table tbody");
  var winners = [], readOnly = false, draft = null, withdrawing = null;

  function emptyRow(text) { return '<tr><td colspan="5" class="muted" style="text-align:center;padding:var(--s-6)">' + K.esc(text) + "</td></tr>"; }
  function find(id) { return winners.filter(function (w) { return w.id === id; })[0] || null; }

  function render() {
    document.querySelector("[data-announced-count]").textContent = winners.length;
    tbody.innerHTML = winners.length ? winners.map(function (w) {
      return '<tr><td><div class="cell-main"><span class="code-tag">' + K.esc(w.guest) + "</span><strong>" + K.esc(w.name) + "</strong></div></td><td>" + K.esc(w.prize) +
        (w.message ? '<small class="muted" style="display:block">“' + K.esc(w.message) + "”</small>" : "") + '</td><td class="small">' + K.esc(K.time(w.at) || K.when(w.at)) +
        "</td><td>" + (w.seen ? '<span class="badge badge--ok">Seen</span>' : '<span class="badge">Not seen yet</span>') +
        '</td><td class="actions">' + (readOnly ? "" : '<button class="btn btn--danger btn--sm" type="button" data-withdraw="' + K.esc(w.id) + '">Withdraw</button>') + "</td></tr>";
    }).join("") : emptyRow("No prizes announced yet.");
  }

  function load() {
    return API.get("winners/list", { year: DB && DB.YEAR }).then(function (r) {
      if (!r.ok) { tbody.innerHTML = emptyRow(r.data.error.message); return; }
      winners = r.data.winners; readOnly = !!r.data.readOnly;
      render();
    });
  }
  function pastYear() {
    if (!readOnly) return false;
    K.toast("You're viewing a past event. Its records can't be changed.");
    return true;
  }

  // Step 1: the server checks the guest and prize (saves nothing), then confirm
  var checkBtn = form.querySelector('[type="submit"]');
  form.addEventListener("submit", function (event) {
    event.preventDefault();
    if (!form.reportValidity() || pastYear()) return;
    var id = K.normaliseGuestId(form.querySelector("#a-code").value);
    if (!id) { K.toast("No guest with that Guest ID."); return; }
    var body = { guest: id, prize: form.querySelector("#a-prize").value.trim(), message: form.querySelector("#a-msg").value.trim() };
    if (checkBtn) checkBtn.disabled = true;
    API.post("winners/announce", body).then(function (r) {
      if (checkBtn) checkBtn.disabled = false;
      if (!r.ok) { K.toast(r.data.error.message, r.data.error.detail); return; }
      draft = body;
      draft.name = r.data.guest.name;
      var d = K.open("confirm-dialog");
      d.querySelector("#confirm-title").textContent = "Announce to " + draft.name + "?";
      d.querySelector(".dialog__header p").textContent = id + " · Prize: " + draft.prize + ". The guest sees it in their awards on their next visit.";
    });
  });

  // Step 2: announce
  var confirmBtn = document.querySelector("[data-announce-confirm]");
  confirmBtn.addEventListener("click", function () {
    if (!draft) return;
    var sent = draft;
    confirmBtn.disabled = true;
    API.post("winners/announce", { guest: sent.guest, prize: sent.prize, message: sent.message, confirm: true }).then(function (r) {
      confirmBtn.disabled = false;
      K.close("confirm-dialog");
      if (!r.ok) { K.toast(r.data.error.message, r.data.error.detail); return; }
      draft = null;
      form.reset();
      winners = r.data.winners;
      render();
      K.toast("Prize announced:", sent.prize + " · " + sent.name);
    });
  });

  // Withdraw
  document.addEventListener("click", function (event) {
    var b = event.target.closest("[data-withdraw]");
    if (!b) return;
    withdrawing = b.getAttribute("data-withdraw");
    var w = find(withdrawing);
    if (!w) return;
    var d = K.open("withdraw-dialog");
    d.querySelector(".dialog__header p").textContent = w.name + " (" + w.guest + ") will no longer see “" + w.prize + "” in their awards. This is recorded in the activity log.";
  });
  var withdrawBtn = document.querySelector("[data-withdraw-confirm]");
  withdrawBtn.addEventListener("click", function () {
    if (!withdrawing || pastYear()) { K.close("withdraw-dialog"); return; }
    withdrawBtn.disabled = true;
    API.post("winners/withdraw", { id: withdrawing }).then(function (r) {
      withdrawBtn.disabled = false;
      K.close("withdraw-dialog");
      withdrawing = null;
      if (!r.ok) { K.toast(r.data.error.message); load(); return; }
      winners = r.data.winners;
      render();
      K.toast("Announcement withdrawn.");
    });
  });

  tbody.innerHTML = emptyRow("Loading…");
  load();
})();
