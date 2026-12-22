export const MODULE_ID = "pf1-additional-templates";
// Keep native action types so PF1 can evaluate size, count, duration, and origin.
export const VARIANTS = Object.freeze({
  circle: { label: "Circle", type: "circle" },
  cone: { label: "Cone", type: "cone" },
  trapezoid: { label: "Trapezoid", type: "line" },
  cross: { label: "Cross", type: "circle" },
  star: { label: "Star", type: "circle" },
  ring: { label: "Ring", type: "circle" },
  ellipse: { label: "Ellipse", type: "circle" },
  rectangle: { label: "Rectangle", type: "rectangle" },
  line: { label: "Line", type: "line" }
});

export function getOptions(action) {
  const type = action?.areaTemplate?.type;
  const options = action?.flags?.[MODULE_ID];
  if (Object.hasOwn(VARIANTS, options?.variant) && VARIANTS[options.variant].type === type) return options;
  return ["cone", "rectangle", "line"].includes(type) ? { variant: type } : null;
}

export const variantValue = (variant) => `additional:${variant}`;
export function selectionUpdates(value) {
  const variant = value.startsWith("additional:") ? value.slice(11) : ["cone", "rectangle", "line"].includes(value) ? value : "";
  if (variant && !Object.hasOwn(VARIANTS, variant)) throw new Error("Unknown area shape.");
  return {
    "areaTemplate.type": variant ? VARIANTS[variant].type : value,
    [`flags.${MODULE_ID}.variant`]: variant
  };
}
