/**
 * i18n.js — English ⇄ Arabic switching for every page.
 *
 * How it works (gettext style): the English text written in the HTML is the
 * key; js/i18n/ar.js maps each English string to its Arabic translation.
 *  - Translates text nodes and the attributes placeholder, aria-label, title,
 *    alt, label, data-preview and value (text inputs).
 *  - A MutationObserver also translates anything added later: shared
 *    components, toasts, and text changed by page scripts.
 *  - Switching back restores the original English exactly.
 *  - The saved language is applied before the page is drawn (this script is
 *    loaded synchronously in <head>), so there is no flash of English.
 *
 * Never translated: <script>/<style>, [translate="no"], .code-tag, .mono,
 * .ltr (emails, phone numbers, Guest IDs) and elements already in Arabic
 * (lang="ar"). Elements with data-en="…" show that English text while the
 * page is in Arabic (used for the "other language" subtitles).
 *
 * Public API: window.KUND_I18N.setLocale("ar"|"en"), .locale(), .t(english), .theme(), .setTheme("light"|"dark")
 */
(function () {
  "use strict";

  var STORAGE_KEY = "kund-locale";
  var AR = window.KUND_AR || {};
  var html = document.documentElement;
  var ATTRS = ["placeholder", "aria-label", "title", "alt", "label", "data-preview", "value"];
  var TEXT_INPUTS = { "": 1, text: 1, search: 1 };
  var SKIP = 'script,style,[translate="no"],[data-locale-label],.code-tag,.mono,.ltr,[lang="ar"]:not(html)';

  var textOriginals = new WeakMap();   // Text node → { en, ar }
  var attrOriginals = new WeakMap();   // Element → { attrName: { en, ar } }
  var swapOriginals = new WeakMap();   // [data-en] element → { html, lang, dir }
  var titleOriginal = null;

  function readPref() { try { return window.localStorage.getItem(STORAGE_KEY); } catch (e) { return null; } }
  function writePref(v) { try { window.localStorage.setItem(STORAGE_KEY, v); } catch (e) { /* ignore */ } }

  var locale = readPref() === "ar" ? "ar" : "en";

  /* ---------- Lookup ---------- */
  function norm(s) { return s.replace(/\s+/g, " ").trim(); }

  function lookup(en) {
    var key = norm(en);
    if (!key) return null;
    return Object.prototype.hasOwnProperty.call(AR, key) ? AR[key] : arabicDate(key) || otherYear(key) || pattern(key);
  }

  // Texts built with a value inside ("Announce to Maryam Yusuf?", "27 photos"): ar.js lists
  // them as patterns so the Arabic keeps its own word order and number agreement.
  var PATTERNS = window.KUND_AR_PATTERNS || [];
  function count(n, one, two, few, many) {
    if (n === 1) return one;
    if (n === 2) return two;
    var r = n % 100;
    return n + " " + (r >= 3 && r <= 10 ? few : many);
  }
  function pattern(text) {
    for (var i = 0; i < PATTERNS.length; i++) {
      var m = PATTERNS[i][0].exec(text);
      if (m) return PATTERNS[i][1](m, translateSegments, count);
    }
    return null;
  }

  // Event-year labels ("KU National Day 2027", "Check in for 2027"): the dictionary has them
  // for 2026, so a text with one other year uses that entry with its own year.
  function otherYear(text) {
    var years = text.match(/\b20\d\d\b/g);
    if (!years || years.length !== 1 || years[0] === "2026") return null;
    var key = text.replace(years[0], "2026");
    if (!Object.prototype.hasOwnProperty.call(AR, key) || AR[key].indexOf("2026") === -1) return null;
    return AR[key].replace("2026", years[0]);
  }

  // Dates written by the pages ("1 Dec, 23:07", "16 Dec 2026, 20:10", "26 Nov 2026")
  // are translated by pattern, so new dates don't each need a dictionary entry.
  var MONTHS_AR = { Jan: "يناير", Feb: "فبراير", Mar: "مارس", Apr: "أبريل", May: "مايو", Jun: "يونيو",
    Jul: "يوليو", Aug: "أغسطس", Sep: "سبتمبر", Oct: "أكتوبر", Nov: "نوفمبر", Dec: "ديسمبر" };
  function arabicDate(text) {
    var m = /^(\d{1,2}) (Jan|Feb|Mar|Apr|May|Jun|Jul|Aug|Sep|Oct|Nov|Dec)( \d{4})?(?:, (\d{2}:\d{2}))?$/.exec(text);
    if (!m) return null;
    return m[1] + " " + MONTHS_AR[m[2]] + (m[3] || "") + (m[4] ? "، " + m[4] : "");
  }

  // Keep the original leading/trailing spaces so inline text still flows
  function withSpacing(original, translated) {
    var lead = original.match(/^\s*/)[0];
    var trail = original.match(/\s*$/)[0];
    return lead + translated + trail;
  }

  // Titles are built from segments: "Guests · Staff · KU National Day"
  function translateSegments(text) {
    return text.split(" · ").map(function (part) {
      var ar = lookup(part);
      return ar === null ? part : ar;
    }).join(" · ");
  }

  // Screen-reader labels built from fixed words and a photo title ("View large: Fireworks",
  // "Select Fireworks"): the fixed words are translated and the title is kept as it is.
  var LABEL_PREFIXES = ["View large:", "Select"];
  function labelWithData(text) {
    var key = norm(text);
    for (var i = 0; i < LABEL_PREFIXES.length; i++) {
      var pre = LABEL_PREFIXES[i];
      if (key.indexOf(pre + " ") === 0 && Object.prototype.hasOwnProperty.call(AR, pre)) {
        var rest = key.slice(pre.length + 1), restAr = lookup(rest);
        return AR[pre] + " " + (restAr === null ? rest : restAr);
      }
    }
    return null;
  }

  function t(en) {
    if (locale !== "ar") return en;
    var ar = lookup(en);
    return ar === null ? en : ar;
  }

  function isSkipped(el) { return !el || !!el.closest(SKIP); }

  /* ---------- Text nodes ---------- */
  function applyText(node) {
    var parent = node.parentElement;
    if (!parent) return;
    if (parent.tagName === "TITLE") { applyTitle(); return; }
    if (isSkipped(parent)) return;

    var record = textOriginals.get(node);
    var current = node.nodeValue;

    if (locale === "ar") {
      if (record && current === record.ar) return;          // already translated
      var ar = lookup(current);
      if (ar === null) return;
      var value = withSpacing(current, ar);
      textOriginals.set(node, { en: current, ar: value });
      node.nodeValue = value;
    } else if (record && current === record.ar) {
      node.nodeValue = record.en;
    }
  }

  /* ---------- Attributes ---------- */
  function translatable(el, name) {
    if (name !== "value") return true;
    if (el.tagName !== "INPUT") return false;
    return TEXT_INPUTS.hasOwnProperty((el.getAttribute("type") || "").toLowerCase());
  }

  function applyAttr(el, name) {
    if (!el.hasAttribute(name) || !translatable(el, name)) return;
    // aria-label/title on a skipped element still belong to the UI, except data/code elements.
    // An element's own translate="no" keeps its content as it is, not its label (the draw wheel).
    if (name !== "aria-label" && name !== "title" && isSkipped(el)) return;
    if ((name === "aria-label" || name === "title") &&
        (el.closest("script,style") || (el.parentElement && el.parentElement.closest("[translate=\"no\"]")))) return;

    var records = attrOriginals.get(el) || {};
    var record = records[name];
    var current = el.getAttribute(name);

    if (locale === "ar") {
      if (record && current === record.ar) return;
      var ar = lookup(current);
      if (ar === null && name === "aria-label") ar = labelWithData(current);
      if (ar === null) return;
      records[name] = { en: current, ar: ar };
      attrOriginals.set(el, records);
      el.setAttribute(name, ar);
    } else if (record && current === record.ar) {
      el.setAttribute(name, record.en);
    }
  }

  /* ---------- "Other language" subtitles: data-en ---------- */
  function applySwap(el) {
    if (locale === "ar") {
      if (swapOriginals.has(el)) return;
      swapOriginals.set(el, { html: el.innerHTML, lang: el.getAttribute("lang"), dir: el.getAttribute("dir") });
      el.textContent = el.getAttribute("data-en");
      el.setAttribute("lang", "en");
      el.setAttribute("dir", "ltr");
    } else if (swapOriginals.has(el)) {
      var o = swapOriginals.get(el);
      swapOriginals.delete(el);
      el.innerHTML = o.html;
      if (o.lang) el.setAttribute("lang", o.lang); else el.removeAttribute("lang");
      if (o.dir) el.setAttribute("dir", o.dir); else el.removeAttribute("dir");
    }
  }

  /* ---------- Title ---------- */
  function applyTitle() {
    var current = document.title;
    if (locale === "ar") {
      if (titleOriginal && current === titleOriginal.ar) return;
      var ar = translateSegments(current);
      titleOriginal = { en: current, ar: ar };
      if (ar !== current) document.title = ar;
    } else if (titleOriginal && current === titleOriginal.ar) {
      document.title = titleOriginal.en;
    }
  }

  /* ---------- Language-name labels on the switch button ---------- */
  function applyLabel(el) {
    el.textContent = locale === "ar" ? "English" : "العربية";
  }

  /* ---------- Walk a subtree ---------- */
  function walk(root) {
    if (root.nodeType === Node.TEXT_NODE) { applyText(root); return; }
    if (root.nodeType !== Node.ELEMENT_NODE) return;

    var elements = [root].concat(Array.prototype.slice.call(root.querySelectorAll("*")));
    elements.forEach(function (el) {
      if (el.hasAttribute("data-locale-label")) applyLabel(el);
      if (el.hasAttribute("data-en")) applySwap(el);
      for (var i = 0; i < ATTRS.length; i++) {
        if (el.hasAttribute(ATTRS[i])) applyAttr(el, ATTRS[i]);
      }
    });

    // Collect first, then change: translating a node (e.g. the <title>, whose
    // text node is replaced) must not cut the walk short.
    var walker = document.createTreeWalker(root, NodeFilter.SHOW_TEXT);
    var nodes = [];
    var node;
    while ((node = walker.nextNode())) nodes.push(node);
    nodes.forEach(applyText);
  }

  /* ---------- Watch for new or changed content ---------- */
  var observer = new MutationObserver(function (mutations) {
    if (locale !== "ar") return;
    mutations.forEach(function (m) {
      if (m.type === "characterData") applyText(m.target);
      else if (m.type === "attributes") applyAttr(m.target, m.attributeName);
      else m.addedNodes.forEach(walk);
    });
  });
  observer.observe(html, {
    childList: true,
    subtree: true,
    characterData: true,
    attributes: true,
    attributeFilter: ATTRS
  });

  /* ---------- Switching ---------- */
  function setDocumentLocale() {
    html.setAttribute("lang", locale);
    html.setAttribute("dir", locale === "ar" ? "rtl" : "ltr");
  }

  function setLocale(next) {
    locale = next === "ar" ? "ar" : "en";
    writePref(locale);
    setDocumentLocale();
    walk(document.documentElement);
    applyTitle();
    document.dispatchEvent(new CustomEvent("locale:change", { detail: { locale: locale } }));
  }

  document.addEventListener("click", function (event) {
    if (!event.target.closest("[data-locale-toggle]")) return;
    setLocale(locale === "ar" ? "en" : "ar");
  });

  /* ---------- Light / dark theme ----------
   * Light is the default on every page (<html data-theme="light">). The moon button
   * ([data-theme-toggle], beside the language button) switches to dark and back; the choice is
   * remembered in this browser ("kund-theme") and applied here, before the page is drawn.
   * The dark colours are in the CSS under :root[data-theme="dark"]. The event map keeps its own
   * light colours. */
  var THEME_KEY = "kund-theme";
  function readTheme() { try { return window.localStorage.getItem(THEME_KEY) === "dark" ? "dark" : "light"; } catch (e) { return "light"; } }
  var theme = readTheme();
  function syncThemeButtons() {
    document.querySelectorAll("[data-theme-toggle]").forEach(function (b) {
      b.setAttribute("aria-pressed", theme === "dark" ? "true" : "false");
      var use = b.querySelector("use");
      if (use) use.setAttribute("href", use.getAttribute("href").replace(/#(moon|sun)$/, theme === "dark" ? "#sun" : "#moon"));
    });
  }
  function setTheme(next) {
    theme = next === "dark" ? "dark" : "light";
    html.setAttribute("data-theme", theme);
    try { window.localStorage.setItem(THEME_KEY, theme); } catch (e) { /* ignore */ }
    syncThemeButtons();
    document.dispatchEvent(new CustomEvent("theme:change", { detail: { theme: theme } }));
  }
  html.setAttribute("data-theme", theme);
  document.addEventListener("click", function (event) {
    if (!event.target.closest("[data-theme-toggle]")) return;
    setTheme(theme === "dark" ? "light" : "dark");
  });
  // The buttons arrive with the page and with the shared headers (js/include.js)
  document.addEventListener("DOMContentLoaded", syncThemeButtons);
  document.addEventListener("components:ready", syncThemeButtons);
  // Another tab changed it: follow
  window.addEventListener("storage", function (event) { if (event.key === THEME_KEY) setTheme(readTheme()); });

  /* ---------- Initial state (runs in <head>, before the body is drawn) ---------- */
  setDocumentLocale();
  if (locale === "ar") {
    // Hide the body until the first pass so English never flashes
    var style = document.createElement("style");
    style.textContent = "html.i18n-pending body{visibility:hidden}";
    document.head.appendChild(style);
    html.classList.add("i18n-pending");
    var reveal = function () { html.classList.remove("i18n-pending"); };
    document.addEventListener("DOMContentLoaded", function () {
      walk(document.documentElement);
      applyTitle();
      reveal();
    });
    setTimeout(reveal, 2000); // safety net
  }

  /* ---------- Built-in form messages in Arabic ----------
   * The browser writes "Please fill out this field." in ITS own language, not the page's.
   * While the page is in Arabic, the standard checks get Arabic wording. A message a page
   * sets itself (setCustomValidity) is kept; ours is cleared as soon as the field changes. */
  var AUTO_MSG = "kundAutoValidity";
  function arabicValidity(el) {
    var v = el.validity;
    if (v.valueMissing) {
      if (el.type === "checkbox") return "يُرجى تحديد هذا المربع للمتابعة.";
      if (el.type === "radio" || el.tagName === "SELECT") return "يُرجى اختيار أحد الخيارات.";
      if (el.type === "file") return "يُرجى اختيار ملف.";
      return "يُرجى ملء هذا الحقل.";
    }
    if (v.typeMismatch) return el.type === "email" ? "يُرجى إدخال عنوان بريد إلكتروني صحيح." : "يُرجى إدخال قيمة صحيحة.";
    if (v.tooShort) return "يجب ألا يقل عدد الأحرف عن " + el.minLength + ".";
    if (v.tooLong) return "يجب ألا يزيد عدد الأحرف على " + el.maxLength + ".";
    if (v.patternMismatch) return el.title || "يُرجى إدخال القيمة بالتنسيق المطلوب.";
    if (v.rangeUnderflow) return "يجب ألا تقل القيمة عن " + el.min + ".";
    if (v.rangeOverflow) return "يجب ألا تزيد القيمة على " + el.max + ".";
    if (v.badInput || v.stepMismatch) return "يُرجى إدخال رقم صحيح.";
    return "";
  }
  document.addEventListener("invalid", function (event) {
    var el = event.target;
    if (locale !== "ar" || !el.validity || !el.setCustomValidity) return;
    if (el.validity.customError && !el.dataset[AUTO_MSG]) return;        // the page's own message
    if (el.dataset[AUTO_MSG]) { el.setCustomValidity(""); delete el.dataset[AUTO_MSG]; }
    var msg = arabicValidity(el);
    if (msg) { el.setCustomValidity(msg); el.dataset[AUTO_MSG] = "1"; }
  }, true);
  function clearAuto(event) {
    var el = event.target;
    if (el && el.dataset && el.dataset[AUTO_MSG]) { el.setCustomValidity(""); delete el.dataset[AUTO_MSG]; }
  }
  document.addEventListener("input", clearAuto, true);
  document.addEventListener("change", clearAuto, true);

  window.KUND_I18N = {
    setLocale: setLocale,
    locale: function () { return locale; },
    theme: function () { return theme; },
    setTheme: setTheme,
    t: t
  };
})();
