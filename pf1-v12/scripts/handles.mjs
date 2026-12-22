import { MODULE_ID } from "./constants.mjs";
import { normalizeOptions, rotatePoint } from "./geometry.mjs";
import { createShape, readPolygonParameters } from "./regions.mjs";

const CUSTOM = new Set(["cross", "trapezoid", "star"]);
const HANDLE_PATCH = Symbol.for(`${MODULE_ID}.dimensionHandles`);
const pending = new WeakMap();

export function shapeParameters(shape) {
  const document = shape.parent;
  if (document?.documentName !== "Region" || shape.type !== "polygon") return null;
  const namespace = document.flags?.[MODULE_ID];
  const flags = namespace?.byShape ? namespace.byShape[shape._index] : namespace;
  if (!CUSTOM.has(flags?.variant)) return null;
  return readPolygonParameters(shape, flags, document.parent.dimensions.distancePixels);
}

export function customHandles(shape) {
  const p = shapeParameters(shape);
  if (!p) return null;
  const o = normalizeOptions(p, p.distance);
  const scale = shape.parent.parent.dimensions.distancePixels;
  const angle = p.direction + o.rotation;
  const handle = (x, y) => {
    const point = rotatePoint({ x: x * scale, y: y * scale }, angle);
    return { position: { x: p.origin.x + point.x, y: p.origin.y + point.y },
      rotation: (angle + Math.atan2(y, x) * 180 / Math.PI) * Math.PI / 180, visible: true };
  };
  const translate = handle(0, 0);
  if (p.variant === "cross") return {
    translate, scaleX: handle(p.distance, 0),
    scaleY: handle((p.distance + o.armWidth / 2) / 2, -o.armWidth / 2), rotate: handle(0, -p.distance)
  };
  if (p.variant === "trapezoid") return {
    translate, scaleX: handle(p.distance, 0), scaleY: handle(0, -o.nearWidth / 2),
    inset: handle(p.distance, -o.farWidth / 2), rotate: handle(p.distance, o.farWidth / 2)
  };
  const innerAngle = (-90 + 180 / o.points) * Math.PI / 180;
  const nextTip = (-90 + 360 / o.points) * Math.PI / 180;
  const inner = p.distance * o.innerRatio / 100;
  return {
    translate, scaleX: handle(0, -p.distance),
    inset: handle(inner * Math.cos(innerAngle), inner * Math.sin(innerAngle)),
    rotate: handle(p.distance * Math.cos(nextTip), p.distance * Math.sin(nextTip))
  };
}

/** Only change the selected dimension. Geometry remains native polygon data. */
export function moveCustomHandle(shape, name, destination, { snap = false } = {}) {
  const p = shapeParameters(shape);
  if (!p || name === "translate") return false;
  const handles = customHandles(shape);
  if (!handles[name]) return false;
  const o = normalizeOptions(p, p.distance);
  const scale = shape.parent.parent.dimensions.distancePixels;
  const angle = p.direction + o.rotation;
  const local = rotatePoint({ x: destination.x - p.origin.x, y: destination.y - p.origin.y }, -angle);
  const size = (pixels, normal = 0) => shape._calculateSize(Math.max(0, pixels),
    (angle + normal) * Math.PI / 180, { snap, allowZero: true }) / scale;
  const update = { ...p };
  if (name === "rotate") {
    const h = handles.rotate.position;
    const reference = Math.atan2(h.y - p.origin.y, h.x - p.origin.x) * 180 / Math.PI - angle;
    let direction = Math.atan2(destination.y - p.origin.y, destination.x - p.origin.x) * 180 / Math.PI - reference;
    if (snap) direction = shape._getSnappedRotation(direction);
    update.direction = direction - o.rotation;
  } else if (p.variant === "cross") {
    if (name === "scaleX") update.distance = Math.max(o.armWidth / 2, size(local.x), 0.01);
    if (name === "scaleY") update.armWidth = Math.min(p.distance * 2, Math.max(0.01, size(-local.y * 2, -90)));
  } else if (p.variant === "trapezoid") {
    if (name === "scaleX") update.distance = Math.max(0.01, size(local.x));
    if (name === "scaleY") update.nearWidth = Math.max(o.farWidth ? 0 : 0.01, size(-local.y * 2, -90));
    if (name === "inset") update.farWidth = Math.max(o.nearWidth ? 0 : 0.01, size(-local.y * 2, -90));
  } else if (p.variant === "star") {
    const inner = p.distance * o.innerRatio / 100;
    if (name === "scaleX") {
      update.distance = Math.min(inner / 0.01, Math.max(inner / 0.99, 0.01, size(-local.y, -90)));
      update.innerRatio = inner / update.distance * 100;
    }
    if (name === "inset") {
      const a = (-90 + 180 / o.points) * Math.PI / 180;
      const radius = size(local.x * Math.cos(a) + local.y * Math.sin(a), a * 180 / Math.PI);
      update.innerRatio = Math.max(1, Math.min(99, radius / p.distance * 100));
    }
  }
  const data = createShape(update, update.distance, { pixelsPerUnit: scale, origin: p.origin, direction: update.direction });
  data.hole = shape.hole;
  shape.updateSource(data);
  pending.set(shape, update);
  return true;
}

export function handleDropUpdate(document, shape, data) {
  const p = pending.get(shape);
  if (!p) return data;
  const { origin, direction, byShape: ignored, ...metadata } = p;
  metadata.schema = 2;
  const namespace = document.flags?.[MODULE_ID] ?? {};
  const byShape = { ...namespace.byShape };
  if (!namespace.byShape && namespace.variant) {
    for (let i = 0; i < document.shapes.length; i++) byShape[i] = { ...namespace };
  }
  byShape[shape._index] = metadata;
  return { ...data, [`flags.${MODULE_ID}`]: { ...namespace,
    ...(document.shapes.length === 1 ? metadata : {}), byShape } };
}

export function installShapeHandles(Polygon = foundry.data.PolygonShapeData,
  Controls = foundry.canvas.containers.ShapeControls) {
  if (Polygon.prototype._createControlHandles[HANDLE_PATCH]) return;
  const create = Polygon.prototype._createControlHandles;
  const move = Polygon.prototype.moveControlHandle;
  const drop = Controls.prototype._prepareDragDropUpdate;
  const refresh = Controls.prototype._refresh;
  function createControlHandles(...args) { return customHandles(this) ?? create.apply(this, args); }
  Object.defineProperty(createControlHandles, HANDLE_PATCH, { value: true });
  Polygon.prototype._createControlHandles = createControlHandles;
  Polygon.prototype.moveControlHandle = function (name, destination, options) {
    if (!moveCustomHandle(this, name, destination, options)) return move.call(this, name, destination, options);
  };
  Controls.prototype._prepareDragDropUpdate = function (event) {
    const result = drop.call(this, event);
    if (this.document?.documentName !== "Region") return result;
    const shape = event.interactionData.shape;
    if (Array.isArray(result)) return [handleDropUpdate(this.document, shape, result[0]), result[1]];
    return handleDropUpdate(this.document, shape, result);
  };
  Controls.prototype._refresh = function (...args) {
    // Native Region controls only rebuild when the stored shape type changes.
    // Reordering custom polygons can also change the required set of handles.
    if (this.document?.documentName === "Region" && this.shape.type === "polygon") {
      const names = Object.keys(this.shape.controlHandles);
      const handles = this.handles.children;
      if (names.length !== handles.length || handles.some(h => !names.includes(h.name))) {
        this.draw();
        return;
      }
    }
    return refresh.apply(this, args);
  };
}
