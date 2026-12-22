import { MODULE_ID, VARIANTS, getOptions, selectionUpdates, variantValue } from "./constants.mjs";
import { normalizeOptions } from "./geometry.mjs";
import { configure, readRegionParameters } from "./regions.mjs";

export const PRIMARY_LABELS = {
  circle: "Radius",
  cone: "Length", trapezoid: "Length", cross: "Arm length", star: "Outer radius",
  ring: "Outer radius", ellipse: "X radius", rectangle: "Length", line: "Length"
};
const hints = {
  circle: "Radius from the centre.",
  cone: "Length from the origin. Set the opening angle below.",
  trapezoid: "Length from the centre of the starting edge to the ending edge.",
  cross: "Length from the centre to each arm tip; the total span is twice this length.",
  star: "Radius from the centre to each outer point.",
  ring: "Outer radius. The area inside the inner radius is excluded.",
  ellipse: "Radius along the X axis. Set the Y radius below.",
  rectangle: "Length along one side. Set the other side's width below.",
  line: "Length from the origin. Set the line's width below."
};

// HTMLFormElement has numeric properties too. form[0] is the first input.
export const rootElement = (html) => html?.querySelector ? html : html?.[0];

export function reportError(error) {
  console.error(`${MODULE_ID} |`, error);
  ui.notifications.error(error.message);
}

function field(group, labelText, controls, classes = "") {
  const row = document.createElement("div");
  row.className = `form-group ${classes}`.trim();
  const label = document.createElement("label");
  label.textContent = labelText;
  const fields = document.createElement("div");
  fields.className = "form-fields";
  fields.append(...controls);
  row.append(label, fields);
  group.append(row);
}

/** Region dimensions mirror ShapeConfig: linked pixel and scene-unit inputs. */
export function buildControls({ options, save, distance = 20, units = "scene units", size = false, nativeDimensions = false, pixelsPerUnit = 1 }) {
  const group = document.createElement("div");
  group.className = "pf1-additional-templates";
  const normalized = normalizeOptions(options, distance);
  const number = (key, label, { min = 0, max, step = "any", blank = false, placeholder, dimension = false } = {}) => {
    const input = document.createElement("input");
    input.type = "number";
    input.dataset.patOption = key;
    input.min = String(min);
    if (max != null) input.max = String(max);
    input.step = String(step);
    input.value = blank && (options[key] == null || options[key] === "") ? "" : key === "distance" ? distance : normalized[key];
    if (placeholder) input.placeholder = placeholder;
    input.required = !blank;
    input.setAttribute("aria-label", label);
    let pixelInput;
    if (dimension && nativeDimensions) {
      pixelInput = input.cloneNode(true);
      pixelInput.removeAttribute("data-pat-option");
      pixelInput.dataset.units = "pixels";
      pixelInput.value = Number(input.value) * pixelsPerUnit;
      pixelInput.setAttribute("aria-label", `${label} (pixels)`);
      input.dataset.units = "grid";
      const pxLabel = document.createElement("label");
      pxLabel.textContent = "Pixels";
      const unitLabel = document.createElement("label");
      unitLabel.textContent = `Grid Units (${units})`;
      const link = document.createElement("i");
      link.className = "fa-solid fa-fw fa-link-simple";
      field(group, label, [pxLabel, pixelInput, link, input, unitLabel], "dimension-field");
    } else field(group, dimension ? `${label} (${units})` : label, [input], dimension ? "" : "slim");
    const changed = (event) => {
      event.stopImmediatePropagation();
      if (!event.target.reportValidity()) return;
      if (event.target === pixelInput) input.value = pixelInput.value === "" ? "" : pixelInput.valueAsNumber / pixelsPerUnit;
      else if (pixelInput) pixelInput.value = input.value === "" ? "" : input.valueAsNumber * pixelsPerUnit;
      const value = input.value === "" ? null : input.valueAsNumber;
      Promise.resolve().then(() => save(key, value)).catch(reportError);
    };
    input.addEventListener("change", changed);
    pixelInput?.addEventListener("change", changed);
  };
  if (size) number("distance", PRIMARY_LABELS[options.variant], { min: 0.01, dimension: true });
  switch (options.variant) {
    case "cone": number("angle", "Angle (°)", { min: 1, max: 360 }); break;
    case "trapezoid":
      number("nearWidth", "Starting width", { dimension: true });
      number("farWidth", "Ending width", { dimension: true });
      break;
    case "cross": number("armWidth", "Arm width", { min: 0.01, dimension: true }); break;
    case "star":
      number("points", "Points", { min: 3, max: 32, step: 1 });
      number("innerRatio", "Inner radius (%)", { min: 1, max: 99 });
      break;
    case "ring": number("innerRadius", "Inner radius", { blank: !nativeDimensions, placeholder: "Half the outer radius", dimension: true }); break;
    case "ellipse": number("radiusY", "Y radius", { min: 0.01, blank: !nativeDimensions, placeholder: "Same as X radius", dimension: true }); break;
    case "rectangle": number("width", "Width", { min: 0.01, blank: !nativeDimensions, placeholder: "Same as length", dimension: true }); break;
    case "line": number("width", "Width", { min: 0.01, dimension: true }); break;
  }
  if (["cross", "star", "ellipse", "rectangle", "line"].includes(options.variant)) number("rotation", "Rotation (°)", { min: -360, max: 360 });
  return group;
}

export function renderActionControls(sheet, html) {
  const root = rootElement(html);
  const action = sheet.action;
  if (!root?.querySelector || !action || sheet.isEditable === false) return;
  const native = root.querySelector('[name="areaTemplate.type"]');
  if (!native || native.dataset.patInstalled) return;
  native.dataset.patInstalled = "true";
  let options = getOptions(action);
  if (options?.variant === "line" && options.width == null) options = { ...options, width: canvas.scene?.grid.distance ?? 5 };
  const select = native.cloneNode(true);
  select.removeAttribute("name");
  select.removeAttribute("id");
  for (const key of ["ellipse", "ring", "trapezoid", "cross", "star"]) {
    select.add(new Option(VARIANTS[key].label, variantValue(key)));
  }
  select.value = options && ["ellipse", "ring", "trapezoid", "cross", "star"].includes(options.variant)
    ? variantValue(options.variant) : action.areaTemplate.type;
  native.hidden = true;
  native.style.display = "none";
  native.after(select);
  select.addEventListener("change", async (event) => {
    event.stopImmediatePropagation();
    select.disabled = true;
    try {
      const update = selectionUpdates(select.value);
      native.value = update["areaTemplate.type"];
      await action.update(update);
      await sheet.render();
    } catch (error) { reportError(error); }
    finally { select.disabled = false; }
  });
  const sizeRow = root.querySelector('[name="areaTemplate.size"]')?.closest(".form-group");
  const variant = options?.variant ?? action.areaTemplate.type;
  if (sizeRow && PRIMARY_LABELS[variant]) {
    sizeRow.querySelector("label").textContent = `${PRIMARY_LABELS[variant]} (ft)`;
    const hint = sizeRow.querySelector(".hint");
    if (hint) hint.textContent = `${hints[variant]} Enter a number or PF1 formula in feet. Additional dimensions use ${canvas.scene?.grid.units || "scene units"}.`;
  }
  if (!options) return;
  const controls = buildControls({
    options, units: canvas.scene?.grid.units || "scene units",
    save: async (key, value) => {
      await action.update({ [`flags.${MODULE_ID}.variant`]: options.variant, [`flags.${MODULE_ID}.${key}`]: value });
      await sheet.render();
    }
  });
  (sizeRow ?? native.closest(".form-group")).after(controls);
}

export function renderRegionControls(sheet, html) {
  const root = rootElement(html);
  const region = sheet.document;
  if (!root?.querySelector || region?.documentName !== "Region") return;
  const target = root.querySelector('section[data-tab="shapes"]');
  if (!target) return;
  for (const row of target.querySelectorAll("[data-shape-index]")) {
    const index = Number(row.dataset.shapeIndex);
    const parameters = readRegionParameters(region, index);
    if (region.shapes[index]?.type !== "polygon" || !parameters) continue;
    const label = row.querySelector(".region-element-name, legend");
    if (label) label.textContent = VARIANTS[parameters.variant].label;
  }
  if (sheet.isEditable === false || target.querySelector(".pf1-additional-templates")) return;
  const options = readRegionParameters(region);
  if (region.shapes.length !== 1) return;
  // Native cone/ring/ellipse/rectangle/line editors already expose their traits.
  if (!options || region.shapes[0].type !== "polygon") return;
  const fieldset = target.querySelector('fieldset[data-shape-index="0"]');
  const shapeForm = fieldset?.querySelector("section.standard-form");
  if (!shapeForm) return;
  fieldset.querySelector("legend").textContent = VARIANTS[options.variant].label;
  const controls = buildControls({
    options, distance: options.distance, size: true, nativeDimensions: true,
    pixelsPerUnit: region.parent.dimensions.distancePixels, units: region.parent.grid.units || "scene units",
    save: async (key, value) => {
      await configure(region, { [key]: value });
      await sheet.render();
    }
  });
  // Keep the native origin field and integrate dimensions into its own editor.
  shapeForm.firstElementChild.after(controls);
}

/** Native multi-shape regions open their individual shapes in ShapeConfig. */
export function renderShapeControls(sheet, html) {
  const root = rootElement(html);
  const region = sheet.document;
  const index = sheet.shape?._index;
  if (!root?.querySelector || region?.documentName !== "Region" || index == null) return;
  if (sheet.shape.type !== "polygon" || root.querySelector(".pf1-additional-templates")) return;
  const options = readRegionParameters(region, index);
  if (options) {
    const title = root.querySelector(".window-title");
    if (title) title.textContent = `${globalThis.game?.i18n?.localize("SHAPE.ACTIONS.edit") ?? "Edit Shape"}: ${VARIANTS[options.variant].label}`;
  }
  if (sheet.isEditable === false) return;
  const shapeForm = root.querySelector("section.standard-form");
  if (!options || !shapeForm) return;
  const controls = buildControls({
    options, distance: options.distance, size: true, nativeDimensions: true,
    pixelsPerUnit: region.parent.dimensions.distancePixels, units: region.parent.grid.units || "scene units",
    save: () => {} // The native Update button commits all dimensions together.
  });
  shapeForm.firstElementChild.after(controls);
  root.addEventListener("submit", async (event) => {
    event.preventDefault();
    event.stopImmediatePropagation();
    if (!root.reportValidity()) return;
    const update = {};
    for (const input of controls.querySelectorAll("[data-pat-option]")) {
      update[input.dataset.patOption] = input.value === "" ? null : input.valueAsNumber;
    }
    const x = root.elements.namedItem("origin.x")?.valueAsNumber;
    const y = root.elements.namedItem("origin.y")?.valueAsNumber;
    if (Number.isFinite(x) && Number.isFinite(y)) update.origin = { x, y };
    const hole = root.elements.namedItem("hole")?.checked;
    try {
      await configure(region, update, { index, hole });
      await sheet.close();
    } catch (error) { reportError(error); }
  }, { capture: true });
}
