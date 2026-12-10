/**
 * register.js — online registration form. Saved on the server as a pending application
 * (POST /api/registrations/submit); staff approve it under People → Registrations.
 *  - Shows only the fields that apply to the chosen registration type (data-for="<types>").
 *  - Family: every type can register family members (up to 12); "Add a family member" / remove work.
 *  - Checks before the confirmation step: a university email for students and staff (the domains
 *    in Event settings, default ku.edu.bh; subdomains allowed),
 *    password strength (8+ characters, a letter and a digit) and matching confirmation.
 * The server repeats every check (and refuses a second waiting application with the same email
 * or mobile number); its message is shown when it refuses.
 */
(function () {
  "use strict";

  var form = document.getElementById("register-form");
  if (!form) return;

  var LABELS = { student: "Student", visitor: "Visitor", graduate: "Graduate", staff: "University staff" };
  var MAX_CHILDREN = 12;
  var list = form.querySelector("[data-family-list]");
  var toggle = form.querySelector("[data-family-toggle]");
  var addBtn = list.querySelector("button:not(.icon-btn)");

  var API = window.KUND_API;
  // University email domains from Event settings (GET /api/registrations/form; default ku.edu.bh)
  var DOMAINS = ["ku.edu.bh"];
  function domains() { return DOMAINS; }
  function universityEmail(email) {
    var host = String(email).trim().toLowerCase().split("@")[1] || "";
    return domains().some(function (d) { return host === d || host.slice(-(d.length + 1)) === "." + d; });
  }
  function toast(msg, detail) { if (window.KUND && window.KUND.toast) window.KUND.toast(msg, detail); }

  // Messages are shown by the browser, so translate them here (js/i18n/i18n.js)
  function t(s) { return window.KUND_I18N && window.KUND_I18N.t ? window.KUND_I18N.t(s) : s; }

  function applyType(type) {
    form.querySelectorAll("[data-for]").forEach(function (el) {
      var show = el.getAttribute("data-for").split(" ").indexOf(type) !== -1;
      el.hidden = !show;
      // Disabled fields are not submitted, so hidden fields never reach the server
      el.querySelectorAll("input, select, textarea").forEach(function (input) { input.disabled = !show; });
    });
    form.querySelector("[data-type-label]").textContent = LABELS[type];
    syncFamily();
  }

  /* ---------- Family ---------- */
  function rows() { return list.querySelectorAll(".child-row"); }
  function syncFamily() {
    var on = toggle && !toggle.disabled && toggle.checked;
    list.hidden = !on;
    list.querySelectorAll("input").forEach(function (input) { input.disabled = !on; });
    renumber();
  }
  // Keep "Family member 1 … n" labels in order and stop at 12
  function renumber() {
    rows().forEach(function (row, i) {
      row.querySelector("input").setAttribute("aria-label", "Family member " + (i + 1) + " full name");
      row.querySelector("button").setAttribute("aria-label", "Remove family member " + (i + 1));
    });
    addBtn.disabled = rows().length >= MAX_CHILDREN || list.hidden;
  }
  function childNames() {
    if (!toggle.checked || toggle.disabled) return [];
    return Array.prototype.map.call(rows(), function (r) { return r.querySelector("input").value.trim(); })
      .filter(function (n) { return n; });
  }
  addBtn.addEventListener("click", function () {
    if (rows().length >= MAX_CHILDREN) return;
    var row = rows()[0].cloneNode(true);
    row.querySelector("input").value = "";
    addBtn.parentNode.insertBefore(row, addBtn);
    renumber();
    row.querySelector("input").focus();
  });
  list.addEventListener("click", function (event) {
    var b = event.target.closest(".child-row .icon-btn");
    if (!b) return;
    var row = b.closest(".child-row");
    if (rows().length > 1) row.remove(); else row.querySelector("input").value = "";   // keep one row
    renumber();
  });

  form.addEventListener("change", function (event) {
    if (event.target.name === "type") applyType(event.target.value);
    if (event.target.hasAttribute("data-family-toggle")) syncFamily();
  });

  /* ---------- Checks ---------- */
  var uniEmail = form.querySelector("#reg-uni-email");
  var pass = form.querySelector("#reg-password"), pass2 = form.querySelector("#reg-password2");
  function check() {
    var type = form.querySelector("input[name=type]:checked").value;
    var uni = (type === "student" || type === "staff");
    uniEmail.required = uni;
    uniEmail.setCustomValidity(uni && uniEmail.value.trim() && !universityEmail(uniEmail.value)
      ? t("Use your university email address.") : "");
    var p = pass.value;
    pass.setCustomValidity(p && !(p.length >= 8 && /[A-Za-z]/.test(p) && /\d/.test(p))
      ? t("At least 8 characters, with a letter and a digit.") : "");
    pass2.setCustomValidity(pass2.value && pass2.value !== p ? t("The passwords don't match.") : "");
    var first = rows()[0].querySelector("input");
    first.setCustomValidity(toggle.checked && !toggle.disabled && !childNames().length
      ? t("Add at least one family member's name, or turn off Register my family.") : "");
  }
  form.addEventListener("input", function (event) {
    if (event.target === uniEmail || event.target === pass || event.target === pass2 || event.target.closest(".child-row")) check();
  });

  function value(selector) { var el = form.querySelector(selector); return el && !el.disabled ? el.value.trim() : ""; }
  var submitBtn = form.querySelector('button[type="submit"]');
  var sending = false;

  form.addEventListener("submit", function (event) {
    event.preventDefault();
    check();
    if (!form.reportValidity() || sending) return;
    if (!API) { toast("The server can't be reached. Check your connection and try again."); return; }
    var type = form.querySelector("input[name=type]:checked").value;
    var body = {
      type: type,
      name: value("#reg-name"),
      email: value('input[name="email"]:not(:disabled)'),
      country: form.querySelector('select[name="country"]').value,
      phone: value("#reg-phone"),
      studentId: value("#reg-student-id"),
      jobTitle: value("#reg-job"),
      family: childNames(),
      password: pass.value,
      website: form.querySelector("#reg-website").value      // the bot trap (empty for people)
    };
    sending = true;
    submitBtn.disabled = true; submitBtn.setAttribute("aria-busy", "true");
    API.post("registrations/submit", body).then(function (r) {
      sending = false;
      submitBtn.disabled = false; submitBtn.removeAttribute("aria-busy");
      if (!r.ok) { toast(r.data.error.message, r.data.error.detail); return; }
      pass.value = ""; pass2.value = "";                       // never kept in the page
      document.querySelector("[data-signin-id]").textContent =
        r.data.signIn === "email" ? "your university email" : "your mobile number";
      var people = r.data.people || 1;
      document.querySelector("[data-family-note]").hidden = people === 1;
      document.querySelector("[data-family-size]").textContent = people + " people";
      form.hidden = true;
      document.getElementById("done-step").hidden = false;
      document.querySelectorAll("[data-flow-step]").forEach(function (step) {
        step.classList.toggle("is-current", step.getAttribute("data-flow-step") === "3");
      });
      document.getElementById("done-step").scrollIntoView({ block: "center" });
    });
  });

  var preset = new URLSearchParams(location.search).get("type");
  if (preset && LABELS[preset]) {
    var radio = form.querySelector('input[name=type][value="' + preset + '"]');
    if (radio) radio.checked = true;
  }
  var hint = form.querySelector("[data-uni-domain]");
  if (hint) hint.textContent = "@" + domains()[0];
  applyType(form.querySelector("input[name=type]:checked").value);
  if (API) API.get("registrations/form").then(function (r) {
    if (!r.ok || !r.data.domains || !r.data.domains.length) return;
    DOMAINS = r.data.domains;
    if (hint) hint.textContent = "@" + DOMAINS[0];
    uniEmail.placeholder = "name@" + DOMAINS[0];
    check();
  });
})();
