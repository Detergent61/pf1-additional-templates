import { ADVANCED_ID, getOptions, isCustom, MODULE_ID } from "./constants.mjs";
import { createGeometry, normalizeOptions, numberOr, rotatePoint } from "./geometry.mjs";

export function geometryFor(template) {
  const doc = template.document;
  return createGeometry(getOptions(doc), doc.distance, doc.direction,
    canvas.dimensions.size / canvas.dimensions.distance);
}

export function pixiShape(geometry) {
  const shape = geometry.kind === "ring"
    ? new PIXI.Circle(0, 0, geometry.outer)
    : new PIXI.Polygon(geometry.points.flatMap(({ x, y }) => [x, y]));
  // Keep point tests consistent with the polygon edges and the ring's hole.
  shape.contains = geometry.contains.bind(geometry);
  return shape;
}

export function drawGeometry(graphics, geometry, x = 0, y = 0) {
  if (geometry.kind === "ring") {
    graphics.drawCircle(x, y, geometry.outer);
    if (geometry.inner > 0) {
      graphics.beginHole();
      graphics.drawCircle(x, y, geometry.inner);
      graphics.endHole();
    }
  } else {
    graphics.drawPolygon(geometry.points.flatMap((p) => [p.x + x, p.y + y]));
  }
}

export function highlightPositions(template) {
  if (template._isSelectingOrigin || template.hideHighlight) return [];
  const geometry = geometryFor(template);
  const { x: ox, y: oy } = template.document;
  const bounds = new PIXI.Rectangle(geometry.bounds.x + ox, geometry.bounds.y + oy,
    geometry.bounds.width, geometry.bounds.height);
  bounds.fit(canvas.dimensions.rect);
  bounds.pad(1);
  const grid = canvas.grid;
  const [i0, j0, i1, j1] = grid.getOffsetRange(bounds);
  const options = normalizeOptions(getOptions(template.document), template.document.distance);
  const pfRing = options.variant === "ring" && game.settings.get("pf1", "measureStyle");
  const centered = Math.abs((ox % grid.size + grid.size) % grid.size - grid.size / 2) < 1
    && Math.abs((oy % grid.size + grid.size) % grid.size - grid.size / 2) < 1;
  const positions = [];
  for (let i = i0; i < i1; i++) {
    for (let j = j0; j < j1; j++) {
      const offset = { i, j };
      const center = grid.getCenterPoint(offset);
      let inside;
      if (pfRing) {
        // Match PF1's outer-circle rule, then remove the inner area using the same metric.
        const distance = grid.measurePath([center, { x: ox, y: oy }]).distance;
        const outer = template.document.distance;
        inside = (centered || grid.isHexagonal ? distance <= outer * 1.02 : distance < outer)
          && distance >= options.innerRadius;
      } else {
        inside = geometry.contains(center.x - ox, center.y - oy);
      }
      if (inside) positions.push(grid.getTopLeftPoint(offset));
    }
  }
  return positions;
}

export function renderCustomTemplate(template) {
  if (!template.template) return;
  const graphics = template.template.clear();
  if (!template.isVisible || template.hideHighlight || template._isSelectingOrigin) return;
  const flags = template.document.flags?.[ADVANCED_ID] ?? {};
  const outlineAlpha = flags.hideOutline ? 0 : 0.75;
  const geometry = geometryFor(template);
  graphics.position?.set(0, 0);
  graphics.lineStyle(template._borderThickness, template.document.borderColor, outlineAlpha);
  if (template.texture) {
    const bounds = geometry.bounds;
    const scale = numberOr(flags.textureScale, 1);
    graphics.beginTextureFill({
      texture: template.texture,
      matrix: new PIXI.Matrix()
        .scale(bounds.width / template.texture.width * scale, bounds.height / template.texture.height * scale)
        .translate(bounds.x, bounds.y),
      alpha: numberOr(flags.textureAlpha, 0.5)
    });
  } else graphics.beginFill(0, 0);
  drawGeometry(graphics, geometry);
  graphics.endFill();
  // Preserve the standard template handles without filling the ring's empty centre.
  graphics.lineStyle(template._borderThickness, 0, 0.75).beginFill(0, 0.5).drawCircle(0, 0, 6).endFill();
}

export function highlightCustomGrid(template) {
  const interfaceGrid = canvas.interface.grid;
  interfaceGrid.clearHighlightLayer(template.highlightId);
  if (template._isSelectingOrigin || template.hideHighlight || !template.isVisible) return;
  const flags = template.document.flags?.[ADVANCED_ID] ?? {};
  const color = template.document.fillColor;
  const border = flags.hideOutline ? null : template.document.borderColor;
  const alpha = numberOr(flags.colorAlpha, 0.5);
  if (canvas.grid.isGridless) {
    const layer = interfaceGrid.getHighlightLayer(template.highlightId);
    if (!layer) return;
    layer.lineStyle(border == null ? 0 : 1, border ?? 0, 0.75).beginFill(color, alpha);
    drawGeometry(layer, geometryFor(template), template.document.x, template.document.y);
    layer.endFill();
  } else {
    for (const { x, y } of template._getGridHighlightPositions()) {
      interfaceGrid.highlightPosition(template.highlightId, { x, y, color, border, alpha });
    }
  }
}

export function customTokensWithin(template) {
  template._refreshShape();
  if (template._isSelectingOrigin || template.hideHighlight) return [];
  const geometry = geometryFor(template);
  const { x: ox, y: oy } = template.document;
  const grid = canvas.grid;
  const cells = grid.isGridless ? null : new Set(template._getGridHighlightPositions().map((p) => {
    const offset = grid.getOffset(p);
    return `${offset.i},${offset.j}`;
  }));
  return canvas.tokens.placeables.filter((token) => {
    const large = token.document.width > 1 || token.document.height > 1;
    const points = large && typeof token.getOccupiedCells === "function"
      ? token.getOccupiedCells({ center: true }) : [token.center];
    return points.some((point) => {
      if (grid.isGridless) return geometry.contains(point.x - ox, point.y - oy);
      const offset = grid.getOffset(point);
      return cells.has(`${offset.i},${offset.j}`);
    });
  });
}

export function customRotation(template, event) {
  // Consume the size modifier before either the addon or upstream placement handles it.
  if (event.ctrlKey || event.metaKey) {
    event.preventDefault();
    event.stopPropagation();
    return true;
  }
  const options = getOptions(template.document);
  if (!options) return false;
  // Normal cone rotation remains controlled by Advanced Templates.
  if (options.variant === "cone" && !event.altKey) return false;
  event.preventDefault();
  event.stopPropagation();
  if (options.variant === "trapezoid") return true;
  const step = Math.sign(event.deltaY);
  if (options.variant === "cone") {
    const angle = normalizeOptions(options).angle + step * (event.shiftKey ? 15 : 5);
    options.angle = Math.min(360, Math.max(1, angle));
    template.document.flags ??= {};
    template.document.flags[MODULE_ID] = options;
    template.document.angle = options.angle;
  } else {
    // Use an offset because directional placement recalculates document.direction on mouse move.
    options.rotation = (numberOr(options.rotation, 0) + step * (event.shiftKey ? 15 : 5) + 360) % 360;
  }
  template._refreshShape();
  template.refresh();
  Promise.resolve(template.handleRangeAndTargeting()).catch((error) => console.error(`${MODULE_ID} | Targeting failed`, error));
  return true;
}

export function installCanvasWrappers(register, prefix) {
  register(`${prefix}._computeShape`, function (wrapped, ...args) {
    return isCustom(this.document) ? pixiShape(geometryFor(this)) : wrapped(...args);
  });
  register(`${prefix}._refreshShape`, function (wrapped, ...args) {
    const options = getOptions(this.document);
    if (options?.variant === "cone") this.document.angle = normalizeOptions(options).angle;
    return wrapped(...args);
  });
  register(`${prefix}._refreshTemplate`, function (wrapped, ...args) {
    return isCustom(this.document) ? renderCustomTemplate(this) : wrapped(...args);
  });
  register(`${prefix}._getGridHighlightPositions`, function (wrapped, ...args) {
    return isCustom(this.document) ? highlightPositions(this) : wrapped(...args);
  });
  register(`${prefix}._refreshRulerText`, function (wrapped, ...args) {
    if (!isCustom(this.document)) return wrapped(...args);
    if (!this.ruler) return;
    if (this._isSelectingOrigin || this.hideHighlight) { this.ruler.text = ""; return; }
    const options = normalizeOptions(getOptions(this.document), this.document.distance);
    const units = canvas.grid.units;
    const round = (v) => Math.round(v * 100) / 100;
    this.ruler.text = options.variant === "ring"
      ? `${round(options.innerRadius)}–${round(this.document.distance)} ${units}`
      : `${round(this.document.distance)} ${units}`;
    const endpoint = rotatePoint({ x: this.document.distance * canvas.dimensions.size / canvas.dimensions.distance, y: 0 },
      this.document.direction + options.rotation);
    this.ruler.position.set(endpoint.x + 10, endpoint.y + 5);
  });
  register(`${prefix}.highlightGrid`, function (wrapped, ...args) {
    return isCustom(this.document) ? highlightCustomGrid(this) : wrapped(...args);
  });
  register(`${prefix}.getTokensWithin`, function (wrapped, ...args) {
    return isCustom(this.document) ? Promise.resolve(customTokensWithin(this)) : wrapped(...args);
  });
  register(`${prefix}.testPoint`, function (wrapped, point, ...args) {
    if (!isCustom(this.document)) return wrapped(point, ...args);
    return geometryFor(this).contains(point.x - this.document.x, point.y - this.document.y);
  });
}
