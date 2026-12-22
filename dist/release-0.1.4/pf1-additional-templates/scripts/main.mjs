import { ADVANCED_ID, getOptions, MODULE_ID, VARIANTS } from "./constants.mjs";
import { normalizeOptions, validateOptions } from "./geometry.mjs";
import { customRotation, installCanvasWrappers } from "./canvas.mjs";
import { renderActionControls, renderTemplateControls } from "./sheets.mjs";
import { installSceneTool, openTemplateDialog } from "./tool.mjs";
import { compatibleAdvancedFlags } from "./selection.mjs";

let initialized = false;

export async function prepareTemplateData(templateData, action) {
  const options = getOptions(action) ?? getOptions(templateData);
  if (!options) return templateData;
  validateOptions(options, templateData.distance);
  const data = foundry.utils.deepClone(templateData);
  data.flags ??= {};
  data.flags[MODULE_ID] = foundry.utils.deepClone(options);
  data.t = VARIANTS[options.variant].type;
  data.flags[ADVANCED_ID] = compatibleAdvancedFlags(data.t, options.variant, data.flags[ADVANCED_ID]);
  if (options.variant === "cone") data.angle = normalizeOptions(options).angle;
  return data;
}

export async function fromData(wrapped, templateData, context = {}) {
  let data;
  try { data = await prepareTemplateData(templateData, context.action); }
  catch (error) { ui.notifications.warn(error.message); return null; }
  const options = getOptions(data);
  let placementContext = context;
  if (options) {
    // Upstream chooses the placement class from action.flags, rather than data.flags.
    // Supply the same compatible settings to both without modifying the saved action.
    const action = Object.create(context.action ?? null, {
      flags: { value: { ...context.action?.flags, [ADVANCED_ID]: data.flags[ADVANCED_ID] } }
    });
    placementContext = { ...context, action };
  }
  const template = await wrapped(data, placementContext);
  if (template && context.action) template.action = context.action;
  if (template && getOptions(template.document)?.variant === "cone") {
    // All three upstream cone placement classes set angle = 90 during initialization.
    template.document.angle = normalizeOptions(getOptions(template.document)).angle;
  }
  return template;
}

export function refreshUpdatedTemplate(doc) {
  if (!getOptions(doc) && !doc.object?._pf1AdditionalTemplates) return;
  const template = doc.object;
  if (!template) return;
  template._pf1AdditionalTemplates = !!getOptions(doc);
  // Flag-only updates do not trigger core's normal shape refresh.
  template.renderFlags.set({ refreshShape: true });
}

export function validateDocumentChange(doc, change) {
  const merged = foundry.utils.mergeObject(doc.toObject(), foundry.utils.expandObject(change), { inplace: false });
  const options = getOptions(merged);
  if (!options) return;
  const selectedVariant = foundry.utils.getProperty(change, `flags.${MODULE_ID}.variant`)
    ?? change[`flags.${MODULE_ID}.variant`];
  if (change.t != null && change.t !== VARIANTS[options.variant].type && selectedVariant == null) {
    // Respect a native type change made by another sheet or macro.
    foundry.utils.setProperty(change, `flags.${MODULE_ID}.variant`, "");
    return;
  }
  try {
    validateOptions(options, merged.distance);
    const flagAngle = foundry.utils.getProperty(change, `flags.${MODULE_ID}.angle`)
      ?? change[`flags.${MODULE_ID}.angle`];
    if (options.variant === "cone") {
      if (flagAngle != null) change.angle = normalizeOptions(options).angle;
      else if (change.angle != null) foundry.utils.setProperty(change, `flags.${MODULE_ID}.angle`, change.angle);
    }
    change.t = VARIANTS[options.variant].type;
    const advanced = compatibleAdvancedFlags(change.t, options.variant, merged.flags?.[ADVANCED_ID]);
    foundry.utils.setProperty(change, `flags.${ADVANCED_ID}.placementType`, advanced.placementType);
    foundry.utils.setProperty(change, `flags.${ADVANCED_ID}.movesWithToken`, advanced.movesWithToken ?? false);
  } catch (error) {
    ui.notifications.warn(error.message);
    return false;
  }
}

export function initialize() {
  if (initialized) return;
  const advanced = game.modules.get(ADVANCED_ID)?.api;
  if (game.system.id !== "pf1" || !advanced?.AbilityTemplateAdvanced || !advanced?.MeasuredTemplatePFAdvanced
    || !globalThis.libWrapper) {
    ui.notifications.error("PF1 Additional Templates requires PF1, Advanced Templates PF1 3.1.3, and libWrapper.");
    return;
  }
  // Stable property paths for libWrapper; these reference the upstream classes without replacing them.
  CONFIG.PF1AdditionalTemplates = {
    AbilityTemplateAdvanced: advanced.AbilityTemplateAdvanced,
    MeasuredTemplatePFAdvanced: advanced.MeasuredTemplatePFAdvanced,
    CircleSelf: advanced.ability.circles.CircleSelf
  };
  const register = (path, handler) => libWrapper.register(MODULE_ID, path, handler, "MIXED");
  register("CONFIG.PF1AdditionalTemplates.AbilityTemplateAdvanced.fromData", fromData);
  installCanvasWrappers(register, "CONFIG.PF1AdditionalTemplates.MeasuredTemplatePFAdvanced.prototype");
  register("CONFIG.PF1AdditionalTemplates.AbilityTemplateAdvanced.prototype._onRotate", function (wrapped, event) {
    if (!customRotation(this, event)) return wrapped(event);
  });
  register("CONFIG.PF1AdditionalTemplates.CircleSelf.prototype.drawPreview", async function (wrapped, ...args) {
    const result = await wrapped(...args);
    if (getOptions(this.document)) await this.targetIfEnabled({ broadcast: true, force: true });
    return result;
  });
  Hooks.on("renderItemActionSheet", renderActionControls);
  Hooks.on("renderMeasuredTemplateConfig", renderTemplateControls);
  Hooks.on("preUpdateMeasuredTemplate", validateDocumentChange);
  Hooks.on("updateMeasuredTemplate", refreshUpdatedTemplate);
  Hooks.on("drawMeasuredTemplate", (template) => { template._pf1AdditionalTemplates = !!getOptions(template.document); });
  for (const template of canvas.templates?.placeables ?? []) {
    template._pf1AdditionalTemplates = !!getOptions(template.document);
    if (template._pf1AdditionalTemplates) template.renderFlags.set({ refreshShape: true });
  }
  game.modules.get(MODULE_ID).api = { preview, configure, open: () => openTemplateDialog(preview), variants: VARIANTS };
  initialized = true;
  console.info(`${MODULE_ID} | Additional template variants ready`);
}

export async function configure(document, options) {
  if (document.documentName !== "MeasuredTemplate") throw new Error("Expected a MeasuredTemplate document.");
  validateOptions(options, document.distance);
  if (!VARIANTS[options.variant]) throw new Error("Unknown template variant.");
  return document.update({ [`flags.${MODULE_ID}`]: options, t: VARIANTS[options.variant].type });
}

/** Preview a standalone template through Advanced Templates, with normal confirm/cancel controls. */
export async function preview({ variant = "cone", distance = 20, placement = "grid", color, ...options } = {}) {
  if (!canvas.scene) throw new Error("Open a scene before placing a template.");
  if (!VARIANTS[variant]) throw new Error("Unknown template variant.");
  const flags = { ...options, variant };
  validateOptions(flags, distance);
  const token = canvas.tokens.controlled[0];
  const type = VARIANTS[variant].type;
  const placementType = placement === "self" ? "self"
    : placement === "system" ? "useSystem" : type === "circle" ? "grid" : "selectTargetSquare";
  const action = { flags: { [MODULE_ID]: flags, [ADVANCED_ID]: { placementType } } };
  const template = await game.modules.get(ADVANCED_ID).api.AbilityTemplateAdvanced.fromData({
    _id: foundry.utils.randomID(), t: type, distance, user: game.user.id,
    fillColor: color ?? game.user.color,
    flags: { [ADVANCED_ID]: { placementType, tokenId: token?.id } }
  }, { action });
  if (!template) return null;
  let result;
  // Upstream uses an empty rejection to signal right-click cancellation.
  try { result = await template.drawPreview(); }
  catch (error) { if (error != null) throw error; return null; }
  return result?.result ? result.place() : null;
}

// Advanced Templates publishes its API in a ready callback registered during pf1PostInit.
// Defer until the entire synchronous ready-hook dispatch has finished.
// Register the toolbar hook before Foundry builds the initial scene controls.
installSceneTool(() => openTemplateDialog(preview));
Hooks.once("ready", () => queueMicrotask(() => {
  try { initialize(); }
  catch (error) {
    console.error(`${MODULE_ID} | Initialization failed`, error);
    ui.notifications.error(`PF1 Additional Templates could not initialize: ${error.message}`);
  }
}));
