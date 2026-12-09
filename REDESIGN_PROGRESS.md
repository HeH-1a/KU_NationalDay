# KU National Day — Redesign Progress & Visual Audit Log

> **Note:** `REDESIGN_PROGRESS.md` did not previously exist on branch `Desgined-V3` (checked working tree and full Git history across all branches). This document records the prior redesign history from Git alongside the Visual Regression Audit completed prior to applying fixes.

---

## Prior Redesign History (from Git on `Desgined-V3`)

- **`8752b4a` — Project review fixes before Phase 2:** Baseline pre-redesign homepage featuring the dark deep-sea navy/teal hero (`--c-sea-950` → `--c-sea-800` → `--c-sea-700`), crisp concentric pearl rings, `btn--light` secondary hero CTA, 2-line desktop hero heading, dark `.card--sea` Grand Prize Draw card, and Pearl (`#F7F5F0`) content sections.
- **`e69c0d2` — Enhance KU National Day UI/UX, animations and responsive design:** Introduced the `Pearl & Sea` semantic token system (`css/tokens.css`), `@media (prefers-color-scheme: dark)` token overrides, fluid `clamp()` typography/spacing, `uni-logo.png` in header/footer, value-prop strip cards, GSAP + ScrollTrigger entrance/micro animations (`js/animations.bundle.js`), `.btn--outline` in the hero, and `.card--accent` on the Grand Prize Draw card.

---

## Visual Regression Audit (2026-12-08)

**Branch inspected:** `Desgined-V3` (clean working tree at `e69c0d2`)  
**Live URL audited:** `http://127.0.0.1:5501/index.html` (`node tools/dev-server.js`)  
**Viewports tested:** `1792×850`, `1366×768`, `768×1024`, `390×844`  
**Color schemes analyzed:** Light mode (live browser rendering) + Dark mode (`prefers-color-scheme: dark` CSS inspection matching User Image 1)  
**Standard:** WCAG 2.2 AA (`≥ 4.5:1` normal text, `≥ 3.0:1` large text & UI components)

### 1. Summary of What Is Wrong

1. **Catastrophic dark-mode hero regression (matches User Image 1):**
   - When `prefers-color-scheme: dark` is active, the hero turns into a washed-out pale ice-blue/cream gradient (`#E3F0F4` → `#EAD8B4`) while `.hero__lede`, `.hero__note`, `.hero__jump-label`, `.jump-link__text small`, and the start of `.hero h1 em` remain white or semi-transparent white (`≤ 1.16:1` to `1.59:1` contrast — nearly invisible).
   - Meanwhile `.site-header` turns dark navy (`#061B27`), making the dark-blue/gray `uni-logo.png` blend into the header.
2. **Hero secondary CTA (`Create an account`) fails contrast in BOTH light and dark modes:**
   - Light mode (observed live): `.btn--outline` renders dark navy text (`#0A2B3D`) over the dark hero gradient (`1.00:1` to `1.70:1` contrast).
   - Dark mode: `.btn--outline` renders pale `#E3F0F4` text over the pale washed-out hero (`~1.00:1` contrast).
3. **Grand Prize Draw card (`.card--accent`) has completely invisible body text in light mode (observed live):**
   - Both `<p>` elements inside `.card--accent .card__body` use inline `color: var(--color-on-accent)` (`#FFFFFF`) on a white `#FFFFFF` card surface (`1.00:1` contrast).
4. **Hero gradient & decorative pearl field look muddy/smeared even in light mode:**
   - `--gradient-hero` mixes `--color-primary` (`#0A2B3D`) with 30% gold (`#D2A443`) in `oklab`, creating a muddy olive-brown center rather than a clean deep navy/teal gradient.
   - `--gradient-pearl-field` uses two large soft elliptical blobs instead of crisp geometric concentric pearl rings.
   - `.hero` `min-height: 100dvh` extends past the viewport at `1792×850` (pushing the wave divider and scroll cue below the fold), `.hero__scroll` overlaps `.wave-divider` at `1366×768`, and `@keyframes scroll-bounce` duplicates `-50%` horizontal translation, shifting the scroll cue off-center.
5. **Awkward hero heading size and wrapping:**
   - `--text-hero: clamp(2.5rem, 5vw + 1rem, 4.5rem)` (`72px` at `1366px` and `1792px`) forces `#hero-title` onto 3 lines with `"together"` orphaned on line 3 (`Bahrain National` / `Day — celebrated` / `together`), and 4 lines at `390px`.
6. **Header, footer & university logo (`uni-logo.png`) spacing and contrast issues:**
   - `uni-logo.png` is a wide horizontal bilingual wordmark (`KU` mark + Arabic + English text) compressed into `40×40` via `aspect-ratio: 1 / 1` (`32×32` at `≤480px`, mismatching the `40×40` `brand-mark.svg` beside it).
   - Its dark navy/gray artwork has `1.35:1` contrast on the dark `#0A2B3D` `.site-footer` (and on `.site-header` in dark mode).
   - `.brand` styling is split between `css/layout.css` and `css/components.css` (`padding: 0.5rem` added in `components.css`).
7. **Gallery album mosaic covers broken & uneven (observed live):**
   - In `css/components.css`, `.ph--2`, `.ph--3`, and `.ph--5` declare `background-image: radial-gradient(...)` after `background: linear-gradient(...)`, overwriting the base gradient so right-hand mosaic tiles render blank white.
   - `.album-card` lacks `grid-template-rows: auto 1fr` and `.album-card__cover` lacks `width: 100%`, causing Cards 1 & 3 to render narrower (`256×160`) than Cards 0 & 2 (`273.89×171.17`), leaving white gaps.
8. **Undefined CSS custom properties & CSS syntax typos:**
   - `css/tokens.css` lines 128 and 133 end with periods (`.`) instead of semicolons (`;`) on `--color-on-warning` and `--color-on-destructive` in dark mode, breaking `--color-destructive` and `--color-background` (`#061B27`).
   - `--color-muted` (used 14 times in `css/components.css`, including `.badge--neutral` and `.album-card__cover--empty`), `--text-arabic-line-body`, and `--text-arabic-line-heading` (`css/base.css`) are undefined.
9. **Visual hierarchy redundancy:**
   - `.value-prop-strip` duplicates the exact 3 steps (`Get your pass` / `Play the games` / `Win prizes`) immediately above `#how-it-works`.
10. **Runtime console error on mobile drawer toggle:**
    - `js/animations.bundle.js:425` calls `reducedMotion()`, which is not defined (the helper at line 45 is `reducedMotion2()`), throwing `Uncaught ReferenceError: reducedMotion is not defined` when opening/closing the mobile menu at `768×1024` and `390×844`.

### 2. Files Requiring Changes (Pending Approval)

- `css/tokens.css` — Fix dark-mode semicolon typos, separate hero/footer surface tokens from adaptive `--color-primary`, restore deep navy/teal `--gradient-hero` and crisp `--gradient-pearl-field`, define `--color-muted` and Arabic line-height tokens, refine `--text-hero` fluid scale, and tone down `--gradient-text` so `em` maintains high contrast.
- `css/pages.css` — Fix `.hero` height/padding (`min-height` vs viewport), `.hero__scroll` centering/spacing clear of `.wave-divider`, crisp pearl-field rings, and high-contrast hero text/jump-link/outline-button rules independent of OS color scheme.
- `css/components.css` — Fix `.btn--outline` on dark hero (or restore `.btn--light`/`.hero .btn--outline` styling), fix `.logo-ku` aspect ratio/sizing and contrast treatment on dark surfaces, fix `.ph--2`/`.ph--3`/`.ph--5` multi-layer backgrounds, fix `.album-card` / `.album-card__cover` sizing.
- `css/layout.css` — Clean up `.brand` spacing/alignment and ensure `.site-footer` stays deep navy with high-contrast text/logo in both light and dark modes.
- `index.html` — Fix the Grand Prize Draw card (`card--sea` or dark-surface styling instead of `card--accent` with white inline text), restore/refine `.hero__actions` secondary CTA contrast, and optionally refine `.value-prop-strip` / `#how-it-works` hierarchy.
- `components/site-header.html` & `components/site-footer.html` — Adjust logo attributes/markup if needed for proper proportions and dark-background contrast.
- `js/animations.bundle.js` — Fix `reducedMotion()` → `reducedMotion2()` on lines 425 and 494 so mobile drawer toggling throws 0 console errors.

---

## Stage — Full Project Review & Phase 2 Readiness (2026-12-08)

**Branch:** `Desgined-V3` (not committed, not pushed). **Server:** `node tools/dev-server.js` → `http://127.0.0.1:5503/`.
**Tooling:** Playwright (Chromium) scripts kept outside the repo (session scratchpad), not part of the project.

### Tests run
| Test | Scope | Result |
|---|---|---|
| Audit sweep (before) | 34 pages × 8 widths (360–1920) × EN/AR × light/dark = 1088 loads | 147 input-border contrast, 76 targets < 24px, 3 heading skips, GSAP warning on all 34 pages, 6 untranslated UI strings |
| Audit sweep (after) | same 1088 loads | 0 contrast / overflow / JS error / CSP / broken image / name / label / duplicate ID / heading issues; 4 targets < 24px remain (2 hidden file inputs inside large dropzones, 2 table checkboxes — now 20px) |
| Reduced motion | 34 pages × 375/1280 × EN/AR × light/dark = 272 loads | no stuck-hidden content, no errors |
| Google Fonts blocked | 34 pages × 375/1280 × EN/AR = 136 loads | layout holds with fallback fonts; only the expected blocked-font network errors |
| Functional | 50 checks (roles, direct-URL refusal, guest sign-in, registration validation, photo consent, results rules, draw incl. reduced motion, dialogs, mobile menu EN/AR, language switch, keyboard focus) | 50/50 PASS before and after |
| Award / grand-prize pop-ups | light/dark, EN/AR | 0 issues after fix (award lead was 1.71:1 in dark) |

### Fixes in this stage
- Removed the broken animation bundle (`js/animations.bundle.js`, it logged "GSAP not loaded" everywhere and forced a looser CSP) and the esm.sh import map; restored strict `script-src 'self'` on all 34 pages; removed dead reveal/stagger classes. Motion is CSS-only.
- Removed the outdated tracked `audit-screenshots/` folder (102 files, ~16 MB, unreferenced).
- Contrast: focus ring light 1.7 → 6.1:1, dark → 7.9:1; white ring on dark surfaces; input borders 1.3 → 3.5:1 (light), 1.7 → 3.9:1 (dark); placeholders opacity 0.7 → 1; sidebar search border 1.54 → ≥3:1; award pop-up lead 1.71 → ~6:1.
- Layout: sidebar brand row no longer squeezed; staff split tables no longer clipped at 1025–1519px; phone code never truncated; registration choice grid 2×2; album cards 2-up at 541–900px; chart labels no longer collide; Guest IDs no longer split across lines in the draw pool.
- Accessibility: footer headings h3 → h2 (fixes heading skips); register fieldset legend fixed; 44px touch targets for small buttons/chips on touch screens; footer link targets ≥ 24px; table checkboxes 13 → 20px.
- Content: home "how it works" strip corrected (online applications need approval) and translated; rewards quote key restored; undefined `--color-surface-2` replaced.

### Known limitations / not fixed
- Activity log filter shows raw event codes (`award.collected`) in both languages.
- Sample data: G-1001 and G-1078 have results without check-in; album shows a hard-coded photo count.
- Phase 1 security is browser-side only (localStorage, username-only staff sign-in) — by design until Phase 2.
