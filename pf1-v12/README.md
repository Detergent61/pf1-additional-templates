# PF1 Additional Templates - PF1 v12

Version **0.2.5**, for **Pathfinder 1e 12.0-12.x** on **Foundry 14.370-14.x**. Requires no other modules.

## Install

Replace `Data/modules/pf1-additional-templates` with this distribution in a Foundry v14 user-data directory, enable the module, and reload. The PF1 v11 distribution remains separate.

## Item action areas

Edit an item action and open **Miscellaneous > Area Templates**. Ellipse, Ring, Trapezoid, Cross, and Star appear alongside PF1's native Circle, Cone, Rectangle, and Line. The PF1 size formula is labelled for the selected shape, with its additional dimensions directly underneath.

| Shape | Primary size formula | Additional dimensions |
| --- | --- | --- |
| Circle | Radius | Native PF1 settings |
| Cone | Length | Opening angle, 1-360 degrees |
| Rectangle | Length | Independent width, rotation |
| Line | Length | Independent width, rotation |
| Ellipse | X radius | Independent Y radius, rotation |
| Ring | Outer radius | Inner radius |
| Trapezoid | Length | Starting width, ending width |
| Cross | Arm length from centre to tip | Arm width, rotation |
| Star | Outer radius | Point count, inner radius percentage, rotation |

All distance field labels use the same dimension-and-unit format, such as **X radius (ft)** and **Y radius (ft)**. The primary field's hint explains PF1 formula support. The primary formula uses PF1's normal feet-to-scene conversion and roll data. Additional dimensions use scene units. Blank rectangle width uses its length; blank ellipse Y radius uses its X radius; blank ring inner radius uses half the outer radius. Additional dimension fields accept numbers. Cross total span is twice its arm length. Trapezoids follow their facing without a rotation offset.

Self-origin ellipses enter the normal placement preview, like rectangles. Rotate with the mouse wheel (5-degree steps, or 15 degrees with Shift), then click to confirm. The centre remains fixed on the caster. Circle and Ellipse remain separate choices, and circles retain immediate self placement.

PF1 continues to handle count, targeting, colour, duration, origin, and token attachment. Each area is one native Region shape, including rings with holes, so count and undo retain their usual behavior.

## Toolbar and region settings

The **Regions** toolbar has separate **Trapezoid**, **Cross**, and **Star** drawing tools. Select a tool, then press and drag on the canvas to set the length/radius and facing. Release to create the region; right-click cancels. Shift disables normal size/angle snapping, following native drawing controls. These tools create smooth geometry and use shape highlighting. The native Cone, Ring, Ellipse, Rectangle, and Line tools retain their existing workflows.

Toolbar defaults: trapezoid starting width **5 feet**, ending width **10 feet**; cross arm width **5 feet**; star **5 points**, **50% inner radius**. Widths convert to scene units. The initial mouse-down is the trapezoid's starting point or the cross/star centre. The mouse determines the facing and length/radius. Change advanced dimensions after drawing, in the region shape editor.

Select a placed custom region to show its canvas handles. The centre handle moves the shape; the triangle rotates it. Square handles adjust independent dimensions:

| Shape | Square handle positions | Dimension changed |
| --- | --- | --- |
| Cross | Right arm tip; upper edge of right arm | Arm length; arm width |
| Trapezoid | Centre of ending edge; side of starting edge; side of ending edge | Length; starting width; ending width |
| Star | First outer tip; adjacent inner valley | Outer radius; inner radius |

Handle positions rotate with the shape. Star radius handles preserve the other radius within the supported 1-99% inner-radius range. Star point count is edited in the shape settings. Shift disables native snapping while dragging. Changes preview during dragging and save on release; cancellation discards the preview.

Open a placed custom polygon's **Region Configuration > Shapes** to edit its dimensions inside the normal shape editor, alongside its native origin controls. Stars, crosses and trapezoids appear by their own names in shape lists and editor titles. Cone, ring, ellipse, rectangle, and line regions use their existing native shape editors. Current position and rotation are preserved when editing dimensions. Changing a polygon's individual vertices can alter its regular proportions; these dimension controls rebuild its regular shape. For multi-shape regions, open the individual shape editor and use its normal **Update** button to commit all custom dimensions together. Per-shape dimensions are preserved when shapes are added, reordered, or removed.

For module previews, wheel rotates in 5-degree steps; Shift uses 15 degrees. Ctrl/Command + wheel is ignored. Alt + wheel changes cone angle by 5 degrees; Shift + Alt uses 15 degrees. Action cones retain PF1's normal rotation handling. Native toolbar tools keep their own controls.

## Native integration and migration

Cones, rings, ellipses, rectangles, and lines use native Foundry shapes. Crosses, stars, and trapezoids use single polygons. Native geometry persists with the module disabled. Foundry handles rendering, highlighting, walls, levels and attachment, while PF1 handles its targeting workflow and duration metadata. Polygon edge highlighting follows native coverage rules and can differ from v11's centre-point tests.

**Self origin** anchors area origins to the token centre: line, cone and trapezoid start there; circle, ring, ellipse, cross, star and rectangle are centred there. Directional self-origin previews aim towards the pointer without moving the origin. Rectangle anchors are centred. Circles use centre-based geometry instead of PF1's token-footprint emanation conversion. PF1's emanation setting still controls token attachment. Standalone macro self placement centres immediately and leaves the region stationary. Standalone regions have no spell duration or automatic targeting metadata.

## Area shaping setting

In **Configure Settings > Module Settings > PF1 Additional Templates**, enable **Smooth Item Area Templates** for smooth item-action areas. It is **disabled by default**, preserving normal grid-shaped areas. It changes both the native shape's grid metric and the highlight mode. Smooth areas use geometric distances, so cells/tokens at diagonal boundaries can differ. The setting applies to newly placed areas, including ordinary native PF1 shapes. Existing regions retain their saved settings. Toolbar custom shapes always start smooth.

Existing action flags survive PF1's migration from `measureTemplate` to `areaTemplate`. Advanced Templates' old placement, texture, range, and expiration settings are not converted; configure the equivalent PF1/native settings. No automatic scene/item rewriting is performed.

A core-migrated v13 scene can initially show a custom area's fallback circle or line. For a single migrated region retaining this module's flags, use `api.configure(region)` to rebuild the native custom shape. Preserve a backup of v13 data before migrating core/system versions.

## Macro API

```js
const api = game.modules.get("pf1-additional-templates").api;
await api.open({ variant: "cross" });
const region = await api.preview({ variant: "ring", distance: 20, innerRadius: 10 });
// A RegionDocument, or null when cancelled.
if (region) await api.configure(region, { innerRadius: 5 });
```

`preview()` accepts `variant`, `distance`, `placement` (`grid` or `self`), `color`, and the dimensions above (`angle`, `width`, `radiusY`, `nearWidth`, `farWidth`, `armWidth`, `points`, `innerRatio`, `innerRadius`, `rotation`). `configure()` retains position and facing and also accepts `distance` and `direction`. For a shape within a multi-shape region, pass `{ index: 1 }` as its third argument. Macro `preview()` defaults to smooth geometry; pass `gridBased: true` to use grid shaping. `open()` remains a macro-only configuration dialog; toolbar tools never open it.

## Validation

Run `npm run test:v12` (or `node --test --test-isolation=none tests/v12/*.test.mjs`), and `npm test` (or `./tools/test.ps1`) for both distributions. Native schema tests load the installed Foundry source via `FOUNDRY_APP_PATH`, and workflow tests load the installed PF1 source map via `PF1_SOURCE_MAP`; the standard Windows paths are detected automatically. No Foundry or PF1 code is distributed.

Alpha 5 passes 44 v12 checks and all 28 legacy checks. Native-source tests execute Foundry's polygon model, dimension snapping, drag preview/drop, toolbar drag completion and cone sizing methods, plus PF1's action placement methods. They cover independent dimensions, rotated shapes, cancellation data, per-shape metadata, self-origin anchoring and both shaping settings. 96 browser UI assertions cover labels, units, shape names, item/region fields and committing advanced dimensions through native Update. Full world rendering and pointer interaction still need testing. Check drag creation/cancellation, independent dimension handles, anchored self origins, ordinary circles, multiple areas, token attachment, ring holes, walls, levels, square/hex/gridless scenes, reload and non-GM permissions.

## References

Implementation checked against installed Foundry **14.371** and PF1 **12.0** source: action schema/sheet, `ActionUse.placeArea`, `RegionDocumentPF`, native shape models, `ShapeConfig` and `RegionLayer.placeRegion`.

- [PF1 v12 release](https://gitlab.com/foundryvtt_pathfinder1e/foundryvtt-pathfinder1/-/releases/v12.0)
- [Foundry v14 regions](https://foundryvtt.com/article/scene-regions/)
- [RegionLayer API](https://foundryvtt.com/api/v14/classes/foundry.canvas.layers.RegionLayer.html)
- [ShapeConfig API](https://foundryvtt.com/api/v14/classes/foundry.applications.apps.ShapeConfig.html)
