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
