import test from "node:test";
import assert from "node:assert/strict";
import { existsSync, readFileSync } from "node:fs";
import path from "node:path";
import { pathToFileURL } from "node:url";
import { MODULE_ID } from "../../pf1-v12/scripts/constants.mjs";
import { createShape } from "../../pf1-v12/scripts/regions.mjs";
import { rotatePoint } from "../../pf1-v12/scripts/geometry.mjs";
import { installShapeHandles, shapeParameters, handleDropUpdate } from "../../pf1-v12/scripts/handles.mjs";

const root = process.env.FOUNDRY_APP_PATH ?? path.join(process.env.LOCALAPPDATA ?? "", "Programs/Foundry Virtual Tabletop/resources/app");
const nativePath = path.join(root, "client/data/shapes.mjs");
const skip = !existsSync(nativePath);
const near = (a, b) => assert.ok(Math.abs(a - b) < 1e-7, `${a} should equal ${b}`);

async function nativeFixture(run) {
  const native = await import(pathToFileURL(path.join(root, "common/server.mjs")).href);
  const source = readFileSync(nativePath, "utf8");
  class Scene extends native.abstract.DataModel { static defineSchema() { return {}; } }
  const scene = new Scene();
  scene.grid = new native.grid.SquareGrid({ size: 100, distance: 5 });
  scene.gridlessGrid = new native.grid.GridlessGrid({ size: 100, distance: 5 });
  scene.dimensions = { distancePixels: 20 };
  scene._dependentShapes = new Set();
  const canvas = { grid: scene.grid, forceSnapVertices: false, _onDragCanvasPan() {} };
  const mixin = source.slice(source.indexOf("function ClientShapeDataMixin("), source.indexOf("export class RectangleShapeData"));
  const polygon = source.slice(source.indexOf("export class PolygonShapeData"), source.indexOf("export class TokenShapeData")).replace("export class", "class");
  class Ray {
    constructor(A, B) { this.A = A; this.B = B; this.angle = Math.atan2(B.y - A.y, B.x - A.x); }
  }
  const Polygon = new Function("data", "Scene", "foundry", "canvas", "PIXI", "Ray", `${mixin}\n${polygon}\nreturn PolygonShapeData;`)(
    native.data, Scene, native, canvas, { Point: class Point {} }, Ray);
  const controlSource = readFileSync(path.join(root, "client/canvas/containers/elements/shape-controls.mjs"), "utf8");
  const methods = ["_onDragMove", "_updateDragPreview", "_prepareDragDropUpdate"].map(name => {
    const start = controlSource.indexOf(`  ${name}(event) {`);
    return controlSource.slice(start, controlSource.indexOf("\n  /*", start));
  }).join("\n");
  const Controls = new Function("canvas", "CONST", `return class Controls {
    ${methods}
    _refresh() { this.refreshed = (this.refreshed ?? 0) + 1; }
    draw() { this.redrawn = (this.redrawn ?? 0) + 1; }
  }`)(canvas, native.CONST);
  installShapeHandles(Polygon, Controls);
  class Document extends native.abstract.DataModel {
    static defineSchema() {
      const f = native.data.fields;
      return { flags: new f.ObjectField(), shapes: new f.ArrayField(new f.ObjectField()) };
    }
    documentName = "Region";
  }
  function fixture(variant, options = {}, { distance = 20, direction = 35, other = false } = {}) {
    const origin = { x: 500, y: 600 };
    const metadata = { variant, ...options, distance, schema: 2 };
    const data = createShape(metadata, distance, { pixelsPerUnit: 20, origin, direction });
    data.hole = true;
    const index = other ? 1 : 0;
    const document = new Document({
      shapes: [...(other ? [{ type: "circle", x: 100, y: 100, radius: 50 }] : []), data],
      flags: { other: { value: 7 }, [MODULE_ID]: { byShape: { [index]: metadata } } }
    }, { parent: scene });
    const shape = new Polygon(structuredClone(data), { parent: document });
    shape._index = index;
    return { document, shape, origin, direction };
  }
  function world(shape, x, y) {
    const p = shapeParameters(shape);
    const v = rotatePoint({ x: x * 20, y: y * 20 }, p.direction + (p.rotation ?? 0));
    return { x: p.origin.x + v.x, y: p.origin.y + v.y };
  }
  return run({ fixture, world, Polygon, Controls, Document, scene });
}

test("cross canvas handles independently edit arm length and width after rotation", { skip }, async () => {
  await nativeFixture(({ fixture, world }) => {
    for (const direction of [0, 35, 90, 173]) {
      const { shape, document } = fixture("cross", { armWidth: 5, rotation: 12 }, { direction });
      assert.deepEqual(Object.keys(shape.controlHandles), ["translate", "scaleX", "scaleY", "rotate"]);
      const before = document.toObject();
      shape.moveControlHandle("scaleX", world(shape, 30, 0));
      near(shapeParameters(shape).distance, 30);
      near(shapeParameters(shape).armWidth, 5);
      shape.moveControlHandle("scaleY", world(shape, 20, -5));
      near(shapeParameters(shape).distance, 30);
      near(shapeParameters(shape).armWidth, 10);
      const turn = shapeParameters(shape).direction - direction;
      near(turn - Math.round(turn / 360) * 360, 0);
      assert.equal(shape.hole, true);
      assert.deepEqual(document.toObject(), before, "Only the drag clone changes before drop");
      shape.moveControlHandle("translate", { x: 700, y: 800 });
      assert.deepEqual(shape.origin, { x: 700, y: 800 });
      near(shapeParameters(shape).armWidth, 10);
    }
  });
});

test("trapezoid handles independently edit both widths and length, including a pointed end", { skip }, async () => {
  await nativeFixture(({ fixture, world }) => {
    const { shape, origin, direction } = fixture("trapezoid", { nearWidth: 5, farWidth: 10 });
    assert.deepEqual(Object.keys(shape.controlHandles), ["translate", "scaleX", "scaleY", "inset", "rotate"]);
    shape.moveControlHandle("scaleY", world(shape, 0, -4));
    near(shapeParameters(shape).nearWidth, 8);
    near(shapeParameters(shape).farWidth, 10);
    near(shapeParameters(shape).distance, 20);
    shape.moveControlHandle("inset", world(shape, 20, -11));
    near(shapeParameters(shape).nearWidth, 8);
    near(shapeParameters(shape).farWidth, 22);
    shape.moveControlHandle("scaleX", world(shape, 30, 0));
    near(shapeParameters(shape).distance, 30);
    near(shapeParameters(shape).nearWidth, 8);
    near(shapeParameters(shape).farWidth, 22);
    shape.moveControlHandle("scaleY", world(shape, 0, 0));
    near(shapeParameters(shape).nearWidth, 0);
    near(shapeParameters(shape).farWidth, 22);
    assert.deepEqual(shape.origin, origin);
    near(shapeParameters(shape).direction, direction);
  });
});

test("star radius handles preserve the other radius and point count, with a separate rotation handle", { skip }, async () => {
  await nativeFixture(({ fixture, world }) => {
    const { shape } = fixture("star", { points: 5, innerRatio: 50, rotation: 15 });
    assert.deepEqual(Object.keys(shape.controlHandles), ["translate", "scaleX", "inset", "rotate"]);
    const a = (-90 + 180 / 5) * Math.PI / 180;
    shape.moveControlHandle("inset", world(shape, 4 * Math.cos(a), 4 * Math.sin(a)));
    near(shapeParameters(shape).distance, 20);
    near(shapeParameters(shape).innerRatio, 20);
    shape.moveControlHandle("scaleX", world(shape, 0, -30));
    let p = shapeParameters(shape);
    near(p.distance, 30);
    near(p.distance * p.innerRatio / 100, 4);
    assert.equal(p.points, 5);
    const origin = shape.origin, rotation = shape.controlHandles.rotate.position;
    const target = rotatePoint({ x: rotation.x - origin.x, y: rotation.y - origin.y }, 45);
    shape.moveControlHandle("rotate", { x: origin.x + target.x, y: origin.y + target.y });
    const after = shapeParameters(shape);
    near(after.direction, p.direction + 45);
    near(after.distance, 30);
    near(after.distance * after.innerRatio / 100, 4);
  });
});

test("native drag preview and drop save custom dimensions on only the edited shape", { skip }, async () => {
  await nativeFixture(({ fixture, world, Controls, Document, scene }) => {
    const { document, shape } = fixture("cross", { armWidth: 5 }, { other: true });
    const before = document.toObject();
    const controls = new Controls();
    controls.document = document;
    controls.shape = shape;
    const preview = { document: new Document(structuredClone(before), { parent: scene }), renderFlags: { set() {} } };
    const drag = shape.clone();
    const event = { shiftKey: true, altKey: false, interactionData: {
      shape: drag, preview, handle: { name: "scaleY" }, destination: world(drag, 12, -6), unlinked: false
    } };
    controls._onDragMove(event);
    assert.deepEqual(document.toObject(), before, "Cancellation can discard preview without changing saved data");
    const data = controls._prepareDragDropUpdate(event);
    const metadata = data[`flags.${MODULE_ID}`];
    near(metadata.byShape[1].armWidth, 12);
    near(metadata.byShape[1].distance, 20);
    assert.deepEqual(data.shapes[0], before.shapes[0]);
    assert.equal(data.shapes[1].hole, true);
    assert.equal(metadata.byShape[0], undefined);
    assert.equal(metadata.byShape[1].origin, undefined);
    assert.equal(metadata.byShape[1].direction, undefined);
    assert.equal(document.flags.other.value, 7);
  });
});

test("native snapping applies to custom dimensions and refreshing rebuilds reordered handles", { skip }, async () => {
  await nativeFixture(({ fixture, world, Controls, Polygon }) => {
    const { shape, document } = fixture("trapezoid", { nearWidth: 5, farWidth: 10 }, { direction: 0 });
    shape.moveControlHandle("scaleX", world(shape, 21.2, 0), { snap: true });
    near(shapeParameters(shape).distance, 21.25);
    const controls = new Controls();
    controls.shape = shape;
    controls.document = document;
    controls.handles = { children: ["translate", "scaleX", "scaleY", "rotate"].map(name => ({ name })) };
    controls._refresh();
    assert.equal(controls.redrawn, 1, "A former Cross control rebuilds the extra Trapezoid width handle");
    controls.handles.children.push({ name: "inset" });
    controls._refresh();
    assert.equal(controls.refreshed, 1);
    const installed = Polygon.prototype._createControlHandles;
    installShapeHandles(Polygon, Controls);
    assert.equal(Polygon.prototype._createControlHandles, installed);
  });
});

test("ordinary polygons keep native handles and translation, with no custom metadata", { skip }, async () => {
  await nativeFixture(({ fixture }) => {
    const { shape, document } = fixture("cross");
    delete document.flags[MODULE_ID];
    // Clear the native cached handles before reading the newly untagged shape.
    shape.updateSource({ origin: { x: 501, y: 600 } });
    assert.deepEqual(Object.keys(shape.controlHandles), ["translate", "scale", "rotate"]);
    shape.moveControlHandle("translate", { x: 800, y: 900 });
    assert.deepEqual(shape.origin, { x: 800, y: 900 });
    const data = { shapes: [shape.toObject()] };
    assert.equal(handleDropUpdate(document, shape, data), data);
  });
});
