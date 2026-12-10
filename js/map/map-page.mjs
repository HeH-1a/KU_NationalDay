/**
 * map-page.mjs — puts the interactive event map on the Event Map page (pages/public/map.html).
 *
 * The map itself is js/map/event-map.mjs, built from tools/event-map (its source, data, tests
 * and build script; see the README there). It draws inside its own shadow root, so the site's
 * styles and the map's styles never mix. It sends nothing anywhere and stores nothing.
 *
 * Language: the map starts in the site's language (English, or Arabic with right-to-left
 * panels) and is started again in the new language when the visitor switches it.
 */
import { createNationalDayMap } from "./event-map.mjs";

const root = document.querySelector("[data-map-root]");
const i18n = window.KUND_I18N;
let map = null;

function locale() {
  return (i18n && i18n.locale && i18n.locale()) === "ar" ? "ar" : "en";
}

function mount() {
  if (!root) return;
  if (map) { map.unmount(); map = null; }
  root.replaceChildren();
  try {
    map = createNationalDayMap(root, { locale: locale() });
    root.removeAttribute("data-map-failed");
  } catch (error) {
    // The page stays usable; say the map couldn't open
    root.setAttribute("data-map-failed", "");
    const box = document.createElement("p");
    box.className = "muted";
    box.style.padding = "var(--space-6)";
    box.textContent = "The map couldn't be opened in this browser.";
    root.append(box);
  }
}

mount();
document.addEventListener("locale:change", mount);
