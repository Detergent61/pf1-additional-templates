export const MODULE_ID = "pf1-additional-templates";
export const ADVANCED_ID = "ckl-advanced-templates-pf1";

export const VARIANTS = Object.freeze({
  cone: { label: "Cone", type: "cone" },
  trapezoid: { label: "Trapezoid", type: "ray" },
  cross: { label: "Cross", type: "circle" },
  star: { label: "Star", type: "circle" },
  ring: { label: "Ring", type: "circle" }
});

export function getOptions(document) {
  const options = document?.flags?.[MODULE_ID];
  if (Object.hasOwn(VARIANTS, options?.variant)) return options;
  if ((document?.t ?? document?.measureTemplate?.type) === "cone") {
    return { ...options, variant: "cone", angle: options?.angle ?? document.angle ?? 90 };
  }
  return null;
}

export function isCustom(document) {
  const options = getOptions(document);
  return !!options && options.variant !== "cone";
}
