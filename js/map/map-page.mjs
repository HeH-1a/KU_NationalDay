/**
 * map-page.mjs — puts the interactive event map on the Event Map page (pages/public/map.html).
 *
 * The map itself is js/map/event-map.mjs, built from tools/event-map (its source, data, tests
 * and build script; see the README there). It draws inside its own shadow root, so the site's
 * styles and the map's styles never mix. It sends nothing anywhere and stores nothing.
 *
 * Language: the map starts in the site's language (English, or Arabic with right-to-left
 * panels) and is started again in the new language when the visitor switches it.
 * Theme: light uses the map's own colours (tools/event-map/src/event-data.json, "theme"); when
 * the visitor turns on dark mode (the moon button) the map is started again with DARK below,
 * the site's dark colours. Category colours stay the same in both.
 */
import { createNationalDayMap, eventData } from "./event-map.mjs";

// The site's dark theme (css/theme-national-day.css, :root[data-theme="dark"]) for the map
const DARK = {
  background: "#1b130f", base: "#2a1f19", paving: "#30241d", curb: "#3d2e25", road: "#4a3a2f", line: "#8a7564",
  building: "#3b2d24", roof: "#47372c", wall: "#2c211b", bed: "#352820", trunk: "#6b5444", foliage: "#5e6147",
  leaf: "#545840", shadow: "#120c09", roadShadow: "#100b08", text: "#f6ede2", muted: "#d6c4b0", border: "#4a372b",
  surface: "#221813", accent: "#e7b9a0", accentTint: "#3a2620", route: "#6cc3d9", stageArea: "#36302a", lowerFood: "#d9787b"
};

const root = document.querySelector("[data-map-root]");
const i18n = window.KUND_I18N;
let map = null;

function locale() {
  return (i18n && i18n.locale && i18n.locale()) === "ar" ? "ar" : "en";
}
function dark() {
  return document.documentElement.getAttribute("data-theme") === "dark";
}

function mount() {
  if (!root) return;
  if (map) { map.unmount(); map = null; }
  root.replaceChildren();
  try {
    const data = dark() ? Object.assign({}, eventData, { theme: Object.assign({}, eventData.theme, DARK) }) : eventData;
    map = createNationalDayMap(root, { locale: locale(), data: data });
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
document.addEventListener("theme:change", mount);
