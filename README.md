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

## Installation

- **PF1 v12:** version 0.2.5, source in [`pf1-v12/`](pf1-v12/).
- **PF1 v11:** version 0.1.4, source in the repository root.

Download the appropriate ZIP from the repository’s [Releases](../../releases) page. Shut down Foundry and extract it. Place the extracted module folder in `Data/modules`; if the archive contains files at its root, place those files inside a `Data/modules/pf1-additional-templates` folder. Confirm that `Data/modules/pf1-additional-templates/module.json` exists. Enable the module and its required dependencies in the world. Install only the distribution matching your PF1 and Foundry versions; both release lines use the same module ID.

These repositories are private, so Foundry cannot use an unauthenticated GitHub release URL as an automatic installation or update manifest. Download the ZIP from GitHub when updating.

---

## Usage

Choose an area shape and its dimensions in an item action, or select an additional shape from the Regions controls. Use the region configuration to edit dimensions. See the [PF1 v12 guide](pf1-v12/README.md) for placement controls and the macro API.

---

## License

No project-wide license is specified in this repository.

---

## Credits

The PF1 v11 version integrates with [Advanced Templates PF1](https://github.com/dmrickey/ckl-advanced-templates-pf1); the PF1 v12 version uses native Regions.
