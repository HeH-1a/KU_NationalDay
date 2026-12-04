/**
 * ui.js — minimal structural behaviour shared by all pages (no business logic).
 *  - Dialogs:   [data-dialog-open="<dialog id>"], [data-dialog-close]
 *  - Tabs:      [data-tabs] containing [role=tab][aria-controls] buttons
 *  - Steppers:  [data-stepper] with [data-step="1|-1"] buttons around an input
 *  - Preview forms: <form data-preview> shows a toast instead of submitting
 *  - Toasts:    window.KUND.toast(message[, detail]) — the detail (a name, Guest ID or number)
 *                follows the message in its own text, so each is translated like the lists show it
 */
(function () {
  "use strict";

  var root = document.documentElement.getAttribute("data-root") || "./";

  /* ---------- Toasts ---------- */
  function toast(message, detail) {
    var region = document.querySelector(".toast-region");
    if (!region) {
      region = document.createElement("div");
      region.className = "toast-region";
      region.setAttribute("role", "status");
      region.setAttribute("aria-live", "polite");
      document.body.appendChild(region);
    }
    var item = document.createElement("div");
    item.className = "toast";
    item.innerHTML =
      '<svg class="icon" aria-hidden="true"><use href="' + root + 'assets/icons/icons.svg#info"/></svg>';
    // One text block, so the message and its detail wrap together
    var text = document.createElement("span");
    text.appendChild(document.createTextNode(message));
    if (detail != null && detail !== "") {
      var extra = document.createElement("span");
      extra.textContent = detail;
      text.appendChild(document.createTextNode(" "));
      text.appendChild(extra);
    }
    item.appendChild(text);
    region.appendChild(item);
    setTimeout(function () { item.remove(); }, 4000);
  }

  /* ---------- Dialogs ---------- */
  document.addEventListener("click", function (event) {
    var opener = event.target.closest("[data-dialog-open]");
    if (opener) {
      var dialog = document.getElementById(opener.getAttribute("data-dialog-open"));
      if (dialog && typeof dialog.showModal === "function") {
        event.preventDefault();
        dialog.showModal();
      }
      return;
    }
    var closer = event.target.closest("[data-dialog-close]");
    if (closer) {
      var parent = closer.closest("dialog");
      if (parent) parent.close();
      return;
    }
    // Click on the backdrop (outside the dialog box) closes it
    if (event.target.tagName === "DIALOG" && event.target.open) {
      var rect = event.target.getBoundingClientRect();
      var inside = event.clientX >= rect.left && event.clientX <= rect.right &&
                   event.clientY >= rect.top && event.clientY <= rect.bottom;
      if (!inside) event.target.close();
    }
  });

  /* ---------- Tabs ---------- */
  document.addEventListener("click", function (event) {
    var tab = event.target.closest("[data-tabs] [role=tab]");
    if (!tab) return;
    var list = tab.closest("[data-tabs]");
    list.querySelectorAll("[role=tab]").forEach(function (other) {
      var selected = other === tab;
      other.setAttribute("aria-selected", String(selected));
      other.classList.toggle("is-active", selected);
      var panel = document.getElementById(other.getAttribute("aria-controls"));
      if (panel) panel.hidden = !selected;
    });
  });

  /* ---------- Steppers ---------- */
  document.addEventListener("click", function (event) {
    var btn = event.target.closest("[data-stepper] [data-step]");
    if (!btn) return;
    var input = btn.closest("[data-stepper]").querySelector("input");
    var min = Number(input.min || 0);
    var max = Number(input.max || 999);
    var value = Number(input.value || 0) + Number(btn.getAttribute("data-step"));
    input.value = Math.min(max, Math.max(min, value));
    input.dispatchEvent(new Event("input", { bubbles: true }));
  });

  /* ---------- Preview forms (phase 1: nothing is saved) ---------- */
  document.addEventListener("submit", function (event) {
    var form = event.target.closest("form[data-preview]");
    if (!form) return;
    event.preventDefault();
    if (!form.reportValidity()) return;
    var dialog = form.closest("dialog");
    if (dialog) dialog.close();
    toast(form.getAttribute("data-preview") || "Preview only — saving is connected in the next phase.");
  });

  /* ---------- Two-step forms: <form data-confirm="<dialog id>"> opens a confirmation ---------- */
  document.addEventListener("submit", function (event) {
    var form = event.target.closest("form[data-confirm]");
    if (!form) return;
    event.preventDefault();
    if (!form.reportValidity()) return;
    var dialog = document.getElementById(form.getAttribute("data-confirm"));
    if (dialog) dialog.showModal();
  });


  window.KUND = window.KUND || {};
  window.KUND.toast = toast;
})();
