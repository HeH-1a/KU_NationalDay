# Kingdom University National Day event map

The directory contains 41 destinations across a 102 × 19 m site. It runs in the browser and can be hosted with an existing event website. All code, styling, icons and model geometry are bundled. There are no runtime packages, API keys, analytics, accounts, paid services or external asset requests.

## Embed the standalone map

Copy `dist/ku-national-day-2026-map.html` to the same public folder as your event page. Paste this iframe where the map belongs. Adjust the relative URL if you put the file in a different folder.

```html
<iframe
  src="./ku-national-day-2026-map.html"
  title="Kingdom University National Day interactive event map"
  width="100%"
  height="650"
  style="display:block;border:0"
  loading="lazy"
  allowfullscreen>
</iframe>
```

A 650 px height leaves room for search, the model and the mobile details sheet. The component follows the parent container when it resizes. A local copy of the standalone HTML also opens directly in a browser. The preview hosted for review is private. Visitors who open the standalone file on your event website use your website's own access settings.

## Use the JavaScript component

Copy `dist/map-component.mjs` to your application and import it as an ES module. Serve module examples through HTTP or HTTPS. The host element needs a defined height. The component lives in a shadow root and scopes its styles to that root.

```html
<div id="event-map" style="width:100%;height:650px"></div>
<script type="module">
  import { createNationalDayMap, eventData } from './map-component.mjs';
  const map = createNationalDayMap(document.getElementById('event-map'), {
    data: eventData
  });
  // Example application actions:
  // map.selectDestination('EXP-02');
  // map.filterCategory('coffee');        // null restores all locations
  // map.setView('plan');                 // '3d' restores the angled model
  // map.resetView();
  // map.clearRoute();
  // map.resize();                        // resize is also automatic
  // map.updateData(editedDataset);
  // map.unmount();                       // use when the host view is removed
</script>
```

Use `force2D: true` to start and stay in the lightweight plan. Use `reducedMotion: true` to skip camera transitions. The user's system reduced-motion setting also applies.

## Edit the map

Edit **src/event-data.json** and run `python3 build.py` from the project folder. The builder uses only the Python standard library. It regenerates both standalone HTML files and the embeddable module. Upload the rebuilt HTML or module to your website.

| To change | Edit |
|---|---|
| Vendor or attraction name | Find its stable `id` under `destinations` and change `name`. Search, directory, map label, route selector and details use the same record. |
| Category colour | Change `categories.<key>.color` to a six-digit hex colour. The category legend and blocks update together. |
| Lower-row food colour or Stage apron | Change `theme.lowerFood` or `theme.stageArea`. `colorOverride` can contain a theme key or six-digit hex. |
| Booth location | Change the centre point in `position.x` and `position.z`. X increases from left to right. Z increases from the upper row toward the lower row. |
| Booth footprint and height | Change `dimensions.width` along X, `depth` along Z and `height` along Y, all in metres. `rotation` is in degrees in the X–Z plane. |
| Route arrival | Set `approach` to north, south, east or west in **plan coordinates**. North means decreasing Z. The point follows the footprint. To supply a verified point instead, add `"navigationPoint": {"x": 50, "z": 7}` with your measured coordinates. |
| Stage zone | Edit the nested `activityArea` on ATR-03. Its block and apron share a destination and information card. When relocating the whole zone, move both positions. |
| Optional information | Add `description`, `logo`, `website`, `instagram`, `menu`, `prices`, `phone`, `hours` or `schedule` to a record. The logo accepts a web or relative URL. Website and Instagram links accept HTTP(S) URLs. Other optional fields are text. Unset fields are omitted. |
| Campus context | Edit `src/geometry.js` for roads, neutral massing, trees and site walls. These elements are separate from the vendor inventory. |

The dataset's eight category keys are `food`, `coffee`, `carnival`, `business`, `experience`, `museum`, `graffiti` and `stage`. Keep IDs stable when renaming. Change data in a running app by passing a complete edited copy to `map.updateData(data)`. `map.getData()` returns an independent copy. Rebuilding makes the change permanent for visitors.

## Visitor controls

- Select a block, search by vendor or category, or open Directory. A card identifies the name, category, plan row and ID.
- Choose **Get directions**. Select a starting location from the list, or choose **Choose on map** and tap a booth or a clear point on the central road. **Clear route** removes the path.
- Drag to pan. Scroll or pinch to zoom. Rotate with two fingers, Shift-drag, right-drag or the rotate control. **Reset view** restores the full model.
- Toggle **3D** or **Plan**. Category filters reduce the prominence of other blocks. The mobile legend expands below the map.
- Tab through controls and directory results. Within search, Down moves into the results and Enter selects the first result. On a focused map, arrow keys pan and plus/minus zoom. Escape dismisses the active panel.

## Source and verification

| File | Purpose |
|---|---|
| src/event-data.json | Canonical theme, site dimensions and 41 destination records |
| src/geometry.js | Metre-scale mesh construction and site context |
| src/renderer.js | Orthographic projection, WebGL, software rendering and triangle picking |
| src/navigation.js | Graph construction, obstacle clearance and Dijkstra routing |
| src/map.js | Mounting API, controls, search, cards, route state and gestures |
| src/styles.css, src/icons.js | Scoped interface styles and local line icons |
| tests/routes.mjs | Inventory, endpoint, distance and collision checks for every distinct ordered pair |
| tests/browser.html | Browser interaction, responsive layout, iframe and component lifecycle tests |
| verification.md | Reference decisions, measurement assumptions and compatibility limits |

Run `node tests/routes.mjs` to check the graph after moving a booth. For browser checks, build the project, run `python3 -m http.server 8000` from its root and open `http://localhost:8000/tests/browser.html`. The tests exercise a disposable map instance at each requested width.
