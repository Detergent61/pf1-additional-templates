# PF1 Additional Templates

## Project versions

| System | Source | Version |
| --- | --- | --- |
| PF1 v11 | repository root | 0.1.4 |
| PF1 v12 | `pf1-v12/` | 0.2.0-alpha.5 |

The versioned distributions are in `dist/`. Pre-release versions are marked `alpha`.


Two distributions are maintained: the project root contains the PF1 v11/Foundry v13 implementation; `pf1-v12/` contains the native-region rewrite for PF1 v12/Foundry v14. See `DISTRIBUTIONS.md` and the v12 README in the source project for the separate compatibility and region workflow.

An addon for **Advanced Templates PF1 3.1.3**, targeting **Pathfinder 1e 11.11** on **Foundry VTT 13**. Requires **libWrapper**.

## Installation

1. Extract the ZIP into your Foundry user data `Data/modules` directory. The resulting path should be `Data/modules/pf1-additional-templates/module.json`.
2. Enable **Advanced Templates Pf1**, **libWrapper**, and **PF1 Additional Templates** in the world.
3. Reload the world.

This is a manually installed first release. A remote manifest and download URL can be added when a release repository is available.

## Using the templates

For a spell or ability, edit its **action**, open **Miscellaneous**, and choose the shape in the existing **Template Type** dropdown. The new shapes appear alongside Circle, Cone, Line, and Rectangle. Cone includes the angle controls directly, defaulting to 90 degrees. Shape dimensions appear as normal fields below the **Size Formula**, without a separate variant selector or panel. Advanced Templates' placement, colour, texture, targeting, range, attachment, and deletion settings remain available where applicable.

Selecting an ordinary shape clears the active custom variant. Circle-only splash and effect-type controls are hidden for crosses, stars, and rings; line-width controls are hidden for trapezoids. Compatible placement settings are retained when switching shapes, and incompatible settings are reset. Existing templates retain their saved dimensions and appear as their custom shape in the unified dropdown.

For standalone placement, open the **Templates** toolbar and click **Additional Templates** (the shapes icon). Set the variant, size, and placement, then click **Place Template**. You can also edit an existing measured template and choose its variant there.

| Variant | Meaning of size | Additional controls |
| --- | --- | --- |
| Cone | Length from origin | Opening angle, 1°–360° |
| Trapezoid | Length from the centre of the near edge to the centre of the far edge | Near width, far width |
| Cross | Centre to each of four arm tips; total span is twice the size | Arm width, rotation offset |
| Star | Outer radius; first point faces up before rotation | 3–32 points, inner radius as a percentage, rotation offset |
| Ring | Outer radius | Inner radius; blank uses half the outer radius |

Trapezoids can widen or narrow. A width of zero at either end creates a triangle. Crosses are the union of two equal perpendicular bars. Stars are filled polygons with alternating outer and inner vertices. Rings have a transparent, untargeted central hole.

Additional width/radius fields and standalone template sizes use **scene distance units**, usually feet. The action's normal **size formula** continues to use PF1's existing formula and unit conversion. Additional width/radius controls accept numbers.

## Placement controls

- Standard confirm, cancellation, origin selection, and directional aiming come from Advanced Templates.
- Cross and star: mouse wheel changes the rotation offset in 5° steps; Shift changes it in 15° steps.
- Trapezoid: follows directional aiming directly, with no rotation offset.
- Ctrl + mouse wheel (or Command + mouse wheel) is ignored during template placement; set the size in the action or template configuration.
- Cone: Alt + mouse wheel changes the opening angle in 5° steps; Shift + Alt uses 15° steps. Other cone controls continue to use Advanced Templates' cone settings.
- Ring: wheel rotation has no visible effect.

Choosing **From selected token** centres cross, star, and ring templates immediately, following Advanced Templates' centred-circle workflow. For cones and trapezoids, it follows the upstream directional placement workflow. Choose location placement if you want to rotate a cross or star interactively; an immediately centred shape can be rotated in its configuration sheet.

## Highlighting and targeting

Crosses, stars, and trapezoids include a grid cell when its centre lies inside the shape. Gridless point tests use the geometric shape. Rings use PF1's circular distance rules when **PF1 measurement style** is enabled, and exclude the inner area using the same distance metric. Otherwise, rings use geometric distance. Cones retain the upstream cone highlighting rules with the selected angle.

Targeting uses the highlighted cells. Large tokens are included if an occupied cell is affected; on gridless scenes, sampled occupied cell centres are used, following PF1's targeting convention. Token elevation and wall blocking are outside this addon's area tests. Special integrations with Walled Templates and animation modules have not been validated.

New template data remains a normal Foundry `circle`, `cone`, or `ray`, with additional configuration in `flags.pf1-additional-templates`. A reload preserves these settings. Disabling the addon displays the underlying core shape instead.

## Macro API

Open the placement dialog:

```js
await game.modules.get("pf1-additional-templates").api.open();
```

Place a ring (right-click cancellation returns `null`):

```js
await game.modules.get("pf1-additional-templates").api.preview({
  variant: "ring",
  distance: 20,
  innerRadius: 10
});
```

Place a widening trapezoid:

```js
await game.modules.get("pf1-additional-templates").api.preview({
  variant: "trapezoid",
  distance: 30,
  nearWidth: 5,
  farWidth: 20
});
```

Available options include `variant`, `distance`, `placement` (`grid`, `self`, or `system`), `color`, `angle`, `nearWidth`, `farWidth`, `armWidth`, `points`, `innerRatio`, `innerRadius`, and `rotation`. `preview()` returns the created MeasuredTemplate document, or `null` when cancelled. `api.configure(document, options)` changes an existing measured template.

## Validation

Run `npm test` with a current Node version (22.15+). Tests cover geometry, rotation, boundaries, holes, flag copying, the upstream cone angle reset, unchanged delegation for standard templates, cell highlights, token targeting, and document updates. Run `npm run package` to make the installation ZIP.

The 28 automated checks use a simulated Foundry canvas and cover unified shape selection, native/custom switching, placement compatibility, disabled Ctrl/Command scrolling, trapezoid aiming without offsets, and legacy splash settings in addition to geometry and targeting. The custom graphics were also checked against PIXI 7.4.3, including the ring's actual graphics hole. A running Foundry world is required to validate rendering and placement end to end. Recommended world checks:

1. Place each variant from an action and from the Templates toolbar; cancel a second placement.
2. Check the selected cells and targets, including a token wholly inside a ring's hole and a large token straddling its edge.
3. Change dimensions on a placed template, reload the scene, and check that the saved variant persists.
4. Check cone angles of 30°, 60°, 120°, 180°, and 360°, including Alt + wheel.
5. Check both grid and gridless scenes, a coloured fill, a texture, and Advanced Templates' automatic deletion.

## References

- [Advanced Templates PF1 source, release 3.1.3](https://github.com/dmrickey/ckl-advanced-templates-pf1/tree/3.1.3)
- [Foundry v13 MeasuredTemplate API](https://foundryvtt.com/api/v13/classes/foundry.canvas.placeables.MeasuredTemplate.html)
- [Foundry v13 BaseGrid API](https://foundryvtt.com/api/v13/classes/foundry.grid.BaseGrid.html)
- [PF1 ItemAction API](https://foundryvtt-pathfinder1-053b2a.gitlab.io/classes/pf1.components.ItemAction.html)

This addon is an independent extension and does not bundle Advanced Templates or Pathfinder system code.
