/**
 * register.js — structural preview of the online registration flow.
 * Shows only the fields that apply to the chosen registration type and the
 * confirmation step. Validation and saving are added in phase 2.
 */
(function () {
  "use strict";

  var form = document.getElementById("register-form");
  if (!form) return;

  var LABELS = { student: "Student", visitor: "Visitor", graduate: "Graduate", staff: "University staff" };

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

  function syncFamily() {
    var toggle = form.querySelector("[data-family-toggle]");
    var list = form.querySelector("[data-family-list]");
    var on = toggle && !toggle.disabled && toggle.checked;
    list.hidden = !on;
    list.querySelectorAll("input").forEach(function (input) { input.disabled = !on; });
  }

  form.addEventListener("change", function (event) {
    if (event.target.name === "type") applyType(event.target.value);
    if (event.target.hasAttribute("data-family-toggle")) syncFamily();
  });

  form.addEventListener("submit", function (event) {
    event.preventDefault();
    var type = form.querySelector("input[name=type]:checked").value;
    document.querySelector("[data-signin-id]").textContent =
      type === "student" || type === "staff" ? "your university email" : "your mobile number";
    form.hidden = true;
    document.getElementById("done-step").hidden = false;
    document.querySelectorAll("[data-flow-step]").forEach(function (step) {
      step.classList.toggle("is-current", step.getAttribute("data-flow-step") === "3");
    });
  });

  var preset = new URLSearchParams(location.search).get("type");
  if (preset && LABELS[preset]) {
    var radio = form.querySelector('input[name=type][value="' + preset + '"]');
    if (radio) radio.checked = true;
  }
  applyType(form.querySelector("input[name=type]:checked").value);
})();
