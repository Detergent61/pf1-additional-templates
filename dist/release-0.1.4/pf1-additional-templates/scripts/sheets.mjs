import { ADVANCED_ID, getOptions, MODULE_ID, VARIANTS } from "./constants.mjs";
import { normalizeOptions } from "./geometry.mjs";
import { compatibleAdvancedFlags, resolveSelection, selectedValue, selectionUpdates, variantValue } from "./selection.mjs";

const hints = {
  cone: "Size is the cone length. Alt + mouse wheel adjusts its angle during placement (Shift for 15° steps).",
  trapezoid: "Size is the length, measured from the middle of the near edge to the far edge. Near and far widths are independent.",
  cross: "Size is the distance from the centre to each arm tip. Arm width is the thickness of both crossing bars.",
  star: "Size is the outer radius. Inner radius (%) controls the depth between the points.",
  ring: "Size is the outer radius. Leave the inner radius empty to use half the outer radius. The centre is excluded."
};

export const rootElement = (html) => html?.[0] ?? html;

function field(group, labelText, control) {
  const row = document.createElement("div");
  row.className = "form-group";
  const label = document.createElement("label");
  label.textContent = labelText;
  const fields = document.createElement("div");
  fields.className = "form-fields";
  fields.append(control);
  row.append(label, fields);
  group.append(row);
  return control;
}

export function buildControls({ options = {}, save, distance = 20, units = "scene units", showSelector = true, showHint = true }) {
  const group = document.createElement("div");
  group.className = "pf1-additional-templates";
  if (showSelector) {
    const select = document.createElement("select");
    select.setAttribute("aria-label", "Template Type");
    for (const [value, variant] of Object.entries(VARIANTS)) select.add(new Option(variant.label, value));
    select.value = options.variant ?? "cone";
    field(group, "Template Type", select);
    select.addEventListener("change", (event) => {
      event.stopImmediatePropagation();
      Promise.resolve(save("variant", select.value)).catch(reportError);
    });
  }
  const normalized = normalizeOptions(options, distance);
  const addNumber = (key, label, { min = 0, max, step = "any", placeholder } = {}) => {
    const input = document.createElement("input");
    input.type = "number";
    // These controls save through the document API; keep the parent form from
    // coercing a blank automatic radius to zero during an unrelated submission.
    input.dataset.patOption = key;
    input.dataset.dtype = "Number";
    input.min = String(min);
    if (max != null) input.max = String(max);
    input.step = String(step);
    input.value = key === "innerRadius" && (options[key] == null || options[key] === "") ? "" : normalized[key];
    input.setAttribute("aria-label", label);
    if (placeholder) input.placeholder = placeholder;
    field(group, label, input);
    input.addEventListener("change", (event) => {
      event.stopImmediatePropagation();
      if (!input.reportValidity()) return;
      const value = input.value === "" ? null : Number(input.value);
      Promise.resolve(save(key, value)).catch(reportError);
    });
  };
  switch (options.variant) {
    case "cone": addNumber("angle", "Cone angle (°)", { min: 1, max: 360, step: 1 }); break;
    case "trapezoid":
      addNumber("nearWidth", `Near width (${units})`);
      addNumber("farWidth", `Far width (${units})`);
      break;
    case "cross": addNumber("armWidth", `Arm width (${units})`, { min: 0.01 }); break;
    case "star":
      addNumber("points", "Star points", { min: 3, max: 32, step: 1 });
      addNumber("innerRatio", "Inner radius (%)", { min: 1, max: 99 });
      break;
    case "ring": addNumber("innerRadius", `Inner radius (${units})`, { placeholder: "Half the outer radius" }); break;
  }
  if (options.variant && !["ring", "cone", "trapezoid"].includes(options.variant)) addNumber("rotation", "Rotation offset (°)", { min: -360, max: 360 });
  if (showHint && hints[options.variant]) {
    const hint = document.createElement("p");
    hint.className = "hint";
    hint.textContent = `${hints[options.variant]} Widths and radii entered here use ${units}.`;
    group.append(hint);
  }
  return group;
}

function reportError(error) {
  console.error(`${MODULE_ID} |`, error);
  ui.notifications.error(`${MODULE_ID}: ${error.message}`);
}

/** Keep a valid named native select for the system's form serialization. */
export function installTypeSelector(native, value, save) {
  const select = native.cloneNode(true);
  select.removeAttribute("name");
  select.removeAttribute("style");
  select.removeAttribute("hidden");
  select.removeAttribute("aria-hidden");
  select.removeAttribute("tabindex");
  select.dataset.patTemplateType = "true";
  for (const [variant, data] of Object.entries(VARIANTS)) {
    if (variant !== "cone") select.add(new Option(data.label, variantValue(variant)));
  }
  select.value = value;
  if (native.id) native.removeAttribute("id");
  native.hidden = true;
  native.style.display = "none";
  native.tabIndex = -1;
  native.setAttribute("aria-hidden", "true");
  native.after(select);
  select.addEventListener("change", async (event) => {
    event.preventDefault();
    event.stopImmediatePropagation();
    const previous = native.value;
    native.value = resolveSelection(select.value).type;
    select.disabled = true;
    try { await save(select.value); }
    catch (error) { native.value = previous; select.value = value; reportError(error); }
    finally { select.disabled = false; }
  });
  return select;
}

export function filterAdvancedControls(root, variant, flags = {}) {
  const placement = compatibleAdvancedFlags(VARIANTS[variant].type, variant, flags).placementType;
  for (const input of root.querySelectorAll(`input[name="flags.${ADVANCED_ID}.placementType"]`)) {
    input.checked = input.value === placement;
  }
  if (["cross", "star", "ring"].includes(variant)) {
    root.querySelector(`input[name="flags.${ADVANCED_ID}.placementType"][value="splash"]`)?.closest("label")?.remove();
    root.querySelector(`[name="flags.${ADVANCED_ID}.areaType"]`)?.closest(".form-group")?.remove();
  }
  if (variant === "trapezoid") {
    const width = root.querySelector(`[name="flags.${ADVANCED_ID}.widthOverride"]`)?.closest(".optional-border");
    if (width) {
      const heading = width.previousElementSibling;
      if (heading?.matches(".form-group") && !heading.querySelector("input,select")) heading.remove();
      width.remove();
    }
  }
}

async function saveAction(sheet, update) {
  // Match PF1's action-sheet controls and retain the current form values.
  if (typeof sheet._getSubmitData === "function" && typeof sheet._updateObject === "function") {
    await sheet._updateObject(null, sheet._getSubmitData(update));
  } else await sheet.action.update(update);
  sheet.render();
}

export function renderActionControls(sheet, html) {
  const root = rootElement(html);
  const action = sheet.action;
  if (!root?.querySelector || !action || sheet.isEditable === false) return;
  root.querySelector(".pf1-additional-templates")?.remove();
  root.querySelector("[data-pat-template-type]")?.remove();
  const typeControl = root.querySelector('[name="measureTemplate.type"]');
  if (!typeControl) return;
  const options = getOptions(action);
  installTypeSelector(typeControl, selectedValue(action.measureTemplate.type, action.flags),
    (value) => saveAction(sheet, selectionUpdates(value, { flags: action.flags })));
  if (!options) return;
  const controls = buildControls({
    options, showSelector: false, showHint: false,
    units: canvas.scene?.grid.units || "scene units",
    save: (key, value) => saveAction(sheet, { [`flags.${MODULE_ID}.${key}`]: value })
  });
  const sizeRow = root.querySelector('[name="measureTemplate.size"]')?.closest(".form-group");
  (sizeRow ?? typeControl.closest(".form-group")).after(controls);
  const hint = sizeRow?.querySelector(".hint");
  if (hint) hint.textContent = hints[options.variant];
  filterAdvancedControls(root, options.variant, action.flags?.[ADVANCED_ID]);
}

export function renderTemplateControls(sheet, html) {
  const root = rootElement(html);
  const doc = sheet.document ?? sheet.object;
  if (!root?.querySelector || doc?.documentName !== "MeasuredTemplate" || sheet.isEditable === false) return;
  root.querySelector(".pf1-additional-templates")?.remove();
  root.querySelector("[data-pat-template-type]")?.remove();
  const native = root.querySelector('[name="t"]');
  if (!native) return;
  const options = getOptions(doc);
  installTypeSelector(native, selectedValue(doc.t, doc.flags), async (value) => {
    const update = selectionUpdates(value, { flags: doc.flags, measured: true });
    if (resolveSelection(value).variant === "cone") update.angle = normalizeOptions(options ?? {}).angle;
    await doc.update(update);
    sheet.render();
  });
  if (!options) return;
  const controls = buildControls({
    options, showSelector: false, distance: doc.distance,
    units: doc.parent?.grid.units || "scene units",
    save: async (key, value) => {
      await doc.update({ [`flags.${MODULE_ID}.${key}`]: value });
      sheet.render();
    }
  });
  const sizeRow = root.querySelector('[name="distance"]')?.closest(".form-group");
  (sizeRow ?? native.closest(".form-group")).after(controls);
  // The addon angle field controls adjustable cones; avoid a competing native angle field.
  if (getOptions(doc)?.variant === "cone") root.querySelector('[name="angle"]')?.closest(".form-group")?.remove();
  if (options.variant === "trapezoid") root.querySelector('[name="width"]')?.closest(".form-group")?.remove();
}
