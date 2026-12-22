import { MODULE_ID, VARIANTS, getOptions } from "./constants.mjs";
import { createGeometry, validateOptions } from "./geometry.mjs";
import { smoothAreaTemplates } from "./settings.mjs";

/** Build one native shape per area, preserving PF1's count/undo/cancel semantics. */
export function createShape(options, distance, { pixelsPerUnit = 1, origin = { x: 0, y: 0 }, direction = 0, gridBased = true } = {}) {
  if (!Object.hasOwn(VARIANTS, options.variant)) throw new Error("Unknown area shape.");
  if (!Number.isFinite(pixelsPerUnit) || pixelsPerUnit <= 0) throw new Error("Invalid scene distance scale.");
  const o = validateOptions(options, distance);
  const radius = distance * pixelsPerUnit;
  const common = { x: origin.x, y: origin.y, hole: false };
  if (o.variant === "circle") return { ...common, type: "circle", radius, gridBased };
  if (o.variant === "cone") return {
    ...common, type: "cone", radius, angle: o.angle, rotation: direction,
    curvature: "round", gridBased
  };
  if (o.variant === "ring") return {
    ...common, type: "ring", radius, innerWidth: (distance - o.innerRadius) * pixelsPerUnit,
    outerWidth: 0, gridBased
  };
  if (o.variant === "ellipse") return {
    ...common, type: "ellipse", radiusX: radius, radiusY: o.radiusY * pixelsPerUnit,
    rotation: direction + o.rotation, gridBased
  };
  if (o.variant === "rectangle") return {
    ...common, type: "rectangle", width: radius, height: o.width * pixelsPerUnit,
    anchorX: 0, anchorY: 0, rotation: direction + o.rotation, gridBased
  };
  if (o.variant === "line") return {
    ...common, type: "line", length: radius, width: o.width * pixelsPerUnit,
    rotation: direction + o.rotation, gridBased
  };
  const geometry = createGeometry(o, distance, direction, pixelsPerUnit);
  return {
    type: "polygon", hole: false, origin: { ...origin },
    points: geometry.points.flatMap((p) => [p.x + origin.x, p.y + origin.y])
  };
}

/** PF1 hook: size has already been rolled and converted to scene pixels. */
export function configureActionRegion(use, data, placement) {
  let options = getOptions(use.action);
  const smooth = smoothAreaTemplates();
  const selfOrigin = use.action.areaTemplate.origin?.self && use.token;
  if (!options && !smooth && !selfOrigin) return;
  options ??= { variant: use.action.areaTemplate.type };
  if (["line", "rectangle"].includes(options.variant)
    && use.action.flags?.[MODULE_ID]?.variant !== options.variant && !selfOrigin && !smooth) return;
  const original = data.shapes[0];
  const pixelsPerUnit = canvas.dimensions.distancePixels;
  const distance = (original.radius ?? original.length ?? original.width) / pixelsPerUnit;
  // Keep PF1's default line width in the scene's unit system (including metric).
  if (options.variant === "line" && options.width == null) options = { ...options, width: original.width / pixelsPerUnit };
  const shape = createShape(options, distance, { pixelsPerUnit, gridBased: smooth ? false : original.gridBased });
  // PF1 auto-places self-origin circles. Keep the custom area centred on the token
  // instead of expanding the circle from its footprint as a native emanation.
  data.shapes[0] = shape;
  data.flags ??= {};
  data.flags[MODULE_ID] = { ...structuredClone(options), distance, schema: 2 };
  if (smooth) data.highlightMode = "shapes";
  const upstream = placement.onRotate;
  placement.onRotate = (context) => rotatePlacement(context, options, upstream);
  if (selfOrigin) {
    const origin = tokenOrigin(use.token);
    // Rectangles have a corner origin by default; self-origin rectangles are centred.
    if (shape.type === "rectangle") shape.anchorX = shape.anchorY = 0.5;
    moveShapeData(shape, origin);
    if (use.action.areaTemplate.expansion === "emanation") data.attachment = { token: use.token.id };
    let facing = 0;
    const directional = ["cone", "line", "trapezoid"].includes(options.variant);
    placement.onMove = ({ shape: current, position, snap }) => {
      if (directional) {
        const dx = position.x - origin.x, dy = position.y - origin.y;
        if (dx || dy) {
          let angle = Math.atan2(dy, dx) * 180 / Math.PI;
          if (snap) angle = Math.round(angle / 5) * 5;
          current.rotate(angle - facing);
          facing = angle;
        }
      }
      current.move(origin, { snap: false });
      return false;
    };
    // The pointer controls anchored facing; Alt+wheel still adjusts cone sweep.
    const rotate = placement.onRotate;
    placement.onRotate = (context) => {
      if (directional && !(options.variant === "cone" && context.event.altKey)) return false;
      return rotate(context);
    };
  }
}

export function tokenOrigin(token) {
  const point = token.getCenterPoint?.() ?? token.object?.center ?? token.center ?? token.getMovementOrigin(token._source);
  return { x: point.x, y: point.y };
}

export function moveShapeData(shape, origin) {
  if (shape.type === "polygon") {
    const old = shape.origin ?? { x: 0, y: 0 };
    shape.points = shape.points.map((v, i) => v + (i % 2 ? origin.y - old.y : origin.x - old.x));
    shape.origin = { ...origin };
  } else { shape.x = origin.x; shape.y = origin.y; }
}

/** Keep per-shape options attached to polygons when native editors reorder/delete them. */
export function reconcileShapeOptions(document, change) {
  const namespace = document.flags?.[MODULE_ID];
  if (!namespace?.byShape || !Array.isArray(change.shapes)) return;
  if (Object.keys(change).some((key) => key.startsWith(`flags.${MODULE_ID}`))
    || change.flags?.[MODULE_ID]) return;
  const old = document.toObject().shapes;
  const used = new Set(), matches = new Map();
  // Match unmodified shapes first, including reordered shapes and deletion survivors.
  change.shapes.forEach((shape, index) => {
    const json = JSON.stringify(shape);
    const previous = old.findIndex((s, i) => !used.has(i) && JSON.stringify(s) === json);
    if (previous >= 0) { used.add(previous); matches.set(index, previous); }
  });
  // Native move/scale/rotation updates preserve the remaining shape order.
  change.shapes.forEach((shape, index) => {
    if (matches.has(index)) return;
    if (!used.has(index) && old[index]?.type === shape.type) { used.add(index); matches.set(index, index); }
  });
  const byShape = {};
  for (const [index, previous] of matches) if (namespace.byShape[previous]) byShape[index] = namespace.byShape[previous];
  for (const key of Object.keys(namespace.byShape)) if (!(key in byShape)) byShape[`-=${key}`] = null;
  change[`flags.${MODULE_ID}.byShape`] = byShape;
}

export function rotatePlacement(context, options, upstream) {
  const { event, shape } = context;
  // Retain the user's Ctrl/Command-wheel preference without replacing layer events.
  if (event.ctrlKey || event.metaKey) return false;
  const delta = Math.sign(event.delta ?? event.deltaY ?? 0);
  if (options.variant === "cone" && event.altKey) {
    shape.updateSource({ angle: Math.min(360, Math.max(1, shape.angle + delta * (event.shiftKey ? 15 : 5))) });
    return false;
  }
  if (options.variant === "ring") return false;
  if (options.variant === "cone" && upstream) return upstream(context);
  shape.rotate(delta * (event.shiftKey ? 15 : 5));
  return false;
}

/** Read current native geometry so editing dimensions retains movement/rotation/scale. */
export function readRegionParameters(document, index = 0) {
  const namespace = document.flags?.[MODULE_ID];
  const flags = namespace?.byShape ? namespace.byShape[index] : namespace;
  if (!Object.hasOwn(VARIANTS, flags?.variant) || !document.shapes[index]) return null;
  const shape = document.shapes[index];
  const pixelsPerUnit = document.parent.dimensions.distancePixels;
  const origin = { ...shape.origin };
  if (shape.type === "cone") return {
    ...flags, variant: "cone", distance: shape.radius / pixelsPerUnit, angle: shape.angle,
    direction: shape.rotation, origin
  };
  if (shape.type === "ring") return {
    ...flags, variant: "ring", distance: (shape.radius + shape.outerWidth) / pixelsPerUnit,
    innerRadius: Math.max(0, shape.radius - shape.innerWidth) / pixelsPerUnit, direction: 0, origin
  };
  if (["ellipse", "rectangle", "line"].includes(shape.type)) return {
    ...flags, variant: shape.type,
    distance: (shape.radiusX ?? shape.length ?? shape.width) / pixelsPerUnit,
    ...(shape.type === "ellipse" ? { radiusY: shape.radiusY / pixelsPerUnit }
      : { width: (shape.type === "rectangle" ? shape.height : shape.width) / pixelsPerUnit }),
    direction: shape.rotation - (flags.rotation ?? 0), origin
  };
  // Also supports core-converted legacy circles and lines, via explicit configure().
  if (shape.type !== "polygon") return {
    ...flags, distance: (shape.radius ?? shape.length) / pixelsPerUnit,
    direction: shape.rotation ?? 0, origin
  };
  return readPolygonParameters(shape, flags, pixelsPerUnit);
}

/** Decode actual vertices, including independent dimension edits and native transforms. */
export function readPolygonParameters(shape, flags, pixelsPerUnit) {
  const points = shape.points;
  const origin = { ...shape.origin };
  const point = (i) => ({ x: points[i * 2], y: points[i * 2 + 1] });
  const length = (a, b) => Math.hypot(b.x - a.x, b.y - a.y);
  const middle = (a, b) => ({ x: (a.x + b.x) / 2, y: (a.y + b.y) / 2 });
  const result = { ...flags, origin };
  let angle;
  if (flags.variant === "cross" && points.length === 24) {
    const top = middle(point(0), point(1));
    result.distance = length(origin, top) / pixelsPerUnit;
    result.armWidth = length(point(0), point(1)) / pixelsPerUnit;
    angle = Math.atan2(point(1).y - point(0).y, point(1).x - point(0).x) * 180 / Math.PI;
  } else if (flags.variant === "trapezoid" && points.length === 8) {
    const near = middle(point(0), point(3)), far = middle(point(1), point(2));
    result.distance = length(near, far) / pixelsPerUnit;
    result.nearWidth = length(point(0), point(3)) / pixelsPerUnit;
    result.farWidth = length(point(1), point(2)) / pixelsPerUnit;
    angle = Math.atan2(far.y - near.y, far.x - near.x) * 180 / Math.PI;
  } else if (flags.variant === "star" && points.length >= 12 && points.length % 4 === 0) {
    const count = points.length / 4;
    let outer = 0, inner = 0;
    for (let i = 0; i < count; i++) {
      outer += length(origin, point(i * 2));
      inner += length(origin, point(i * 2 + 1));
    }
    result.points = count;
    result.distance = outer / count / pixelsPerUnit;
    result.innerRatio = outer > 0 ? inner / outer * 100 : 50;
    angle = Math.atan2(point(0).y - origin.y, point(0).x - origin.x) * 180 / Math.PI + 90;
  } else return null;
  result.direction = angle - (flags.variant === "trapezoid" ? 0 : (flags.rotation ?? 0));
  return result.distance > 0 ? result : null;
}

export async function configure(document, options = {}, { index, hole } = {}) {
  if (document.documentName !== "Region") throw new Error("Expected a Region document.");
  if (index == null && document.shapes.length !== 1) throw new Error("Configure requires a single additional area shape or a shape index.");
  index ??= 0;
  const current = readRegionParameters(document, index);
  if (!current) throw new Error("Configure requires a single additional area shape.");
  const parameters = { ...current, ...options };
  const { distance, direction, origin, schema, ...flags } = parameters;
  const shape = createShape(flags, distance, {
    pixelsPerUnit: document.parent.dimensions.distancePixels, origin, direction,
    gridBased: document.shapes[index].gridBased ?? false
  });
  shape.hole = hole ?? document.shapes[index].hole ?? false;
  if (shape.type === "rectangle") {
    shape.anchorX = document.shapes[index].anchorX;
    shape.anchorY = document.shapes[index].anchorY;
  }
  const shapes = document.shapes.map((s) => s.toObject ? s.toObject() : structuredClone(s));
  shapes[index] = shape;
  const metadata = { ...flags, distance, schema: 2 };
  const namespace = document.flags?.[MODULE_ID] ?? {};
  const byShape = { ...namespace.byShape };
  if (!namespace.byShape && namespace.variant) for (let i = 0; i < shapes.length; i++) byShape[i] = { ...namespace };
  byShape[index] = metadata;
  return document.update({ shapes, [`flags.${MODULE_ID}`]: { ...namespace, ...(shapes.length === 1 ? metadata : {}), byShape } });
}

export async function preview({ variant = "cone", distance = 20, placement = "grid", color, gridBased = false, ...options } = {}) {
  if (!canvas.scene) throw new Error("Open a scene before placing an area.");
  const token = canvas.tokens.controlled[0];
  if (placement === "self" && !token) throw new Error("Select a token for self placement.");
  const flags = { ...options, variant };
  const shape = createShape(flags, distance, { pixelsPerUnit: canvas.dimensions.distancePixels, gridBased });
  const data = {
    name: VARIANTS[variant].label, shapes: [shape], color: color ?? game.user.color,
    levels: [canvas.level.id], visibility: CONST.REGION_VISIBILITY.ALWAYS,
    restriction: { enabled: true, type: "move" }, highlightMode: gridBased ? "coverage" : "shapes", displayMeasurements: false,
    ownership: { [game.user.id]: CONST.DOCUMENT_OWNERSHIP_LEVELS.OWNER },
    flags: { [MODULE_ID]: { ...flags, distance, schema: 2 } }
  };
  if (placement === "self") {
    if (shape.type === "rectangle") shape.anchorX = shape.anchorY = 0.5;
    const document = new CONFIG.Region.documentClass(data, { parent: canvas.scene });
    document.shapes[0].move(tokenOrigin(token.document ?? token), { snap: false });
    return CONFIG.Region.documentClass.create(document.toObject(), { parent: canvas.scene });
  }
  return canvas.regions.placeRegion(data, { onRotate: (context) => rotatePlacement(context, flags) });
}
