import { buildControls } from "./sheets.mjs";
import { MODULE_ID } from "./constants.mjs";
import { validateOptions } from "./geometry.mjs";

export async function openTemplateDialog(preview) {
  if (!canvas.scene) return ui.notifications.warn("Open a scene before placing a template.");
  const options = { variant: "cone" };
  let chosen = null;
  const result = await new Promise((resolve) => {
    const dialog = new foundry.applications.api.DialogV2({
      window: { title: "Additional Templates" },
      position: { width: 420 },
      content: `<div class="pat-controls"></div>
        <div class="form-group"><label>Size</label><div class="form-fields">
          <input name="distance" type="number" value="20" min="0.01" step="any" required>
        </div></div>
        <div class="form-group"><label>Placement</label><div class="form-fields">
          <select name="placement"><option value="grid">Choose location</option>
            <option value="self">From selected token</option><option value="system">System placement</option>
          </select>
        </div></div>`,
      buttons: [{
        action: "place", label: "Place Template", icon: "fa-solid fa-bullseye", default: true,
        callback: (_event, button) => {
          const distance = button.form.elements.distance.valueAsNumber;
          // Read the current DOM as well as change events, so the focused field is included.
          for (const input of button.form.querySelectorAll("input[data-pat-option]")) {
            options[input.dataset.patOption] = input.value === "" ? null : input.valueAsNumber;
          }
          validateOptions(options, distance);
          chosen = { ...options, distance, placement: button.form.elements.placement.value };
        }
      }, { action: "cancel", label: "Cancel" }]
    });
    dialog.addEventListener("render", () => {
      const target = dialog.element.querySelector(".pat-controls");
      const rebuild = () => target.replaceChildren(buildControls({
        options, units: canvas.scene.grid.units || "scene units",
        save: (key, value) => { options[key] = value; if (key === "variant") rebuild(); }
      }));
      rebuild();
    });
    dialog.addEventListener("close", () => resolve(chosen), { once: true });
    dialog.render({ force: true }).catch((error) => { console.error(error); resolve(null); });
  });
  if (result) return preview(result);
  return null;
}

export function installSceneTool(open) {
  Hooks.on("getSceneControlButtons", (controls) => {
    const tools = controls.templates?.tools;
    if (!tools) return;
    tools.pf1AdditionalTemplates = {
      name: "pf1AdditionalTemplates", title: "Additional Templates", icon: "fa-solid fa-shapes",
      order: 80, button: true,
      visible: game.permissions.TEMPLATE_CREATE.includes(game.user.role),
      onChange: () => Promise.resolve(open()).catch((error) => {
        console.error(`${MODULE_ID} | Placement failed`, error);
        ui.notifications.error(error.message);
      })
    };
  });
}
