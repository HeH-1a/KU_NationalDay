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

---

# Map verification and field notes

## Inventory and reference decisions

The final coloured plan determines the 41 destinations. The model contains 19 upper-row blocks, 19 lower-row blocks and three central attractions. The Stage block and its pale blue activity area open the same card.

| Upper row | Lower row | Central road |
|---|---|---|
| 7 food booths | 4 elongated food booths | Live Graffiti |
| 11 coffee shops | 7 carnival units | Museum |
| Photobooth | 7 business booths | Stage and activity area |
| | Pearl Booth | |

The older isometric illustration shows fewer green units. The final plan shows seven, with the first unit unlabelled. Its public name is **Carnival Games**. Carnival Booth 1–6 are directory identifiers. **VelvetB Blooms** follows the supplied inventory. Vendor spellings, including punctuation, are editable in the JSON dataset.

## Model measurements

The overall length is 102 m. The upper strip, road and lower strip measure 6, 7 and 6 m. These dimensions come from the technical plan. Individual booth positions and widths were estimated from the coloured plan's pixel boundaries using a horizontal reference span of approximately 1,900 pixels. Transverse positions were normalised within the local strip to account for the slight slope of the source kerbs. The technical cross-section and the graphic proportions in the coloured plan do not match exactly.

Category colours are sampled from the flat interiors of the coloured blocks. The pale Stage area and the two food shades are separate material variants. The 3D faces use neutral shading. Extrusion heights, curb heights, tree forms, building depths and roof heights are illustrative. The two planted courts, divided boundary, lower tree strip, two upper buildings and upper-right turning road follow the visible context. Cropped or indistinct edges are simplified.

## Walking directions

A metre-based graph connects booth approaches to three pedestrian lanes inside the central road. Dijkstra's algorithm minimises distance along the defined graph. Each segment is tested against every booth and both Stage shapes, using a 0.20 m model clearance. Most arrival points sit 0.35 m outside these expanded bounds. A rotated footprint receives a conservative enclosing rectangle. The graph excludes all areas beyond the mapped event strips.

The published route distance is rounded to the nearest metre. The graph clearance is a geometric modelling allowance. Gates, curb crossings, queues, temporary barriers, stage operations, accessible slopes and actual entry faces require an on-site check. The route starts at the visitor's manual choice. No live location is collected.

## Tests and limits

- Inventory, row membership and eight category totals were checked. All **1,640 ordered pairs** of distinct locations produced a route. Every returned segment stayed clear of the expanded obstacle footprints, and segment lengths matched the reported model distance.
- In the browser, a tap at the projected roof of each of the **41** units opened its corresponding card. Clicking the pale blue Stage apron opened ATR-03, the same destination as the raised block. Riffa Burger was found with a partial search, and a route from the Stage to Riffa Burger displayed approximately 85 m.
- Chrome browser checks passed at **375, 390, 430, 768, 1024, 1440 and 1920 px**. They exercised control bounds, the mobile details sheet, category filters, search, zoom, rotation, simulated two-pointer gestures, drag suppression, iframe mounting, data updates, unmounting, remounting and the forced 2D plan. No uncaught application errors occurred in this run.
- The build includes its complete geometry, styles and icons. No third-party runtime packages require version pinning. The modelling unit is one metre and the projection is orthographic.
- The cloud Chrome browser ran the software 3D renderer. The lightweight plan and the same directory continue working without WebGL. The production vertex and fragment shaders also compiled, linked and drew the expected colour on an offscreen OpenGL ES 2 surface. A hardware WebGL browser session was unavailable. Direct tests on branded Edge, Firefox, Safari, physical iOS and physical Android devices were unavailable.
