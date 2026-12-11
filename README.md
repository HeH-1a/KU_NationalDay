# KU National Day — website & event operations system

A new, rebuilt version of the **Kingdom University (Bahrain) National Day** system. Bahrain National Day is on **16 December 2026**. The project serves three audiences:

| Audience | What they do |
|---|---|
| **Public** | Read event info, the programme and the photo gallery; register online |
| **Guests** (account holders) | See their pass, rank, game results and awards; share photos; manage their profile |
| **Staff** (admin, IT Desk) | Register and check guests in, record game results, hand out awards, run the grand prize draw, and manage people, content and the gallery |

> **Status: Phase 1, HTML foundation.** Every page exists with its real structure, navigation and design. Nothing is saved yet: forms show a "preview only" message. The backend, database and authentication come in the next phases.

---

## Running the project

The shared header, sidebar and footer are loaded from `components/` with `fetch()`, so the pages must be served over HTTP. Opening them from a `file://` address won't load the components.

**Option A: VS Code, press Ctrl+F5 (recommended)**
Open this folder in VS Code and press **Ctrl+F5** (Run Without Debugging).
- It runs `tools/dev-server.js`, a small Node.js web server with no dependencies, and opens the site in your default browser.
- Press **Shift+F5** to stop it.
- The server only listens on `127.0.0.1`, so only your computer can open it.
- If port 5500 is busy (for example Live Server is running), it uses the next free port.
- The setup is in `.vscode/launch.json`. It needs Node.js.

**Option B: Live Server extension**
Install the recommended **Live Server** extension, then right-click `index.html` and choose **Open with Live Server**. Pages reload automatically when you save.

**Option C: any terminal**
```powershell
node tools/dev-server.js
```
Then open the address it prints, for example http://127.0.0.1:5500/index.html.

**Option D: PHP server (needed for sign-in and everything saved on the server)**
Since Phase 2 Stage 2, staff and guest sign-in go to the PHP API, so use this option (with MySQL running and the database installed, see *Installing the database* below). Options A–C still show the pages, but signing in says the server can't be reached.

In VS Code, open the **Run and Debug** panel (Ctrl+Shift+D), choose **"Run KU National Day (PHP)"**, then press **Ctrl+F5**. From a terminal, run:
```powershell
node tools/php-server.js
```
- It uses PHP's built-in server at **http://127.0.0.1:8000**, or the next free port, and serves this computer only.
- `server/router.php` serves the site with the security headers, sends `/api/…` to the API (`server/api/`), and runs any `.php` files. It blocks private folders (`.git`, `.vscode`, `.env`, `storage`, `tools`, `server` except `health.php`) and shows the site's 404 page for missing pages.
- **PHP settings:** `tools/php-server.js` applies them with `-d` flags only for this server, so your global `php.ini` is not changed. The settings are:
  - **Errors:** all shown, and logged to `storage/logs/php-error.log`.
  - **Uploads:** up to 4 MB each.
  - **Timezone:** `Asia/Bahrain`.
  - **Extensions:** it turns on `mbstring`, `fileinfo`, `openssl` and `pdo_mysql` if your `php.ini` leaves them off.
- **Check:** http://127.0.0.1:8000/server/health.php shows the PHP version, extensions and storage status. It is read-only.
- **Requirements:** PHP 8.1 or newer; it was tested with 8.3.36. To use a different `php.exe`, set `PHP_BIN`, for example `$env:PHP_BIN="C:\xampp\php\php.exe"`.
- **Database:** MySQL/MariaDB, settings in `.env`. To try it on another database without editing `.env`, set it for the server only, e.g. `$env:DB_NAME="ku_national_day_test"; node tools/php-server.js`.

| Start here | URL |
|---|---|
| Public site | `/index.html` |
| Guest portal | `/pages/guest/pass.html` |
| Staff portal | `/pages/staff/login.html` → `/pages/staff/dashboard.html` |

---

## Folder structure

```
KU_NationalDay/
├── index.html                 Public home page (entry point)
├── README.md
│
├── pages/
│   ├── public/                Visitor pages (no sign-in)
│   ├── guest/                 Signed-in guest portal
│   └── staff/                 Staff portal (admin / reception / IT Desk)
│
├── components/                Shared HTML fragments, injected by js/include.js
│
├── css/
│   ├── main.css               Entry point: imports the files below in order
│   ├── tokens.css             Design tokens (colours, fixed colours, fonts and size scale, spacing,
│   │                          radius, motion, layers) and the list of agreed breakpoints
│   ├── base.css               Reset, typography, utilities
│   ├── layout.css             Site header/footer, guest shell, staff shell, grids
│   ├── components.css         Buttons, cards, forms, tables, dialogs, badges…
│   ├── pages.css              Hero, auth screens, guest pass, draw stage…
│   └── responsive.css         Tablet/phone rules (drawers, tab bar, stacking)
│   theme-national-day.css     "Kingdom Post" theme, linked after main.css on every page
│                              (public, guest and staff): palette, Alexandria, stamp and airmail styling
│
├── js/
│   ├── i18n/                  Arabic dictionary (ar.js) and translation engine (i18n.js)
│   ├── store.js               The one place page scripts read/write browser storage (Phase 2: server calls)
│   ├── include.js             Loads components; highlights the active nav item
│   ├── navigation.js          Mobile drawers, staff role preview
│   ├── session.js             Guest signed-in state: guest header on shared pages, visitor pages redirect
│   ├── notices.js             Congratulations pop-ups for guests (award from IT Desk, grand prize from the draw)
│   ├── ui.js                  Dialogs, tabs, steppers, toasts
│   └── pages/                 Page-specific scripts (register, IT Desk, photo editor)
│
├── server/
│   ├── router.php             Router for PHP's built-in server
│   └── health.php             PHP environment check (development)
│
├── storage/
│   ├── logs/                  PHP error log (contents not committed)
│   └── uploads/               Future uploaded files (contents not committed)
│
├── tools/
│   ├── dev-server.js          Node local web server (Ctrl+F5)
│   └── php-server.js          Starts the PHP server with the project's settings
│
└── assets/
    ├── icons/icons.svg        SVG icon sprite (<use href="…/icons.svg#name">)
    └── images/                Brand mark
```

Later phases can add `server/`, `database/` and `tests/` folders next to these without moving anything.

### How components work
Each page sets two attributes and places placeholders:
```html
<html data-root="../../">               <!-- path from the page back to the project root -->
<body data-nav="programme">             <!-- id of the nav link to highlight -->
<div data-include="site-header"></div>  <!-- replaced by components/site-header.html -->
```
Inside components, `{{root}}` is replaced with the page's `data-root`, so links work at any folder depth.

| Component | Used on |
|---|---|
| `site-header.html` | Public pages |
| `guest-header.html` | Guest portal |
| `guest-tabbar.html` | Guest portal (bottom bar on phones) |
| `site-footer.html` | Public and guest pages |
| `staff-sidebar.html` | Staff portal. Items carry `data-roles` for role-based menus |
| `staff-topbar.html` | Staff portal |
| `winner-celebration.html` | Guest portal (one-time prize pop-up) |

---

## Pages

### Public: `pages/public/`
| Page | Contents |
|---|---|
| `../../index.html` | Hero, how it works, programme preview, gallery preview, prize rules, announcements, contact |
| `programme.html` | Timeline grouped by date (past / now / upcoming), Arabic titles, "all evening" attractions |
| `gallery.html` | Album folders (yearly and themed) plus the Guest photos album |
| `map.html` | Event Map — the interactive event map: 41 booths and attractions, search, directory, walking directions, 3D and plan views, category filters; English and Arabic (see *Event map* below) |
| `album.html` | Category chips, photo grid, lightbox |
| `register.html` | Type chooser (student, visitor, graduate, staff) → fields for that type, family children, honeypot → confirmation |
| `login.html` | Guest sign-in (Guest ID, phone or email) and an "Are you part of our family?" panel for new guests |
| `not-found.html` | 404 page |

### Guest portal: `pages/guest/`
| Page | Contents |
|---|---|
| `pass.html` | Guest pass with rank, games and rewards, family, what's on now, news |
| `rewards.html` | Rank with progress, attendance history, games and award status, awards |
| `photos.html` | Review notices, uploader (up to 10 photos), own submissions with status and withdraw |
| `profile.html` | Contact details and password change |

### Staff portal: `pages/staff/`
| Page | Roles | Contents |
|---|---|---|
| `login.html` | — | Staff sign-in |
| `dashboard.html` | admin | Key figures, quick actions, registration statistics, accounts per hour, recent activity |
| `reception.html` | admin, itdesk | Check-in by Guest ID, walk-in registration (with up to 12 family members), one-time credentials card, recent guests |
| `it-desk.html` | admin, itdesk | Guest finder, totals entry (games played and won, counted from the physical game tickets), progress toward the wins needed, results table |
| `awards.html` | admin, itdesk | Counters, To collect / Collected / Eligible tabs, collect and undo |
| `draw.html` | admin | Counters, entry pool, full-screen prize wheel ceremony (lands on the server-drawn Guest ID), confirm, history; administrators: Redo the spin for guests |
| `winners.html` | admin | Announce a prize (two-step), seen status, withdraw |
| `ranks.html` | admin | Count per rank, thresholds, attendance per year, ranked guests |
| `registrations.html` | admin, reception | Status tabs, search, type filter, applications table |
| `registration-detail.html` | admin, reception | Application details, family members, approve and reject dialogs |
| `guests.html` | admin, reception | Search and filters, guests table, add-guest dialog |
| `guest-detail.html` | admin, reception | Stats, edit form, attendance and rank, awards, family, reset password, deactivate, delete |
| `programme.html` | admin | Activities table, bilingual editor, missing-Arabic flag |
| `announcements.html` | admin | Announcement cards, bilingual editor, published/draft |
| `gallery-photos.html` | admin | Photo library: filters, bulk assign/unassign album, set category, bulk upload |
| `gallery-photo-editor.html` | admin | Create a photo (no `?id=`) or edit one (`?id=P-0001`); a photo whose category was deleted opens in the "needs a new category" state |
| `gallery-albums.html` | admin | Album cards, the Unassigned bucket, create/edit/delete |
| `gallery-categories.html` | admin | Category list, create/edit/delete |
| `photo-approval.html` | admin | Guest photo moderation: approve, reject with reason, delete |
| `team.html` | admin | Staff accounts, roles, set password, deactivate |
| `activity.html` | admin | Activity log with action filter |
| `settings.html` | admin | Event details, contact, university email domains |

---

## Products, collections and categories in this project

The original system is an event system, not a shop. It has no products or orders. The catalogue concepts map onto the **gallery library**:

| Generic concept | In KU National Day | Pages |
|---|---|---|
| **Product** | Gallery photo | `gallery-photos.html`, `gallery-photo-editor.html` |
| **Collection** | Album (e.g. *National Day 2025*, *Lumière — light show*) | `gallery-albums.html` |
| **Category** | Gallery category (e.g. *Ceremony*, *Heritage*) | `gallery-categories.html` |
| Assign / unassign | Add photos to an album, or remove them from it | Bulk bar on `gallery-photos.html`, Album field in the editor |

Guest categories (student, visitor, graduate, staff) and activity categories are fixed lists, not managed entities.

## Business rules the structure is built around

**A. Deleting an album (collection)** deletes the album only. Its photos are kept, their album becomes `null`, and they show up in the **Unassigned** bucket. No other album is chosen for them. See the delete dialog on `gallery-albums.html`.

**B. Deleting a category** deletes the category only. Its photos are kept with `category = null`.
- **New photo:** Category is required.
- **Editing a photo that has a category:** Category stays required.
- **Editing a photo whose category was deleted:** a warning names the deleted category, the field is empty with no fallback, and the admin chooses a new one. The photo can still be saved without one.

**C. Relationships:** deleting an entity never silently deletes related records. Every delete dialog lists what is **deleted** and what is **kept**.

**Other rules carried over from the original system**
- **Guest IDs:** permanent and sequential from G-1001, and **never reused**: the highest ID ever issued is remembered, so deleting a guest never frees their ID. Family members (registered online or at the Reception walk-in form, up to 12) get their own IDs but sign in through the account holder's account (a family member's ID can't sign in on its own; an inactive account can't sign in, and a guest who is deactivated is signed out). An inactive account holder only stops the family signing in: check-in, game results and awards follow each family member's own active setting, so staff deactivate family members one by one if needed.
- **Deleting a guest:** only a guest with nothing recorded (no check-ins, results, attendance years, awards, prizes, draws, photos, consents, approved application or children) can be deleted. Otherwise the dialog lists what is recorded and the guest can only be **deactivated**.
- **Returning guests:** before a Guest ID is created (online approval, walk-in, Add guest), guests with the same email or mobile number (last 8 digits) are shown. Approving an application from an existing guest keeps their Guest ID (and their children's IDs when the names match); a new ID is created only when staff choose "A different person".
- **Online applications:** need admin approval. Approving one creates every Guest ID at once. Every type (student, visitor, graduate, staff) can register their family (up to 12 children).
- **Passwords:** every issued password (reset, walk-in, Add guest) is saved as a hash only and must be changed at the next sign-in. Registration requires 8+ characters with a letter and a digit, and students and staff use a university email from the domains in Event settings (default `ku.edu.bh`; subdomains such as `student.ku.edu.bh` count).
- **Staff roles:** two roles. **Administrator:** everything. **IT Desk:** every section except **Event content** (Programme, Announcements) and **System** (Staff accounts, Activity log, Event settings), with full control there, including running and confirming grand prize draws and setting rank thresholds; both roles start on the Dashboard. The former **Reception** role was retired (December 2026): saved Reception accounts become IT Desk accounts when the test database loads. **IT Desk results** and **Awards** are switched off for now (`SECTIONS_OFF` in `js/admin/db.js`; remove an id there to bring a section back). Roles, pages and allowed saves are **one list** in `js/admin/db.js` ("Staff permissions"): the menu shows only the role's pages, a page opened by its address goes back to the role's home page (logged), and **every save in the test database checks the role** (refused saves are logged). The dashboard, ceremony and ranks, content, gallery, staff accounts, the activity log and settings stay with administrators. Staff accounts: only administrators manage them; nobody can change their own role or deactivate themselves, and the last active administrator can't be removed. A role change or deactivation counts at once: the role is read again on every page load and every save, an open page reloads when its staff member's record changes, a deactivated account is sent to the sign-in page, and an older open page can't put back an earlier staff table when it saves. **Phase 1 limits:** these checks run in the browser (a person with the developer tools can get past them), staff sign-in checks the username but no password, and a staff page opened without signing in works as the Event Administrator so everything can be tested. Phase 2: the server checks the same list on every request.
- **Content-Security-Policy:** every page has a `<meta http-equiv="Content-Security-Policy">` line in its `<head>`: only the site's own script files run (no injected or inline code, no `eval`), fonts come only from Google Fonts, images only from the site or `data:`/`blob:` (photo previews), and forms and data requests stay on the site. It backs up the text escaping (`K.esc`) wherever guest-typed text is shown. Inline `style="…"` attributes are still allowed. A new page must copy the line, and a new outside service (maps, analytics) must be added to it. VS Code Live Server's auto-reload script is blocked, so press F5 after saving. Phase 2: the server sends the same policy as an HTTP header, with HSTS and `frame-ancestors 'none'` (a `<meta>` tag can't set those).
- **Game results:** game tickets are physical, so the IT Desk counts a guest's tickets and enters their **totals** (games played and games won) for the year; saving again corrects them. The desk sends the totals it showed, and the save is refused if another desk changed them in the meantime, so desks never overwrite each other unseen. Games won can't be more than games played. Only guests checked in this year can get results, and a guest can play at most the year's **maximum games** (default **6**); the IT Desk refuses more.
- **Award:** given when a guest has won at least the year's **wins needed** (default **4**, out of at most 6 games). Both numbers are set per event year in **Event settings → Games & awards** (administrators only); changing them never deletes recorded results or collected awards. A guest collects one award at most, and only while active. Only an admin can change results or undo a collection after the award is collected. A family member's award pop-up is shown to the account holder, with the family member's name and Guest ID. The guest's award pop-up is sent once results qualify and withdrawn if they stop qualifying, both when results are recorded and when the game limits change (a pop-up the guest has already opened stays).
- **Grand prize draw:** the entry pool is every **adult guest checked in this year** who hasn't been drawn this year, including a guest deactivated after check-in (family members get awards but are not in the draw). A deactivated guest can also be announced for a prize on the Winners page. Picks a random winner. A drawn ID is not drawn again, unless an administrator uses **Redo the spin for guests** (there is no Cancel button any more): the chosen guests — winners, a draw waiting for a decision (an absent winner), or old cancelled draws — go back into the pool; a winner loses the win, its "Grand prize" and congratulations message. Draw numbers keep counting up. IT Desk staff can't redo. A draw still waiting for a decision blocks new draws. The winner's pop-up is sent only when the draw is confirmed.
- **Pop-ups (notices):** kept per guest, type and event year, so a guest can be congratulated again in a later year.
- **Ranks:** come from the number of National Days attended: years added by an administrator plus every year with a check-in record (one source for the Ranks page, Reception and Guest detail). A past year with a check-in record can't be removed. Default thresholds are Silver 1, Gold 2, Platinum 3, Crystal 5.
- **Guest photos:** private until an admin approves them. The public gallery never shows who shared a photo.
- **Activity log:** every change is recorded.
- **Event years:** each National Day is one event year. Exactly one year is **active** and receives new registrations, check-ins, game results, awards, draws and winners. The gallery does **not** follow the active year: albums and admin photos from every year always show, and guest photos can be reviewed at any time (each keeps its year as a label). The public **Guest photos** album shows approved guest photos from **every year, the active one included**, as soon as staff approve them. They are **view only**: no download, right-click save, dragging or long-press menu (sharers are never shown). Guests always see their own photos in My submissions. Activating another year (admins only, with confirmation) makes the old one inactive in one step; it never deletes or changes any year's records. Past years can be viewed read-only (Event settings → View records). Guest IDs are permanent: a guest's per-year records (check-in, results, award) are kept per year under the same Guest ID.
- **Photo consent:** every guest upload first shows the consent (published in the system, seen by others, may be shared on the university's social media, permission needed from people shown / parents of children). The box is never pre-ticked; closing or cancelling sends nothing. Each upload saves a consent record (Guest ID, agreed, time, consent version, event year) and every photo carries that consent's ID; a photo without the uploader's own agreed consent is refused.

### Problems from the audit of the original, fixed in this structure
- Check-in is per year ("Check in for 2026"), so returning guests can check in again.
- Phone is optional when guests or admins edit details (it was required, which blocked children and some students).
- The admin "Add guest" dialog has a category selector.
- The "forgot password" text points to an administrator, who is the only role that can reset passwords.

---

## Event map
The Event Map page (`pages/public/map.html`) shows the interactive map of the event strip (102 × 19 m): 41 places — 11 food booths, 11 coffee shops, 7 carnival booths, 7 business booths, the Photobooth, the Pearl Booth, the Museum, Live Graffiti and the Stage. Visitors can search, open the directory, filter by category, switch between 3D and Plan, zoom and rotate, and get approximate walking directions between any two places. It follows the site's language: in Arabic the text is Arabic and the panels are right-to-left; the map itself is never mirrored, so the strip keeps its real left and right.

- **No data leaves the page:** no outside connections, no tracking, no location, nothing stored. Places are shown as text, never as HTML; links in a place's details must be `http`/`https`.
- `js/map/event-map.mjs` — the map (built file; don't edit it by hand). It draws inside its own shadow root, so its styles and the site's never mix. It runs under the site's strict security policy (a module file, no inline script).
- `js/map/map-page.mjs` — starts the map on the page in the current language and starts it again when the language changes.
- `tools/event-map/` — the map's source, as delivered, plus the site's additions (never served on the web):
  - `src/event-data.json` — every place: `id`, `name` (as the vendor spells it), optional `nameAr`, category, row, position and size in metres; the 8 categories with their colours and Arabic names (`nameAr`); the entrance.
  - `src/strings.js` — the map's interface text in English and Arabic (added for this site).
  - `src/map.js`, `src/styles.css` — changed only to use those texts and switch panels right-to-left; `geometry.js`, `renderer.js`, `navigation.js` and `icons.js` are unchanged.
  - `build.py` — rebuilds the map; `tests/routes.mjs` — checks all 41 places and every route between them; `README.md`, `ku-map-guide.md`, `verification.md` — the map maker's guides.

**To change a booth** (a new vendor name, an Arabic name, a moved booth): edit `tools/event-map/src/event-data.json` (keep each `id` the same), then run:
```powershell
python tools/event-map/build.py
```
```powershell
node tools/event-map/tests/routes.mjs
```
The first rebuilds `js/map/event-map.mjs`; the second must report 41 locations and 1,640 routes. Brand names stay as the vendor spells them; give `nameAr` only to places with a real Arabic name. Optional details per place: `description`, `menu`, `prices`, `phone`, `hours`, `schedule`, `website`, `instagram` (see `tools/event-map/ku-map-guide.md`).

## Design

- **Identity:** "Kingdom Post" (بريد المملكة), from the official National Day 2026 theme document: deep maroon `#6A1A1F` ink on speckled stamp paper (`#FAF5EC` / cream `#F4ECDC`), sand `#B9A27F`, and a little gold `#E3A83A`. Recurring motifs: the tilted stamp with a thick and a thin rounded rule (home hero, with the "عيد المملكة" wordmark), perforated stamp edges (guest pass, grand prize card), and the diagonal maroon/sand airmail stripe (header, footer, title bands, dialogs, staff sidebar edge). All of it lives in `css/theme-national-day.css`, which every page links after `css/main.css`; `tokens.css` keeps the older base values underneath.
- **Fonts:** *Alexandria* (Google Fonts) for both scripts: ExtraBold (800) for headlines as in the theme, Bold for buttons, Regular for body text.
- **Theme artwork** (`assets/images/`): `eid-almamlaka-wordmark.webp`, `ku-stamp.webp` (sign-in side panel) and `isa-al-kabeer-2026.webp` (footer), exported from the theme document.
- **Light by default, dark on request:** every page starts light (`<html data-theme="light">`), whatever the device's setting. The moon button beside the language button (public header, guest header, staff top bar, staff sign-in) switches to the dark theme and back (sun icon while dark); the choice is remembered in this browser (`kund-theme`) and applied before the page is drawn (`js/i18n/i18n.js`). The dark colours are in the CSS under `:root[data-theme="dark"]`. The event map follows it too (its dark colours are in `js/map/map-page.mjs`).
- **Event map colours** match the site: the `theme` block and category colours in `tools/event-map/src/event-data.json` (sand ground, ivory panels, maroon accent, sea-blue route); the map uses the site's fonts. Rebuild after changing them (see *Event map*).
- **Fully bilingual (English / Arabic):** the **العربية / English** button translates every page and flips the layout to right-to-left. The choice is remembered and applied before the page draws, so English never flashes. See *Arabic translation* below.
- **Responsive:** the staff sidebar and public menu become drawers, guests get a bottom tab bar on phones, and wide tables scroll inside their cards.

## Arabic translation

| File | Role |
|---|---|
| `js/i18n/ar.js` | The dictionary. Each key is the English text exactly as written in the HTML, and its value is the Arabic (gettext style) |
| `js/i18n/i18n.js` | The engine. It is loaded in `<head>` (not deferred) on every page, before the other scripts |

**What gets translated:** text and the attributes `placeholder`, `aria-label`, `title`, `alt`, `label`, `data-preview` and text-input `value`. A MutationObserver also translates anything added later, such as shared components, toasts, and text that page scripts change. Switching back restores the original English exactly.

**What never gets translated:** Guest IDs, emails, phone numbers and codes. Mark such elements with `.code-tag`, `.mono`, `.ltr` or `translate="no"`.

**Subtitles in the other language:** an Arabic subtitle under an English title carries `data-en="English title"`. When the page is in Arabic, it shows the English instead.

**When you add or change text:** add the same English string as a key in `ar.js`. If a string has no entry, it stays in English, so a missing key is easy to spot.

## Browser stand-in database (until Phase 2 Stage 3)
The staff pages still save to a **stand-in database in the browser** (`js/admin/db.js`, localStorage `kund-db`) until Stage 3 connects them to MySQL. **Since Phase 2 Stage 1 it holds no sample data:** every table starts empty, and data saved in a browser during Phase 1 is discarded automatically.
- `js/admin/db.js` — the stand-in database (empty; one active event year); records every action in the activity log.
- `js/admin/kit.js` — small helpers shared by the page scripts.
- `js/admin/staff-session.js` — staff sign-in through the server (see *Sign-in and the API* below); role-based menu and page access, live menu badges. Not signed in → the sign-in page.
- `js/admin/pages/*.js` — one script per staff page.
- `js/session.js` — guest sign-in, sign-out and password change through the server (see *Sign-in and the API* below).
- `js/pages/photos.js` — My photos: consent dialog, then the photos go to Photo approval (placeholder pictures; no image files are kept in Phase 1).
- **Event years in the stand-in database:** data version 3 (`events`, `participation`, `consents`, and a `year` on registrations, draws and winners; guest photos keep their year only as a label).
Changes stay in the browser that made them. Phase 2 replaces `db.js` with calls to the PHP API; the page scripts and the rules they enforce stay.

## Phase 2: database and server

**Decisions:** MySQL/MariaDB with PHP. Programme activities and announcements are shared across years. A winner's prize is free text. Two staff roles: Administrator and IT Desk.

### Installing the database (once)
1. Start MySQL (XAMPP Control Panel → MySQL → **Start**).
2. In a terminal in this folder, run:
   ```powershell
   php server/install.php
   ```
3. It creates `.env` from `.env.example` (edit it if your MySQL user or password differ), creates the database **`ku_national_day`**, its tables, the first active event year and the default settings, and asks you for the **first administrator's** name, username and password (the password is hidden as you type; only its hash is stored).

The installer **only installs into a new or empty database**: if `ku_national_day` already has tables, or `DB_NAME` names a system database or another project's (`mysql`, `phpmyadmin`, `test`, `game_database` …), it stops without changing anything. `.env` is private and never committed.

- `database/schema.sql` — every table, with its keys, links (foreign keys), unique rules and checks. Notes at the top list the rules it enforces (permanent Guest IDs from G-1001 that are never reused, one participation row per guest per year, exactly one active year, no deleting a guest who has history, consent required for guest photos).
- `server/config.php` — reads `.env` (real environment variables win, for hosting).
- `server/install.php` — the installer above (terminal only; the web server blocks `/server/`).

### Sign-in and the API (Stage 2)
The pages talk to a small JSON API at `/api/…` (`js/api.js`). Each file in `server/api/` is one request; the shared code is in `server/lib/`.

| Request | What it does |
|---|---|
| `GET /api/session` | Who is signed in (staff, guest), the active year, and the CSRF token |
| `POST /api/staff/login` · `/api/staff/logout` | Staff sign-in / sign-out |
| `POST /api/guest/login` · `/api/guest/logout` | Guest sign-in / sign-out |
| `POST /api/guest/password` | The guest changes their password (also the required change after a reset) |
| `GET /api/staff/list` · `POST /api/staff/save` · `POST /api/staff/password` | Team: staff accounts (administrators) |
| `GET /api/settings/get` · `POST /api/settings/save` | Event settings and the active year's game limits (administrators) |
| `POST /api/years/add` · `POST /api/years/activate` | Event years; activating switches the one active year in a transaction (administrators) |
| `GET /api/activity/list?action=…` | Activity log, newest first, optionally one action (administrators) |
| `GET /api/registrations/form` · `POST /api/registrations/submit` | Public registration form: university email domains; save an application as pending (no sign-in) |
| `GET /api/registrations/list?year=` · `GET /api/registrations/get?id=R-…` | Applications of one event year; one application with returning-guest matches (People) |
| `POST /api/registrations/approve` · `/reject` | Approve (creates or keeps Guest IDs, one transaction) or reject with a reason (People) |
| `GET /api/guests/list?year=` · `GET /api/guests/get?id=G-…&year=` | Guests with one year's check-in and results; one guest's record (People) |
| `POST /api/guests/add` · `/save` · `/password` · `/attendance` · `/active` · `/delete` | Add a guest, edit, reset password, attendance years, (de)activate, delete (People) |
| `GET /api/draws/state?year=` · `POST /api/draws/draw` · `POST /api/draws/decide` · `POST /api/draws/redo` | Grand prize draw: history, entry pool; the server picks and records each winner; confirm; redo the spin for chosen guests (administrators only) |
| `GET /api/winners/list?year=` · `POST /api/winners/announce` · `/withdraw` | Prize winners: check then announce (two steps), withdraw (Ceremony) |
| `GET /api/ranks/get` · `POST /api/ranks/thresholds` | Ranks & attendance and the rank thresholds (Ceremony) |
| `GET /api/reception/find?q=` · `/recent` · `POST /api/reception/checkin` · `/walkin` | Reception desk: find a guest, check in for the active year, register a walk-in with family, recent guests (Event desks) |
| `GET /api/gallery/library` · `POST /api/photos/upload` · `/save` · `/bulk` · `/delete` | Gallery library: official photos, upload (files), edit or replace, organise many at once, delete (Gallery) |
| `POST /api/albums/save` · `/delete` · `POST /api/categories/save` · `/delete` | Albums and categories; deleting keeps the photos (Gallery) |
| `GET /api/guest-photos/list` · `POST /api/guest-photos/review` · `/delete` | Guest photo approval (Gallery) |
| `GET /api/my-photos/list` · `POST /api/my-photos/upload` · `/withdraw` | My photos: a guest shares photos with the photo consent, withdraws a waiting one (guests) |
| `GET /api/gallery/public` · `GET /api/gallery/album?id=` | Public Gallery and album pages (no sign-in) |
| `GET /api/media/photo?id=` · `/api/media/guest?id=` (`&size=t`) | The pictures themselves; each request checks who may see that picture |
| `GET /api/activities/list` · `POST /api/activities/save` · `/visible` · `/delete` | Programme activities (Event content, administrators) |
| `GET /api/announcements/list` · `POST /api/announcements/save` · `/publish` · `/delete` | Announcements (Event content, administrators) |
| `GET /api/content/public` | Public programme (visible activities) and the latest published announcements (no sign-in) |
| `GET /api/me/home` · `POST /api/me/contact` | The signed-in guest's pass, rank, attendance, family and prizes; their own mobile and email |
| `GET /api/notices/list` · `POST /api/notices/seen` | Congratulations pop-ups (grand prize, award) for the guest and their family |
| `GET /api/dashboard/summary?year=` | Staff Dashboard figures for one event year (Overview) |

- **Staff sign-in:** username + password, checked against the Argon2id hash. **5 wrong passwords lock the account for 1 minute.** Unknown usernames get the same message and the same lock, so the replies never reveal which usernames exist. Inactive accounts are refused.
- **Guest sign-in:** Guest ID (`G-1001`, `g1001`, `1001`), email or mobile number (plain digits: up to 7 = Guest ID, 8 or more = mobile) + password; **every password is checked**. 5 wrong passwords lock that account for **30 seconds**, whichever identifier is used. Every password field (guest and staff sign-in, registration, profile, staff accounts) has an eye button to show or hide what was typed (`js/ui.js`). Family members sign in through the account holder; inactive accounts are refused. After a reset the guest must choose a new password before using the other guest pages.
- **Sessions:** a cookie scripts can't read (HttpOnly), never sent by other sites (SameSite=Strict), Secure over HTTPS, a new session ID at every sign-in and sign-out. Staff are signed out after 2 hours idle (12 hours at most), guests after 12 hours idle. Session files are in `storage/sessions` (not committed, blocked from the web).
- **Forged requests (CSRF):** every POST must come from this site and carry the session's token (`X-CSRF-Token`) as JSON.
- **Who is signed in** is read again from the database on every request, so deactivating an account or changing a role counts at once. Pages keep a copy in the browser so they open quickly, and the server confirms it on every page load.
- **Roles on the server:** `server/lib/permissions.php` (the same list as the staff menu): Administrator = everything, IT Desk = every section except Event content and System; sections turned off (IT Desk results, Awards) are refused for everyone. Stage 3 uses it for every saving request.
- **Activity log:** every sign-in, refusal, lock, sign-out and password change is a row in `audit_log` (who, what, the time, the IP address; never a password).
- **Security headers** on every page and reply: Content-Security-Policy (with `frame-ancestors 'self'`, so no other site can show these pages in a frame), `X-Frame-Options: SAMEORIGIN`, `X-Content-Type-Options`, `Referrer-Policy`, `Permissions-Policy`, and HSTS over HTTPS.
- **Strict SQL mode** on every connection, prepared statements only, and transactions for anything that changes more than one row.

### Stages
- **Stage 1 (done):** all Phase 1 sample data removed (pages, scripts, Arabic text, the Reset test data card, the test pop-up code); database schema and installer.
- **Stage 2 (done):** server foundation — database connection, JSON API, sessions and request tokens, security headers, the role list checked on every request, staff sign-in with real passwords and a 1-minute lock after 5 failures, guest sign-in, audit log.
- **Stage 3:** each section connected to the API, area by area. **3a System (done):** Team, Event settings and event years, Activity log. A new staff password signs that person out everywhere. Until Stage 4, staff pages copy the server's active year and game limits into the browser stand-in (`DB.mirrorServer`), so pages not connected yet show the same values.
  **3b People (done):** the public registration form, Registrations (list, review, approve, reject), Guests (list, add) and the guest record (edit, reset password, attendance years, deactivate, delete) — `server/lib/people.php`, `server/api/registrations/*`, `server/api/guests/*`. Rules the server enforces:
  - Applications: student and staff sign in with a university email (Event settings domains, subdomains allowed); visitors and graduates with a mobile number; up to 12 family members; one waiting application per email or mobile number; at most 20 applications per 10 minutes from one connection; the hidden bot trap saves nothing. Only the password's Argon2id hash is stored.
  - Approving creates every Guest ID in one transaction. A returning guest (same email or mobile number) must be chosen as "the same person" (keeps their Guest ID and own password; family members with the same name keep theirs) or "a different person" (new Guest ID). One guest per email address.
  - Guests: Guest IDs are permanent and never reused; a guest can be deleted while nothing else is recorded for them (game results, check-ins in earlier years, attendance years, prizes, draws, photos, consents, family members, messages) — this year's check-in made by registering is deleted with them, and an online application stays on record without its link; this year's check-in can be undone until results or an award are recorded; a past year with a check-in can't be removed. Records of a past event year are read-only.
  - A staff password reset (or the guest's own change on another device) signs that guest out everywhere. The menu's waiting-applications badge comes from the server.
  **3c Ceremony & ranks (done):** the grand prize draw, Winners and Ranks & attendance — `server/lib/ceremony.php`, `server/api/draws/*`, `server/api/winners/*`, `server/api/ranks/*`. Rules the server enforces:
  - The **server picks each winner** (`random_int`) from the entry pool — account holders checked in for the active year and not drawn this year (family members never; a guest deactivated after check-in stays in) — and records it at once as waiting for a decision. Only one draw waits at a time (another desk gets the same one); draws are made one at a time.
  - Confirming announces "Grand prize" to the winner and creates their congratulations message, in one transaction; cancelling (kept in the API for older pages) announces nothing. Either way that Guest ID is not drawn again that year, unless an administrator redoes the spin for them (`draws/redo`, area `draws.redo`): their draw is removed with any prize and message it created, recorded in the activity log, and the next draw number still counts up (`draw_numbers` setting).
  - Winners: a free-text prize; the same prize can't be announced twice to one guest in a year; withdrawing removes it (and its message) but keeps the draw history. Rank thresholds are whole numbers 1–100, each higher than the one before. Past event years are read-only.
  - The wheel (`js/pages/draw-wheel.js`) still only animates: it waits for the server's pick, then lands on it.
  **Reception desk (done):** find, check in, walk-ins, password reset, recent guests — `server/lib/reception.php`, `server/api/reception/*`. Rules the server enforces:
  - Search returns every match (up to 9) and staff choose; a Guest ID or exact email finds one guest, digits with no such Guest ID search mobile numbers, `%` and `_` are plain text.
  - A check-in is for the active year, only for active guests (family members follow their own status). A second desk checking in the same guest is told "already checked in" with the time and who did it; nothing changes. A check-in counts as a National Day attended (rank starts at Silver) and puts an account holder in the grand prize draw. **Registering counts as attending:** approving an online application, adding a guest on the Guests page and registering a walk-in all check everyone in for the active year straight away (there is no "Check in now" switch any more); the Reception check-in is for returning guests from earlier years.
  - A walk-in and their family members (up to 12, own Guest IDs, no password) are created — and checked in — together or not at all; a temporary password is shown once. The same mobile number asks first; an email already used is refused.
  - Password reset at the desk: generate one, or type one (8+ characters with a letter and a digit); the guest is signed out on every device.
  - **Not connected yet (still the browser stand-in):** the Dashboard and the IT Desk (switched off).
  **3d Gallery (done):** Gallery photos and the photo editor, Albums, Categories, Guest photo approval, My photos (guests), the public Gallery and album pages and the home page preview — `server/lib/gallery.php`, `server/api/{gallery,photos,albums,categories,guest-photos,my-photos,media}/*`. Rules the server enforces:
  - **Uploads:** JPG, PNG or WebP only, up to 4 MB each (20 per staff upload, 10 per guest upload), 40 megapixels at most. The real type is checked from the file's contents, never its name. Every image is **re-saved by the server**: turned upright, at most 2000 px, plus a 480 px thumbnail — re-saving removes everything hidden in the file (**GPS location**, camera details). One refused file stops the whole upload and says which one; nothing is half-saved.
  - **Files** are stored under `storage/uploads/photos` and `storage/uploads/guest` with random names; the folder is never served directly. Pictures go through `/api/media/…`: official photos in an album are public, unassigned ones are for staff; a guest photo is public only once approved **and** its year is no longer the active one — before that only its sharer and staff see it. The public never sees who shared a guest photo.
  - **Consent:** a guest upload must say the consent was agreed and carry the current consent version; the consent record and every photo (pointing to it) are saved together. Withdrawing or deleting a photo keeps the consent record (the proof of agreement), so that guest can no longer be deleted — deactivate instead.
  - Deleting an album leaves its photos unassigned; deleting a category leaves its photos without one but remembers the name (the photo editor asks for a new one; nothing is assigned automatically). Album and category names are unique (any letter case).
  - **PHP needs the `gd` and `fileinfo` extensions** (in `php.ini`: `extension=gd`, `extension=fileinfo`; `tools/php-server.js` switches them on for the development server). Upload size: `upload_max_filesize = 4M`, `post_max_size = 8M` (set for the development server; set the same on the host).
  **3e Content and the public/guest pages (done):** Programme and Announcements (administrators), the public programme and the home page's programme and announcements, My pass, Rewards and Profile, the congratulations pop-ups and the Dashboard — `server/lib/content.php`, `server/api/{activities,announcements,content,me,notices,dashboard}/*`, `js/pages/content.js`, `js/pages/me.js`, `js/notices.js`.
  - Programme: an activity of 3 hours or more is an "all evening" attraction; stage items are marked past / now / upcoming by Bahrain time and refresh every minute. Hidden activities and draft announcements are never public. Titles show in the page's language with the other language underneath.
  - Guests see only their own data: pass, rank (from the National Days attended and the rank thresholds), attendance history, family, confirmed grand prizes; they can change their own mobile number and email (one guest per email), not their name.
  - Congratulations pop-ups come from the server: confirming a grand prize draw creates one. The guest's page checks on load and every 30 seconds; closing it marks it seen (and the Winners page shows the prize as seen). Family members' award messages are shown to the account holder.
  - The game limits shown on public pages come from the server session. The Activity log now shows only the server's log.
  **Stage 4 (done):** the browser stand-ins are gone: `js/admin/db.js` and `js/pages/rewards.js` were deleted; staff pages load `js/admin/access.js` (permission list, switched-off sections, event year being viewed, from the server). IT Desk results and Awards stay switched off with their code kept; they need a server part before they can be turned back on.
- **Stage 3 (as planned):** each section connected to the API (People, Ceremony, Gallery and photos, Content, System, public and guest pages), with transactions for multi-step saves.
- **Stage 4:** remove the browser stand-ins (`js/admin/db.js`, test sign-ins, `js/pages/draw-service.js`, localStorage storage).
- **Stage 5:** full testing by role, language, screen size, transactions, concurrency and security.

### Earlier notes for the server
2. Replace the sample content with real data. Wire up the forms, staff and guest sessions, and role checks.
3. Handle image upload and resizing.
4. Translate data from the database, such as activities and announcements, which have their own Arabic fields. Add server-side validation and the activity log.
5. Add tests for the business rules above.
6. **Event years on the server:** an `event_years` table (one active year, switched inside a transaction), `participation` (guest_id + year, UNIQUE, foreign key to guests), and `year` on registrations, draws and winners (on guest photos only as a label; the public Guest photos album leaves out the active year's photos). Every write checks the active year and admin role on the server, not just in the page.
7. **Photo consent on the server:** a `photo_consents` table (guest_id, agreed, agreed_at, consent_version, year). The upload API refuses any request without a valid consent ID for that guest, so it can't be skipped by calling the API directly.
