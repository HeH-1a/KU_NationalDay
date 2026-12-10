/**
 * content.js — event content on the public and guest pages, from the server
 * (GET /api/content/public: visible programme activities and published announcements).
 *
 *  - pages/public/programme.html: stage items (shorter than 3 hours) as a timeline grouped by
 *    date — past, now (live) and upcoming by Bahrain time — and "All evening" attractions
 *    (3 hours or more).
 *  - index.html: the next few stage items ([data-home-timeline]) and the latest announcements
 *    ([data-announcements]).
 *  - pages/guest/pass.html: "Happening now" ([data-now-next]) and News ([data-news]).
 * Titles, places and texts show in the page's language (Arabic when there is an Arabic text);
 * the other language is shown underneath. Everything from the server is written as text.
 */
(function () {
  "use strict";
  var API = window.KUND_API;
  if (!API) return;

  var root = document.documentElement.getAttribute("data-root") || "./";
  var I18N = window.KUND_I18N;
  var data = null;
  function ar() { return !!(I18N && I18N.locale && I18N.locale() === "ar"); }
  function pick(en, arText) { return ar() && arText ? arText : en; }
  function other(en, arText) { return ar() ? (arText ? en : "") : arText; }
  function esc(s) { return String(s == null ? "" : s).replace(/[&<>"']/g, function (c) { return { "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]; }); }
  function icon(name) { return '<svg class="icon" aria-hidden="true"><use href="' + root + "assets/icons/icons.svg#" + name + '"/></svg>'; }

  // Bahrain time, as "YYYY-MM-DD" and minutes since midnight
  function nowBahrain() {
    var d = new Date(Date.now() + 3 * 3600 * 1000);
    return { date: d.toISOString().slice(0, 10), min: d.getUTCHours() * 60 + d.getUTCMinutes() };
  }
  function minutes(t) { var p = String(t || "0:0").split(":"); return +p[0] * 60 + +p[1]; }
  function endOf(a) { return a.end ? minutes(a.end) : minutes(a.start) + 30; }
  function allEvening(a) { return a.end && minutes(a.end) - minutes(a.start) >= 180; }
  function state(a) {
    var n = nowBahrain();
    if (a.date < n.date) return "past";
    if (a.date > n.date) return "next";
    if (n.min >= endOf(a)) return "past";
    return n.min >= minutes(a.start) ? "now" : "next";
  }
  function dayLabel(iso) {
    var p = iso.split("-"), d = new Date(Date.UTC(+p[0], +p[1] - 1, +p[2], 12));
    return d.toLocaleDateString(ar() ? "ar-BH-u-nu-latn" : "en-GB", { weekday: "long", day: "numeric", month: "long", year: "numeric", timeZone: "UTC" });
  }
  function shortDate(iso) {
    var p = String(iso || "").slice(0, 10).split("-");
    if (p.length < 3) return "";
    var d = new Date(Date.UTC(+p[0], +p[1] - 1, +p[2], 12));
    return d.toLocaleDateString(ar() ? "ar-BH-u-nu-latn" : "en-GB", { day: "numeric", month: "short", timeZone: "UTC" });
  }

  function timelineItem(a, withDesc) {
    var s = state(a);
    var badge = s === "past" ? '<span class="badge badge--neutral">Ended</span>' : s === "now" ? '<span class="badge badge--accent badge--dot">Now</span>' : "";
    var alt = other(a.titleEn, a.titleAr);
    var place = pick(a.locEn, a.locAr);
    var desc = withDesc ? pick(a.descEn, a.descAr) : "";
    return '<li class="timeline__item' + (s === "past" ? " is-past" : s === "now" ? " is-now" : "") + '"><span class="timeline__dot" aria-hidden="true"></span>' +
      '<article class="timeline__card"><p class="timeline__time">' + esc(a.start) + (a.end ? "<small><span>to</span> " + esc(a.end) + "</small>" : "") + "</p>" +
      '<div class="stack-sm"><div class="cluster"><h3 class="timeline__title" translate="no">' + esc(pick(a.titleEn, a.titleAr)) + "</h3>" + badge + "</div>" +
      (alt ? '<p class="timeline__alt" translate="no"' + (ar() ? ' lang="en" dir="ltr"' : ' lang="ar" dir="rtl"') + ">" + esc(alt) + "</p>" : "") +
      (place ? '<p class="meta"><span translate="no">' + icon("map-pin") + esc(place) + "</span></p>" : "") +
      (desc ? '<p class="muted" translate="no">' + esc(desc) + "</p>" : "") + "</div></article></li>";
  }

  function render() {
    if (!data) return;
    var stage = data.activities.filter(function (a) { return !allEvening(a); });
    var ongoing = data.activities.filter(allEvening);

    // Programme page
    var progSection = document.querySelector('section[aria-labelledby="day-1"]');
    if (progSection) {
      var dates = [];
      stage.forEach(function (a) { if (dates.indexOf(a.date) === -1) dates.push(a.date); });
      var heading = progSection.querySelector("#day-1");
      heading.textContent = dates.length ? dates.map(dayLabel).join(" · ") : "Programme";
      heading.classList.toggle("visually-hidden", dates.length < 2);
      var badge = progSection.querySelector(".badge--info");
      badge.textContent = dates.length === 1 ? dayLabel(dates[0]) : "";
      badge.hidden = dates.length !== 1;
      var html = "";
      dates.forEach(function (d) {
        if (dates.length > 1) html += '<li class="timeline__item"><h3 class="small muted" style="margin:0">' + esc(dayLabel(d)) + "</h3></li>";
        stage.filter(function (a) { return a.date === d; }).forEach(function (a) { html += timelineItem(a, true); });
      });
      progSection.querySelector(".timeline").innerHTML = html || '<li class="muted">The programme will be published soon.</li>';
      var list = document.querySelector('[aria-labelledby="ongoing-title"] .list-plain');
      if (list) {
        list.innerHTML = ongoing.length ? ongoing.map(function (a) {
          var place = pick(a.locEn, a.locAr);
          return '<li class="list-row"><div class="list-row__main"><strong translate="no">' + esc(pick(a.titleEn, a.titleAr)) + "</strong><small>" +
            esc(a.start) + "–" + esc(a.end) + (place ? ' · <span translate="no">' + esc(place) + "</span>" : "") + "</small></div></li>";
        }).join("") : '<li class="list-row"><div class="list-row__main"><small class="muted">No all-evening attractions yet.</small></div></li>';
      }
    }

    // Home page: the next 4 stage items (or the last 4 once the day is over)
    var home = document.querySelector("[data-home-timeline]");
    if (home) {
      var upcoming = stage.filter(function (a) { return state(a) !== "past"; });
      var show = (upcoming.length ? upcoming : stage.slice(-4)).slice(0, 4);
      home.innerHTML = show.length ? show.map(function (a) { return timelineItem(a, false); }).join("") : '<li class="muted">The programme will be published soon.</li>';
    }

    // Announcements (home page cards)
    var news = document.querySelector("[data-announcements]");
    if (news && !document.body.classList.contains("layout-staff")) {
      news.innerHTML = data.announcements.length ? data.announcements.slice(0, 4).map(function (n) {
        return '<article class="card card--level-1"><div class="card__body stack-sm"><h3 class="card__title" translate="no">' + esc(pick(n.titleEn, n.titleAr)) + "</h3>" +
          '<p class="small muted">' + esc(shortDate(n.at)) + '</p><p translate="no">' + esc(pick(n.bodyEn, n.bodyAr)) + "</p></div></article>";
      }).join("") : '<p class="muted">No announcements yet.</p>';
    }

    // Guest pass: happening now / up next, and news
    var nowBox = document.querySelector("[data-now-next]");
    if (nowBox) {
      var live = stage.filter(function (a) { return state(a) === "now"; })[0] || ongoing.filter(function (a) { return state(a) === "now"; })[0];
      var next = stage.filter(function (a) { return state(a) === "next"; })[0];
      var parts = [];
      if (live) {
        var lp = pick(live.locEn, live.locAr);
        parts.push('<p class="timeline__time">' + esc(live.start) + (live.end ? " – " + esc(live.end) : "") + '</p><h3 translate="no">' + esc(pick(live.titleEn, live.titleAr)) + "</h3>" +
          (lp ? '<p class="meta"><span translate="no">' + icon("map-pin") + esc(lp) + "</span></p>" : ""));
      }
      if (next) {
        parts.push('<p class="small muted"><span>Up next at</span> <span class="tabular">' + esc(next.start) + '</span>: <span translate="no">' + esc(pick(next.titleEn, next.titleAr)) + "</span></p>");
      }
      nowBox.innerHTML = parts.length ? parts.join("") : '<p class="muted">Nothing is on right now.</p>';
    }
    var guestNews = document.querySelector("[data-news]");
    if (guestNews) {
      guestNews.innerHTML = data.announcements.length ? data.announcements.slice(0, 3).map(function (n) {
        return '<li class="list-row"><div class="list-row__main"><strong translate="no">' + esc(pick(n.titleEn, n.titleAr)) + "</strong><small><span>" + esc(shortDate(n.at)) +
          '</span> · <span translate="no">' + esc(pick(n.bodyEn, n.bodyAr)) + "</span></small></div></li>";
      }).join("") : '<li class="list-row"><div class="list-row__main"><small class="muted">No announcements yet.</small></div></li>';
    }
  }

  API.get("content/public").then(function (r) { if (r.ok) { data = r.data; render(); } });
  document.addEventListener("locale:change", render);
  // Keep "now" and "next" current while the page is open
  window.setInterval(render, 60000);
})();
