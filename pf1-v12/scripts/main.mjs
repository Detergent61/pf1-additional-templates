import { MODULE_ID, VARIANTS } from "./constants.mjs";
import { configureActionRegion, configure, preview, reconcileShapeOptions } from "./regions.mjs";
import { renderActionControls, renderRegionControls, renderShapeControls } from "./sheets.mjs";
import { installSceneTool, openTemplateDialog } from "./tool.mjs";
import { registerSettings } from "./settings.mjs";
import { installDrawingLayer } from "./drawing.mjs";
import { installEllipsePlacement } from "./placement.mjs";
import { installShapeHandles } from "./handles.mjs";

export function initialize() {
  if (game.system.id !== "pf1" || Number(game.system.version.split(".")[0]) !== 12
    || Number(game.release.generation) !== 14) {
    ui.notifications.error("This distribution of PF1 Additional Templates requires PF1 v12 on Foundry v14.");
    return;
  }
  registerSettings();
  installDrawingLayer();
  installEllipsePlacement();
  installShapeHandles();
  Hooks.on("pf1.action.template.configure", configureActionRegion);
  Hooks.on("renderActionSheet", renderActionControls);
  Hooks.on("renderRegionConfig", renderRegionControls);
  Hooks.on("renderShapeConfig", renderShapeControls);
  Hooks.on("preUpdateRegion", reconcileShapeOptions);
  game.modules.get(MODULE_ID).api = {
    preview, configure, open: (options) => openTemplateDialog(preview, options), variants: VARIANTS
  };
  console.info(`${MODULE_ID} | Native region areas ready (PF1 v12)`);
}

// Register controls before Foundry builds its initial toolbar. PF1's configure
// hook is synchronous: native action placement remains owned by the system.
installSceneTool();
Hooks.once("init", initialize);
