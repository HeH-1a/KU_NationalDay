/** Winners — announce a prize (two steps), withdraw, seen status (phase 1: test database). */
(function () {
  "use strict";
  var DB = window.KUND_DB, K = window.KUND_KIT;
  if (!DB || !K) return;

  var form = document.querySelector("[data-announce]");
  var draft = null, withdrawing = null;

  function render() {
    // Newest first: announcements made here (touched), then the sample ones by time
    var list = DB.all("winners").sort(function (a, b) {
      return ((b.touched || 0) - (a.touched || 0)) || (a.at < b.at ? 1 : -1);
    });
    document.querySelector("[data-announced-count]").textContent = list.length;
    document.querySelector("table tbody").innerHTML = list.length ? list.map(function (w) {
      return '<tr><td><div class="cell-main"><span class="code-tag">' + w.guest + "</span><strong>" + K.esc(w.name) + "</strong></div></td><td>" + K.esc(w.prize) +
        (w.message ? '<small class="muted" style="display:block">“' + K.esc(w.message) + "”</small>" : "") + '</td><td class="small">' + K.esc(K.time(w.at) || K.when(w.at)) +
        "</td><td>" + (w.seen ? '<span class="badge badge--ok">Seen</span>' : '<span class="badge">Not seen yet</span>') +
        '</td><td class="actions"><button class="btn btn--danger btn--sm" type="button" data-withdraw="' + w.id + '">Withdraw</button></td></tr>';
    }).join("") : '<tr><td colspan="5" class="muted" style="text-align:center;padding:var(--s-6)">No prizes announced yet.</td></tr>';
  }

  // Step 1: check the guest and prize, then confirm
  form.addEventListener("submit", function (event) {
    event.preventDefault();
    if (!form.reportValidity()) return;
    var id = K.normaliseGuestId(form.querySelector("#a-code").value);
    var guest = id ? DB.get("guests", id) : null;
    var prize = form.querySelector("#a-prize").value.trim();
    if (!guest) { K.toast("No guest with that Guest ID."); return; }
    if (!guest.active) { K.toast("This guest is inactive and can't receive prizes:", guest.name); return; }
    var dup = DB.all("winners").some(function (w) { return w.guest === id && w.prize.toLowerCase() === prize.toLowerCase(); });
    if (dup) { K.toast("This guest was already announced for this prize:", guest.name); return; }
    draft = { guest: id, name: guest.name, prize: prize, message: form.querySelector("#a-msg").value.trim() };
    var d = K.open("confirm-dialog");
    d.querySelector("#confirm-title").textContent = "Announce to " + guest.name + "?";
    d.querySelector(".dialog__header p").textContent = id + " · Prize: " + prize + ". The guest sees it in their awards on their next visit.";
  });

  // Step 2: announce
  document.querySelector("[data-announce-confirm]").addEventListener("click", function () {
    if (!draft) return;
    DB.insert("winners", { id: DB.nextId("winners", "W-"), guest: draft.guest, name: draft.name, prize: draft.prize, message: draft.message, at: DB.now(), seen: false });
    DB.log("winner.announced", draft.guest, draft.prize);
    K.close("confirm-dialog");
    form.reset();
    K.toast("Prize announced:", draft.prize + " · " + draft.name);
    draft = null;
    render();
  });

  // Withdraw
  document.addEventListener("click", function (event) {
    var b = event.target.closest("[data-withdraw]");
    if (!b) return;
    withdrawing = b.getAttribute("data-withdraw");
    var w = DB.get("winners", withdrawing);
    var d = K.open("withdraw-dialog");
    d.querySelector(".dialog__header p").textContent = w.name + " (" + w.guest + ") will no longer see “" + w.prize + "” in their awards. This is recorded in the activity log.";
  });
  document.querySelector("[data-withdraw-confirm]").addEventListener("click", function () {
    var w = DB.get("winners", withdrawing);
    K.close("withdraw-dialog");
    if (!w) return;
    DB.remove("winners", w.id);
    DB.log("winner.withdrawn", w.guest, w.prize);
    render();
    K.toast("Announcement withdrawn.");
  });

  render();
})();
