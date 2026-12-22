import { ADVANCED_ID, getOptions, MODULE_ID, VARIANTS } from "./constants.mjs";

const PREFIX = `${MODULE_ID}:`;
const NATIVE_TYPES = new Set(["", "circle", "cone", "ray", "line", "rect"]);
const CIRCLE_PLACEMENTS = ["grid", "self", "useSystem"];
const DIRECTIONAL_PLACEMENTS = ["selectTargetSquare", "self", "useSystem"];

export const variantValue = (variant) => variant === "cone" ? "cone" : `${PREFIX}${variant}`;

export function resolveSelection(value) {
  if (value === "cone") return { variant: "cone", type: "cone" };
  if (value.startsWith(PREFIX)) {
    const variant = value.slice(PREFIX.length);
    if (Object.hasOwn(VARIANTS, variant)) return { variant, type: VARIANTS[variant].type };
  } else if (NATIVE_TYPES.has(value)) return { variant: "", type: value };
  throw new Error("Unknown template type.");
}

export function selectedValue(type, flags) {
  const options = getOptions({ flags });
  return options ? variantValue(options.variant) : type ?? "";
}

export function compatibleAdvancedFlags(type, variant, flags = {}) {
  const result = { ...flags };
  const circle = type === "circle";
  const allowed = circle ? (variant ? CIRCLE_PLACEMENTS : [...CIRCLE_PLACEMENTS, "splash"])
    : type === "rect" ? ["centered"] : DIRECTIONAL_PLACEMENTS;
  if (!allowed.includes(result.placementType)) result.placementType = allowed[0];
  if (!circle || result.placementType !== "self") result.movesWithToken = false;
  return result;
}

/** UI-only custom values are never written into Foundry's native shape enum. */
export function selectionUpdates(value, { flags = {}, measured = false } = {}) {
  const { variant, type } = resolveSelection(value);
  const advanced = compatibleAdvancedFlags(type, variant, flags[ADVANCED_ID]);
  return {
    [measured ? "t" : "measureTemplate.type"]: type,
    [`flags.${MODULE_ID}.variant`]: variant,
    [`flags.${ADVANCED_ID}.placementType`]: advanced.placementType,
    [`flags.${ADVANCED_ID}.movesWithToken`]: advanced.movesWithToken ?? false
  };
}
