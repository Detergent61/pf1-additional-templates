# Changelog — PF1 v12 distribution

## 0.2.0-alpha.5

- Standardized item Area Template distance labels as dimension plus unit, including the ordinary circle. Formula support is explained in the primary field hint; PF1's feet conversion and scene-unit secondary dimensions are preserved.
- Added independent canvas handles for cross arm length/width and trapezoid length/starting width/ending width.
- Added star outer-radius and inner-radius handles. Changing either radius preserves the other, within the supported 1-99% inner-radius range. Point count remains in the shape editor.
- Retained native translation, rotation, snapping, drag previews, cancellation and drop saving. Custom dimension metadata is committed with the shape on drop.
- Displayed Star, Cross and Trapezoid in single- and multi-shape region lists and individual shape editor titles, including read-only lists.
- Rebuilt control handles when reordering custom polygon shapes changes the required controls.
- Verified 44 v12 tests, 28 legacy tests and 96 browser UI assertions. Added integration coverage using the installed native polygon model and drag/drop methods.

## 0.2.0-alpha.4

- Kept Circle and Ellipse as separate item area shapes.
- Self-origin ellipses now always enter interactive placement, like rectangles, allowing wheel rotation before confirming.
- Preserved token-centred origin, attachment, cancellation, duration and targeting behavior.
- Left ellipse dimensions, circle controls and toolbar tools unchanged.

## 0.2.0-alpha.3

- Replaced the three toolbar configuration popups with native drag creation tools.
- Set trapezoid defaults to 5-foot starting and 10-foot ending width; cross arms default to 5 feet; stars default to five points and 50% inner radius. Widths convert to the scene unit system.
- Used the native cone sizing and rotation behavior to size and aim custom shapes from the mouse, with smooth geometry/highlighting.
- Corrected item self origin: centred circles, rings, ellipses, crosses, stars and rectangles; anchored line/cone/trapezoid origins with mouse aiming. This also handles native shapes that previously bypassed the module.
- Avoided PF1's token-footprint emanation conversion for centred self-origin areas.
- Added the world setting Smooth Item Area Templates, disabled by default. It uses geometric boundaries and shape highlighting for newly placed action areas.
- Preserved dimensions per shape when drawing into a selected region, and added custom dimension controls to individual native shape editors.
- Added tests using installed native drag completion/sizing code, PF1 self-origin placement, both shaping settings, and shape reordering/deletion.

## 0.2.0-alpha.2

- Fixed missing item action options: native HTML forms were being mistaken for jQuery wrappers, selecting the first input instead of the sheet root.
- Added separate Trapezoid, Cross, and Star toolbar buttons, replacing the combined Additional Areas button. Native Cone and Ring buttons remain in use.
- Matched the native region settings layout, including linked pixel/scene-unit dimension inputs and compact rotation controls.
- Added Ellipse to item action area shapes, with separate X and Y radii.
- Added independent rectangle length/width and line length/width controls.
- Added shape-specific labels for length, arm length, radii, widths, and angles under item Area Templates.
- Preserved PF1 formula evaluation and native placement workflow for all added dimensions.
- Added browser form regressions and native PF1 workflow/schema coverage for the expanded shapes.

## 0.2.0-alpha.1

- Replaced the measured-template/Advanced Templates implementation with native Region shapes.
- Removed Advanced Templates PF1 and libWrapper dependencies.
- Integrated with PF1 v12's action configuration hook and ApplicationV2 action sheet.
- Used native cones and rings, and single polygons for trapezoids, crosses, and stars.
- Preserved PF1 action size evaluation, count/undo, duration, targeting metadata, levels and attachment.
- Added standalone native region placement and Region Configuration dimension controls.
- Retained ignored Ctrl/Command-wheel resizing, cone angle adjustment, and trapezoid facing without an offset.
- Kept the module ID and legacy action flags, with explicit rebuilding of core-migrated single-shape scene areas.
- Added separate v11/v12 packages, manifests, and test commands.
