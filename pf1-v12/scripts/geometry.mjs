// Geometry uses scene distance units. Only the canvas adapter converts to pixels.
const EPSILON = 1e-8;
export const radians = (degrees) => degrees * Math.PI / 180;

export function numberOr(value, fallback) {
  return value === "" || value == null || !Number.isFinite(Number(value)) ? fallback : Number(value);
}

export function normalizeOptions(options = {}, distance = 20) {
  const radius = Math.max(0, numberOr(distance, 20));
  return {
    variant: options.variant,
    angle: Math.min(360, Math.max(1, numberOr(options.angle, 90))),
    nearWidth: Math.max(0, numberOr(options.nearWidth, 5)),
    farWidth: Math.max(0, numberOr(options.farWidth, 15)),
    armWidth: Math.max(0.01, numberOr(options.armWidth, 5)),
    points: Math.min(32, Math.max(3, Math.round(numberOr(options.points, 5)))),
    innerRatio: Math.min(99, Math.max(1, numberOr(options.innerRatio, 50))),
    innerRadius: Math.max(0, numberOr(options.innerRadius, radius / 2)),
    width: Math.max(0.01, numberOr(options.width, options.variant === "line" ? 5 : radius)),
    radiusY: Math.max(0.01, numberOr(options.radiusY, radius)),
    rotation: options.variant === "trapezoid" ? 0 : numberOr(options.rotation, 0)
  };
}

export function validateOptions(options, distance) {
  const size = Number(distance);
  if (!Number.isFinite(size) || size <= 0) throw new Error("Template size must be greater than zero.");
  const normalized = normalizeOptions(options, size);
  if (normalized.variant === "ring" && normalized.innerRadius >= size) {
    throw new Error("The ring's inner radius must be smaller than its outer radius.");
  }
  if (normalized.variant === "trapezoid" && normalized.nearWidth === 0 && normalized.farWidth === 0) {
    throw new Error("At least one trapezoid width must be greater than zero.");
  }
  return normalized;
}

export function rotatePoint(point, degrees) {
  const angle = radians(degrees);
  const cos = Math.cos(angle), sin = Math.sin(angle);
  return { x: point.x * cos - point.y * sin, y: point.x * sin + point.y * cos };
}

function onSegment(point, a, b) {
  const cross = (point.x - a.x) * (b.y - a.y) - (point.y - a.y) * (b.x - a.x);
  if (Math.abs(cross) > EPSILON) return false;
  return point.x >= Math.min(a.x, b.x) - EPSILON && point.x <= Math.max(a.x, b.x) + EPSILON
    && point.y >= Math.min(a.y, b.y) - EPSILON && point.y <= Math.max(a.y, b.y) + EPSILON;
}

export function polygonContains(points, point) {
  let inside = false;
  for (let i = 0, j = points.length - 1; i < points.length; j = i++) {
    const a = points[j], b = points[i];
    if (onSegment(point, a, b)) return true;
    if ((a.y > point.y) !== (b.y > point.y)
      && point.x < (b.x - a.x) * (point.y - a.y) / (b.y - a.y) + a.x) inside = !inside;
  }
  return inside;
}

export function createGeometry(options, distance, direction = 0, pixelsPerUnit = 1) {
  const o = normalizeOptions(options, distance);
  const radius = Math.max(0, Number(distance) || 0);
  const rotation = numberOr(direction, 0) + o.rotation;
  let points;
  if (o.variant === "ring") {
    const outer = radius * pixelsPerUnit;
    const inner = Math.min(o.innerRadius, radius) * pixelsPerUnit;
    return {
      kind: "ring", outer, inner,
      bounds: { x: -outer, y: -outer, width: outer * 2, height: outer * 2 },
      contains(x, y) {
        const length = Math.hypot(x, y);
        return length <= outer + EPSILON && length >= inner - EPSILON;
      }
    };
  }
  switch (o.variant) {
    case "trapezoid":
      points = [
        { x: 0, y: -o.nearWidth / 2 }, { x: radius, y: -o.farWidth / 2 },
        { x: radius, y: o.farWidth / 2 }, { x: 0, y: o.nearWidth / 2 }
      ];
      break;
    case "cross": {
      const w = Math.min(o.armWidth / 2, radius);
      points = [[-w, -radius], [w, -radius], [w, -w], [radius, -w], [radius, w], [w, w],
        [w, radius], [-w, radius], [-w, w], [-radius, w], [-radius, -w], [-w, -w]]
        .map(([x, y]) => ({ x, y }));
      break;
    }
    case "star":
      points = Array.from({ length: o.points * 2 }, (_, i) => {
        const angle = radians(-90 + i * 180 / o.points);
        const r = i % 2 === 0 ? radius : radius * o.innerRatio / 100;
        return { x: Math.cos(angle) * r, y: Math.sin(angle) * r };
      });
      break;
    default:
      throw new Error(`Unsupported custom template variant: ${o.variant}`);
  }
  points = points.map((p) => rotatePoint(p, rotation))
    .map((p) => ({ x: p.x * pixelsPerUnit, y: p.y * pixelsPerUnit }));
  const xs = points.map((p) => p.x), ys = points.map((p) => p.y);
  const x = Math.min(...xs), y = Math.min(...ys);
  return {
    kind: "polygon", points,
    bounds: { x, y, width: Math.max(...xs) - x, height: Math.max(...ys) - y },
    contains(x, y) { return polygonContains(points, { x, y }); }
  };
}
