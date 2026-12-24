# PF1 Additional Templates

Adds ellipses, trapezoids, crosses, stars, and rings, along with adjustable cone angles and dimensions for native rectangle and line areas.

---

## Requirements

- Pathfinder 1e 12.x on Foundry VTT 14 for the current release.
- The PF1 v11 release requires Advanced Templates PF1 and libWrapper. The PF1 v12 release has no required modules.

---

## Additional Area Shapes

Adds ellipses, trapezoids, crosses, stars, and rings, along with adjustable cone angles and dimensions for native rectangle and line areas.

---

## Placement and Editing

Place areas through PF1 item actions or the Regions toolbar. Configure shape dimensions and use the available handles to adjust their geometry. The PF1 v12 implementation uses native Regions.

---

> The following usage reference describes the PF1 v12 release. For PF1 v11, see the [earlier documentation](docs/previous-readme.md).

## Area Shapes and Controls

In an item's action, open **Miscellaneous → Area Templates** and choose a shape. PF1 handles action count, colour, origin, targeting, duration and token attachment. The size formula uses PF1's roll data and feet-to-scene conversion; additional dimensions use scene units and accept numbers.

| Shape | Primary size | Additional controls |
| --- | --- | --- |
| Circle | Radius | Native PF1 settings |
| Cone | Length | Opening angle from 1 to 360 degrees |
| Rectangle | Length | Width and rotation |
| Line | Length | Width and rotation |
| Ellipse | X radius | Y radius and rotation |
| Ring | Outer radius | Inner radius |
| Trapezoid | Length | Starting and ending widths |
| Cross | Centre-to-tip arm length | Arm width and rotation |
| Star | Outer radius | Point count, inner-radius percentage and rotation |

When blank, rectangle width uses its length, ellipse Y radius uses its X radius, and ring inner radius defaults to half the outer radius. A cross's total span is twice its arm length. Trapezoids follow their facing. Self-origin ellipses can be rotated in the placement preview with the mouse wheel; hold Shift for larger steps.

### Region tools and editing

The Regions toolbar provides separate **Trapezoid**, **Cross** and **Star** tools. Press and drag to set size and facing, then release to create the area; right-click cancels. Defaults are a trapezoid with 5-foot starting and 10-foot ending widths, 5-foot cross arm width, and a five-point star with a 50% inner radius. Native region tools remain available for other shapes.

Select a custom region to use its move and rotation handles. Cross handles separately adjust arm length and width; trapezoid handles adjust length and each end width; star handles adjust inner and outer radii. Point count is set in the region shape editor. The native shape editor also exposes the dimensions for individual shapes in multi-shape regions.

**Smooth Item Area Templates**, in module settings, controls whether newly placed item areas use smooth geometry. It is off by default and does not rewrite existing regions. Standalone toolbar shapes start smooth. Foundry handles region geometry, walls, levels and highlighting; PF1 retains its action targeting and duration behavior.

### Macro controls

The module exposes `game.modules.get("pf1-additional-templates").api`. Use `open()` for the configuration dialog, `preview()` to place an area, and `configure(region, options)` to change an existing one. For example:

```js
const api = game.modules.get("pf1-additional-templates").api;
const region = await api.preview({ variant: "ring", distance: 20, innerRadius: 10 });
if (region) await api.configure(region, { innerRadius: 5 });
```

See the [PF1 v12 guide](pf1-v12/README.md) for all preview options, placement controls and migration details. The PF1 v11 version uses Advanced Templates PF1 instead of the v12 native-region implementation.

---

## Installation

- **PF1 v12:** version 0.2.5, source in [`pf1-v12/`](pf1-v12/).
- **PF1 v11:** version 0.1.4, source in the repository root.

To install through Foundry, open **Add-on Modules → Install Module** and paste the appropriate manifest URL:

- **PF1 v12 / Foundry 14:** `https://raw.githubusercontent.com/Detergent61/pf1-additional-templates/main/pf1-v12/module.json`
- **PF1 v11:** `https://raw.githubusercontent.com/Detergent61/pf1-additional-templates/main/module.json`

Enable the module and its required dependencies in the world. Foundry uses this manifest to check the corresponding release line for updates. Install only the distribution matching your PF1 and Foundry versions; the two lines use the same module ID. When moving to the other PF1 release line, install using its manifest URL.

Existing copies installed from an older ZIP may not have update metadata. To enable updates, install the appropriate manifest or replace the module once with the matching `-foundry.zip` from [Releases](../../releases). For manual installation, shut down Foundry and ensure the extracted files are in `Data/modules/pf1-additional-templates/` with `module.json` directly inside that folder.

For maintainers, see [Publishing Foundry releases](RELEASING.md) for the steps required when publishing a new version.

---

## Usage

Choose an area shape and its dimensions in an item action, or select an additional shape from the Regions controls. Use the region configuration to edit dimensions. See the [PF1 v12 guide](pf1-v12/README.md) for placement controls and the macro API.

---

## License

No project-wide license is specified in this repository.

---

## Credits

The PF1 v11 version integrates with [Advanced Templates PF1](https://github.com/dmrickey/ckl-advanced-templates-pf1); the PF1 v12 version uses native Regions.
