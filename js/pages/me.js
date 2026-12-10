/**
 * me.js — the signed-in guest's own pages, from the server (GET /api/me/home; Profile saves
 * contact details with POST /api/me/contact):
 *  - every guest page: [data-guest-name], [data-guest-id], [data-guest-rank];
 *  - My pass: My family;
 *  - Rewards: current rank, progress to the next rank, the rank thresholds, attendance history
 *    and My prizes (confirmed grand prize draws only, every year);
 *  - Profile: mobile number and email (name changes are made by staff).
 * Everything from the server is written as text, never as HTML.
 */
(function () {
  "use strict";
  var API = window.KUND_API;
  var session = window.KUND_SESSION || {};
  if (!API || !session.signedIn) return;

  var ORDER = ["silver", "gold", "platinum", "crystal"];
  var LABEL = { crystal: "Crystal", platinum: "Platinum", gold: "Gold", silver: "Silver", none: "No rank yet" };
  var data = null;

  function rankOf(n, t) {
    if (n >= t.crystal) return "crystal";
    if (n >= t.platinum) return "platinum";
    if (n >= t.gold) return "gold";
    if (n >= t.silver) return "silver";
    return "none";
  }
  function el(tag, cls, text) { var e = document.createElement(tag); if (cls) e.className = cls; if (text != null) e.textContent = text; return e; }
  function setAll(sel, text) { document.querySelectorAll(sel).forEach(function (e) { e.textContent = text; }); }
  function emblemClass(r) { return r === "silver" ? "" : r === "none" ? " rank-emblem--none" : " rank-emblem--" + r; }
  // "Sara Al Khalifa" → "SK" (first and last word)
  function initials(name) {
    var w = String(name || "").trim().split(/\s+/).filter(Boolean);
    return ((w[0] || "").charAt(0) + (w.length > 1 ? w[w.length - 1].charAt(0) : "")).toUpperCase();
  }
  function toast(msg, detail) { if (window.KUND && window.KUND.toast) window.KUND.toast(msg, detail); }
  var MONTHS = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];
  function when(iso) {
    var m = /^(\d{4})-(\d{2})-(\d{2})T?(\d{2}:\d{2})?/.exec(iso || "");
    return m ? parseInt(m[3], 10) + " " + MONTHS[parseInt(m[2], 10) - 1] + " " + m[1] + (m[4] ? ", " + m[4] : "") : "";
  }

  function render() {
    var g = data.guest, t = data.thresholds, n = data.years.length, rank = rankOf(n, t);
    setAll("[data-guest-name]", g.name);
    setAll("[data-guest-id]", g.id);
    setAll("[data-guest-rank]", LABEL[rank]);
    document.querySelectorAll(".pass__rank .rank-emblem").forEach(function (e) { e.className = "rank-emblem" + emblemClass(rank); });

    // My pass: family
    var famList = document.querySelector('[aria-labelledby="family-title"] .list-plain');
    if (famList) {
      famList.textContent = "";
      if (!data.family.length) {
        var none = el("li", "list-row"), main = el("div", "list-row__main");
        main.appendChild(el("small", "muted", "No family members on this account."));
        none.appendChild(main); famList.appendChild(none);
      }
      [{ id: g.id, name: g.name, role: "Account holder" }].concat(data.family.map(function (f) { return { id: f.id, name: f.name, role: "Family member" }; }))
        .filter(function () { return data.family.length; })
        .forEach(function (p) {
          var li = el("li", "list-row");
          li.appendChild(el("span", "avatar", initials(p.name)));
          var main = el("div", "list-row__main");
          main.appendChild(el("strong", null, p.name)); main.appendChild(el("small", null, p.role));
          li.appendChild(main); li.appendChild(el("span", "code-tag", p.id));
          famList.appendChild(li);
        });
    }

    // Rewards: rank, progress to the next one, thresholds
    var title = document.getElementById("rank-title");
    if (title) {
      title.textContent = LABEL[rank];
      var big = document.querySelector("#rank .rank-emblem--lg");
      if (big) big.className = "rank-emblem rank-emblem--lg" + emblemClass(rank);
      var nextRank = ORDER.filter(function (r) { return t[r] > n; })[0];
      var progress = document.querySelector("[data-rank-progress]");
      var bar = document.querySelector("#rank .progress");
      if (nextRank) {
        var from = rank === "none" ? 0 : t[rank], need = t[nextRank] - n;
        var pct = Math.max(0, Math.min(100, Math.round((n - from) * 100 / Math.max(1, t[nextRank] - from))));
        progress.innerHTML = '<span>National Days attended:</span> <span class="tabular">' + n + "</span> · <span>Next rank:</span> <span>" + LABEL[nextRank] +
          '</span> · <span>Still needed:</span> <span class="tabular">' + need + "</span>";
        bar.hidden = false;
        bar.setAttribute("aria-valuenow", String(pct));
        bar.querySelector(".progress__bar").style.width = pct + "%";
      } else {
        progress.innerHTML = '<span>National Days attended:</span> <span class="tabular">' + n + "</span> · <span>Highest rank reached</span>";
        bar.hidden = true;
      }
      var legend = document.querySelector('#rank .legend');
      if (legend) {
        legend.textContent = "";
        ORDER.forEach(function (r) {
          var li = el("li");
          li.appendChild(el("span", "rank-emblem rank-emblem--sm" + emblemClass(r)));
          li.lastChild.setAttribute("aria-hidden", "true");
          li.appendChild(el("span", null, LABEL[r]));
          li.appendChild(document.createTextNode(" · " + t[r]));
          legend.appendChild(li);
        });
      }
    }

    // Rewards: attendance history
    var history = document.querySelector('[aria-labelledby="history-title"] .list-plain');
    if (history) {
      history.textContent = "";
      if (!data.years.length) {
        var empty = el("li", "list-row"), em = el("div", "list-row__main");
        em.appendChild(el("small", "muted", "No National Days attended yet."));
        empty.appendChild(em); history.appendChild(empty);
      }
      data.years.forEach(function (y) {
        var li = el("li", "list-row"), main = el("div", "list-row__main");
        var strong = el("strong");
        strong.appendChild(el("span", null, "National Day"));
        strong.appendChild(document.createTextNode(" " + y.year));
        main.appendChild(strong);
        main.appendChild(el("small", null, y.checkIn ? "Checked in on the day" : "Added by an administrator"));
        li.appendChild(main);
        li.appendChild(el("span", "badge" + (y.checkIn ? " badge--success" : ""), y.checkIn ? "Check-in" : "Recorded"));
        history.appendChild(li);
      });
    }

    // Rewards: my prizes (confirmed grand prize draws)
    var prizes = document.querySelector("[data-prizes]"), noPrizes = document.querySelector("[data-prizes-empty]");
    if (prizes && noPrizes) {
      prizes.textContent = "";
      data.prizes.forEach(function (p) {
        var li = el("li", "list-row");
        li.innerHTML = '<span class="stat__icon stat__icon--flag" aria-hidden="true"><svg class="icon"><use href="../../assets/icons/icons.svg#trophy"/></svg></span>' +
          '<div class="list-row__main"><strong>Grand prize</strong><small><span>Drawn on stage</span> · <span data-when></span></small></div>';
        li.querySelector("[data-when]").textContent = when(p.at);
        prizes.appendChild(li);
      });
      prizes.hidden = !data.prizes.length;
      noPrizes.hidden = !!data.prizes.length;
    }

    // Profile: contact details
    var form = document.querySelector("form[data-contact-form]");
    if (form) {
      var code = form.querySelector("select"), phone = form.querySelector("#p-phone");
      var m = /^(\+\d{1,4})\s*(.*)$/.exec(g.phone || "");
      if (m && [].some.call(code.options, function (o) { return o.value === m[1]; })) { code.value = m[1]; phone.value = m[2]; }
      else { phone.value = g.phone || ""; }
      form.querySelector("#p-email").value = g.email || "";
    }
  }

  // Profile: save the mobile number and email
  var contactForm = document.querySelector("form[data-contact-form]");
  if (contactForm) {
    contactForm.addEventListener("submit", function (event) {
      event.preventDefault();
      if (!contactForm.reportValidity()) return;
      var local = contactForm.querySelector("#p-phone").value.trim();
      var body = { phone: local ? (local.charAt(0) === "+" ? local : contactForm.querySelector("select").value + " " + local) : "",
                   email: contactForm.querySelector("#p-email").value.trim() };
      var btn = contactForm.querySelector('[type="submit"]');
      if (btn) btn.disabled = true;
      API.post("me/contact", body).then(function (r) {
        if (btn) btn.disabled = false;
        if (!r.ok) { toast(r.data.error.message); return; }
        if (data) { data.guest.phone = r.data.phone; data.guest.email = r.data.email; render(); }
        toast("Contact details saved.");
      });
    });
  }

  API.get("me/home").then(function (r) { if (r.ok) { data = r.data; render(); } });
})();
