import test from "node:test";
import assert from "node:assert/strict";
import { existsSync, readFileSync } from "node:fs";
import path from "node:path";
import { pathToFileURL } from "node:url";
import { additionalRegionLayer, drawingOptions } from "../../pf1-v12/scripts/drawing.mjs";
import { MODULE_ID } from "../../pf1-v12/scripts/constants.mjs";
import { readRegionParameters, configure, reconcileShapeOptions } from "../../pf1-v12/scripts/regions.mjs";

const root = process.env.FOUNDRY_APP_PATH ?? path.join(process.env.LOCALAPPDATA ?? "", "Programs/Foundry Virtual Tabletop/resources/app");
const nativePath = path.join(root, "client/data/shapes.mjs");
const skip = !existsSync(nativePath);

async function withNativeDrawing(tool, run, { existing = false } = {}) {
  const previous = { foundry: globalThis.foundry, game: globalThis.game, canvas: globalThis.canvas, ui: globalThis.ui, pf1: globalThis.pf1 };
  try {
    const native = await import(pathToFileURL(path.join(root, "common/server.mjs")).href);
    previous.foundry ??= native;
    const source = readFileSync(nativePath, "utf8");
    class Scene extends native.abstract.DataModel { static defineSchema() { return {}; } }
    const scene = new Scene();
    scene.grid = new native.grid.SquareGrid({ size: 100, distance: 5 });
    scene.gridlessGrid = new native.grid.GridlessGrid({ size: 100, distance: 5 });
    scene._dependentShapes = new Set();
    const canvas = { dimensions: { distancePixels: 20 }, grid: scene.grid };
    const mixin = source.slice(source.indexOf("function ClientShapeDataMixin("), source.indexOf("export class RectangleShapeData"));
    const cone = source.slice(source.indexOf("export class ConeShapeData"), source.indexOf("export class RingShapeData")).replace("export class", "class");
    // Use installed native client sizing methods, rather than reproducing their math.
    const Cone = new Function("data", "Scene", "foundry", "canvas", `${mixin}\n${cone}\nreturn ConeShapeData;`)(native.data, Scene, native, canvas);
    class Polygon {
      constructor(data) { Object.assign(this, structuredClone(data)); }
      toObject() { return { type: "polygon", points: [...this.points], origin: { ...this.origin }, hole: this.hole }; }
      updateSource(data) { Object.assign(this, structuredClone(data)); }
      _onDragStart(event) {
        const dx = event.interactionData.origin.x - this.origin.x, dy = event.interactionData.origin.y - this.origin.y;
        this.points = this.points.map((p, i) => p + (i % 2 ? dy : dx));
        this.origin = { ...event.interactionData.origin };
      }
      get isEmpty() {
        let area = 0;
        for (let i = 0; i < this.points.length; i += 2) {
          const j = (i + 2) % this.points.length;
          area += this.points[i] * this.points[j + 1] - this.points[i + 1] * this.points[j];
        }
        return Math.abs(area) < 1e-6;
      }
    }
    class Document extends native.abstract.DataModel {
      static defineSchema() {
        const f = native.data.fields;
        return { shapes: new f.ArrayField(new f.ObjectField()), flags: new f.ObjectField(), highlightMode: new f.StringField() };
      }
      constructor(data) { super(data, { parent: scene }); }
      async update(data) { this.updateSource(data); }
    }
    const old = { type: "circle", x: 10, y: 10, radius: 50 };
    const original = existing ? {
      controlled: true, document: new Document({ shapes: [old], flags: { another: { retained: true } } }),
      sheet: { rendered: false }
    } : null;
    const preview = (data) => ({ document: new Document(data), _onDragStart() {}, draw() {}, renderFlags: { set() {} }, _original: original });
    if (original) original.clone = () => preview(original.document.toObject());
    class Base {
      constructor() {
        this.options = { allowedEmptyShapes: [] }; this.placeables = original ? [original] : [];
        this.preview = { addChild() {} };
      }
      _createDragPreviewData() { return { shapes: [], flags: { another: { retained: true } }, highlightMode: "coverage" }; }
      _onDragLeftStart(event) { event.interactionData.preview = preview(this._createDragPreviewData(event)); }
      _onDragLeftDrop(event) { this._commitDragLeftDrop(event); }
      async _commitDragLeftDrop(event) { this.saved = event.interactionData.preview.document.toObject(); }
      clearPreviewContainer() { this.cleared = true; }
    }
    const ui = { controls: { tool: { shapeData: { type: "polygon", points: [0, 0, 0, 0] } }, tools: {} } };
    globalThis.pf1 = { utils: { convertDistance: (v) => [v] } };
    globalThis.game = { activeTool: tool };
    globalThis.canvas = canvas;
    globalThis.foundry = { ...native, data: { ...native.data, ConeShapeData: Cone } };
    const nativeMixinSource = readFileSync(path.join(root, "client/canvas/layers/mixins/shapes.mjs"), "utf8")
      .replace(/^import .*;\r?\n/gm, "").replace("export default function", "function");
    const mix = new Function("BaseShapeData", "getDocumentClass", "ui", "game", "foundry", "canvas", `${nativeMixinSource}\nreturn ShapeLayerMixin;`)(
      { TYPES: { polygon: Polygon } }, () => ({ schema: { fields: { shapes: { max: 100 } } } }), ui, game, native, canvas);
    const Layer = additionalRegionLayer(mix(Base));
    const layer = new Layer();
    const event = { shiftKey: true, interactionData: { origin: { x: 300, y: 400 }, destination: { x: 700, y: 700 } }, preventDefault() { throw new Error("Unexpected multi-click polygon workflow"); } };
    layer._onDragLeftStart(event);
    layer._onDragLeftMove(event);
    await run({ layer, event, original, old });
  } finally { Object.assign(globalThis, previous); }
}

test("toolbar drag uses native sizing, keeps all vertices on drop, and saves smooth shapes", { skip }, async () => {
  for (const [tool, count] of [["pf1trapezoid", 8], ["pf1cross", 24], ["pf1star", 20]]) {
    await withNativeDrawing(tool, async ({ layer, event }) => {
      const before = [...event.interactionData.shape.points];
      assert.equal(before.length, count);
      assert.equal(event.interactionData.cancelled, true);
      assert.equal(event.interactionData.pf1AdditionalShape.distance, 25);
      layer._onDragLeftDrop(event);
      assert.deepEqual(layer.saved.shapes[0].points, before);
      assert.equal(layer.saved.highlightMode, "shapes");
      const flags = layer.saved.flags[MODULE_ID].byShape[0];
      if (tool === "pf1trapezoid") { assert.equal(flags.nearWidth, 5); assert.equal(flags.farWidth, 10); }
      if (tool === "pf1cross") assert.equal(flags.armWidth, 5);
      if (tool === "pf1star") { assert.equal(flags.points, 5); assert.equal(flags.innerRatio, 50); }
      assert.equal(layer.saved.flags.another.retained, true);
    });
  }
});

test("dragging into a selected region appends the shape and preserves its existing data", { skip }, async () => {
  await withNativeDrawing("pf1star", async ({ layer, event, original, old }) => {
    layer._onDragLeftDrop(event);
    await Promise.resolve();
    assert.equal(original.document.shapes.length, 2);
    assert.deepEqual(original.document.shapes[0], old);
    assert.equal(original.document.flags[MODULE_ID].byShape[1].variant, "star");
    assert.equal(original.document.flags.another.retained, true);
    assert.equal(original.document.highlightMode, "shapes");
    assert.equal(layer.cleared, true);
  }, { existing: true });
});

test("toolbar widths convert feet to metric scene units without changing star proportions", () => {
  const prior = globalThis.pf1;
  try {
    globalThis.pf1 = { utils: { convertDistance: (v) => [v * 0.3] } };
    assert.equal(drawingOptions("pf1trapezoid").nearWidth, 1.5);
    assert.equal(drawingOptions("pf1trapezoid").farWidth, 3);
    assert.equal(drawingOptions("pf1cross").armWidth, 1.5);
    assert.equal(drawingOptions("pf1star").innerRatio, 50);
    assert.equal(drawingOptions("circle"), null);
  } finally { globalThis.pf1 = prior; }
});

test("per-shape options follow native reordering and remove stale deletion entries", () => {
  const first = { type: "polygon", points: [0, 0, 10, 0, 0, 10] };
  const second = { type: "polygon", points: [5, 5, 10, 5, 5, 10] };
  const document = { flags: { [MODULE_ID]: { byShape: { 0: { variant: "star" }, 1: { variant: "cross" } } } }, toObject: () => ({ shapes: [first, second] }) };
  const change = { shapes: [second, first] };
  reconcileShapeOptions(document, change);
  assert.equal(change[`flags.${MODULE_ID}.byShape`][0].variant, "cross");
  const deletion = { shapes: [second] };
  reconcileShapeOptions(document, deletion);
  assert.equal(deletion[`flags.${MODULE_ID}.byShape`][0].variant, "cross");
  assert.equal(deletion[`flags.${MODULE_ID}.byShape`]["-=1"], null);
});
