import { buildControls, reportError } from "./sheets.mjs";
import { validateOptions } from "./geometry.mjs";
import { VARIANTS } from "./constants.mjs";

export async function openTemplateDialog(preview, { variant = "trapezoid" } = {}) {
  if (!canvas.scene) return ui.notifications.warn("Open a scene before placing an area.");
  if (!Object.hasOwn(VARIANTS, variant)) throw new Error("Unknown area shape.");
  const options = { variant, distance: 20 };
  let chosen = null;
  await new Promise((resolve) => {
    const dialog = new foundry.applications.api.DialogV2({
      classes: ["shape-config"],
      window: { title: VARIANTS[variant].label, icon: "fa-solid fa-shapes", contentClasses: ["standard-form"] },
      position: { width: 480 },
      content: '<section class="standard-form scrollable pat-controls"></section>',
      buttons: [{
        action: "place", label: "Place", icon: "fa-solid fa-bullseye", default: true,
        callback: (_event, button) => {
          for (const input of button.form.querySelectorAll("[data-pat-option]")) {
            options[input.dataset.patOption] = input.value === "" ? null : input.valueAsNumber;
          }
          validateOptions(options, options.distance);
          chosen = { ...options };
        }
      }, { action: "cancel", label: "Cancel" }]
    });
    dialog.addEventListener("render", () => {
      dialog.element.querySelector(".pat-controls").replaceChildren(buildControls({
        options, distance: options.distance, size: true, nativeDimensions: true,
        units: canvas.scene.grid.units || "scene units", pixelsPerUnit: canvas.dimensions.distancePixels,
        save: (key, value) => { options[key] = value; }
      }));
    });
    dialog.addEventListener("close", resolve, { once: true });
    dialog.render({ force: true }).catch((error) => { reportError(error); resolve(); });
  });
  return chosen ? preview(chosen) : null;
}

export function installSceneTool() {
  Hooks.on("getSceneControlButtons", (controls) => {
    if (!controls.regions?.tools) return;
    const icons = { trapezoid: "fa-solid fa-draw-polygon", cross: "fa-solid fa-plus", star: "fa-solid fa-star" };
    for (const [variant, icon] of Object.entries(icons)) {
      controls.regions.tools[`pf1${variant}`] = {
        name: `pf1${variant}`, title: VARIANTS[variant].label, icon,
        order: 10.1 + Object.keys(icons).indexOf(variant) / 10,
        creation: true, control: !canvas.regions?.templateMode,
        visible: game.user.can("REGION_CREATE"),
        shapeData: { type: "polygon", points: [0, 0, 0, 0], origin: { x: 0, y: 0 } }
      };
    }
  });
}
