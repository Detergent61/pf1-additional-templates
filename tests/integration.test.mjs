import assert from "node:assert/strict";
import test from "node:test";
import { MODULE_ID, ADVANCED_ID } from "../scripts/constants.mjs";
import { customRotation, customTokensWithin, drawGeometry, highlightPositions, installCanvasWrappers } from "../scripts/canvas.mjs";
import { createGeometry } from "../scripts/geometry.mjs";
import { selectionUpdates, variantValue } from "../scripts/selection.mjs";

const hooks = new Map();
globalThis.Hooks = { once: (key, fn) => hooks.set(key, fn), on() {} };
globalThis.foundry = { utils: {
  deepClone: structuredClone,
  getProperty: (obj, path) => path.split(".").reduce((o, k) => o?.[k], obj),
  setProperty: (obj, path, value) => {
    const keys = path.split("."), last = keys.pop();
    keys.reduce((o, k) => o[k] ??= {}, obj)[last] = value;
  },
  expandObject: (object) => {
    const result = {};
    for (const [key, value] of Object.entries(object)) foundry.utils.setProperty(result, key, value);
    return result;
  },
  mergeObject: (a, b) => {
    const result = structuredClone(a);
    const merge = (target, source) => {
      for (const [key, value] of Object.entries(source)) {
        if (value && typeof value === "object" && !Array.isArray(value)) merge(target[key] ??= {}, value);
        else target[key] = value;
      }
    };
    merge(result, b);
    return result;
  }
} };
const warnings = [];
globalThis.ui = { notifications: { warn: (message) => warnings.push(message) } };
const { fromData, prepareTemplateData, refreshUpdatedTemplate, validateDocumentChange } = await import("../scripts/main.mjs");

class Rectangle {
  constructor(x, y, width, height) { Object.assign(this, { x, y, width, height }); }
  fit() { return this; }
  pad(value) { this.x -= value; this.y -= value; this.width += value * 2; this.height += value * 2; return this; }
}
globalThis.PIXI = { Rectangle };
let pfStyle = false;
globalThis.game = { settings: { get: () => pfStyle } };
function gridFixture() {
  return {
    size: 100, units: "ft", isGridless: false,
    getOffsetRange: (b) => [Math.floor(b.y / 100), Math.floor(b.x / 100), Math.ceil((b.y + b.height) / 100), Math.ceil((b.x + b.width) / 100)],
    getCenterPoint: ({ i, j }) => ({ x: j * 100 + 50, y: i * 100 + 50 }),
    getTopLeftPoint: ({ i, j }) => ({ x: j * 100, y: i * 100 }),
    getOffset: ({ x, y }) => ({ i: Math.floor(y / 100), j: Math.floor(x / 100) }),
    measurePath: ([a, b]) => {
      const x = Math.ceil(Math.abs(a.x - b.x) / 100), y = Math.ceil(Math.abs(a.y - b.y) / 100);
      return { distance: Math.floor(Math.min(x, y) * 1.5 + Math.abs(x - y)) * 5 };
    }
  };
}
globalThis.canvas = { grid: gridFixture(), dimensions: { size: 100, distance: 5, rect: {} }, tokens: { placeables: [] } };

function template(variant, more = {}, doc = {}) {
  const object = {
    document: { t: variant === "trapezoid" ? "ray" : "circle", distance: 20, direction: 0, x: 0, y: 0,
      flags: { [MODULE_ID]: { variant, ...more } }, ...doc },
    _refreshShape() {},
    _getGridHighlightPositions() { return highlightPositions(this); }
  };
  return object;
}

test("action flags reach previews without changing the action or upstream flags", async () => {
  const action = { flags: { [MODULE_ID]: { variant: "ring", innerRadius: 5 } } };
  const input = { t: "circle", distance: 20, flags: { [ADVANCED_ID]: { expirationTime: 42, tokenId: "caster" } } };
  const prepared = await prepareTemplateData(input, action);
  assert.equal(prepared.flags[ADVANCED_ID].expirationTime, 42);
  assert.equal(prepared.flags[ADVANCED_ID].tokenId, "caster");
  prepared.flags[MODULE_ID].innerRadius = 10;
  assert.equal(action.flags[MODULE_ID].innerRadius, 5);
  assert.equal(input.flags[MODULE_ID], undefined);
  assert.strictEqual(await prepareTemplateData(input), input);
});

test("custom cone angle survives upstream's hard-coded 90 degree initialization", async () => {
  const action = { flags: { [MODULE_ID]: { variant: "cone", angle: 120 } } };
  const result = await fromData(async (data) => ({ document: { ...data, angle: 90 } }), { t: "cone", distance: 30 }, { action });
  assert.equal(result.document.angle, 120);
  const bad = await fromData(() => assert.fail("Invalid dimensions reached upstream"), { distance: 10 }, {
    action: { flags: { [MODULE_ID]: { variant: "ring", innerRadius: 15 } } }
  });
  assert.equal(bad, null);
});

test("standard templates delegate every canvas method to upstream", async () => {
  const wrappers = new Map();
  installCanvasWrappers((path, handler) => wrappers.set(path.split(".").at(-1), handler), "Template.prototype");
  for (const [name, handler] of wrappers) {
    let called = 0;
    const result = await handler.call({ document: { flags: {} } }, () => { called++; return "upstream"; }, { x: 0, y: 0 });
    assert.equal(called, 1, name);
    assert.equal(result, "upstream", name);
  }
});

test("grid highlights exclude cross corners and ring holes", () => {
  pfStyle = false;
  const cross = highlightPositions(template("cross", { armWidth: 5 }));
  assert.ok(cross.some((p) => p.x === 300 && p.y === 0));
  assert.ok(!cross.some((p) => p.x === 200 && p.y === 200));
  const ring = highlightPositions(template("ring", { innerRadius: 10 }));
  assert.ok(!ring.some((p) => p.x === 0 && p.y === 0));
  assert.ok(ring.some((p) => p.x === 200 && p.y === 0));
});

test("ring targeting and highlight cells agree, including large tokens crossing the hole", () => {
  pfStyle = false;
  const ring = template("ring", { innerRadius: 10 });
  const token = (id, x, y) => ({ id, center: { x, y }, document: { width: 1, height: 1 } });
  canvas.tokens.placeables = [token("hole", 50, 50), token("annulus", 250, 50), token("outside", 550, 50), {
    id: "large", document: { width: 3, height: 3 }, center: { x: 100, y: 100 },
    getOccupiedCells: () => [{ x: 50, y: 50 }, { x: 250, y: 50 }]
  }];
  assert.deepEqual(customTokensWithin(ring).map((t) => t.id), ["annulus", "large"]);
  canvas.grid.isGridless = true;
  assert.deepEqual(customTokensWithin(ring).map((t) => t.id), ["annulus", "large"]);
  canvas.grid.isGridless = false;
});

test("Pathfinder ring removes the inner area using the same grid distance as the outer area", () => {
  pfStyle = true;
  const ring = template("ring", { innerRadius: 10 });
  for (const p of highlightPositions(ring)) {
    const center = canvas.grid.getCenterPoint(canvas.grid.getOffset(p));
    const d = canvas.grid.measurePath([center, { x: 0, y: 0 }]).distance;
    assert.ok(d >= 10 && d < 20);
  }
  pfStyle = false;
});

test("ring renderer cuts a real hole in its graphics", () => {
  const calls = [];
  const graphics = Object.fromEntries(["drawCircle", "beginHole", "endHole"].map((name) => [name, (...args) => calls.push([name, ...args])]));
  drawGeometry(graphics, createGeometry({ variant: "ring", innerRadius: 5 }, 20), 100, 100);
  assert.deepEqual(calls, [["drawCircle", 100, 100, 20], ["beginHole"], ["drawCircle", 100, 100, 5], ["endHole"]]);
});

test("cross rotation and cone angle controls respect their settings", () => {
  const cross = template("cross");
  cross.refresh = () => {};
  cross.handleRangeAndTargeting = () => {};
  const event = { deltaY: 1, preventDefault() {}, stopPropagation() {} };
  customRotation(cross, event);
  assert.equal(cross.document.flags[MODULE_ID].rotation, 5);
  const cone = template("cone", { angle: 359 });
  cone.refresh = () => {};
  cone.handleRangeAndTargeting = () => {};
  assert.equal(customRotation(cone, event), false);
  customRotation(cone, { ...event, altKey: true });
  assert.equal(cone.document.angle, 360);
});

test("trapezoid scroll leaves its aiming direction and dimensions unchanged", () => {
  const trap = template("trapezoid", { rotation: 45 }, { direction: 90 });
  const before = structuredClone(trap.document);
  for (const deltaY of [-1, 1]) {
    assert.equal(customRotation(trap, { deltaY, preventDefault() {}, stopPropagation() {} }), true);
    assert.deepEqual(trap.document, before);
  }
});

test("Ctrl or Meta scrolling is consumed without resizing or rotating any template", () => {
  const templates = [
    ...["cone", "trapezoid", "cross", "star", "ring"].map((variant) => template(variant)),
    ...["circle", "cone", "ray", "rect"].map((t) => ({ document: { t, distance: 30, direction: 45, flags: {} } }))
  ];
  for (const object of templates) {
    for (const modifier of ["ctrlKey", "metaKey"]) {
      for (const deltaY of [-1, 1]) {
        const before = structuredClone(object.document);
        let prevented = 0, stopped = 0;
        const handled = customRotation(object, {
          [modifier]: true, deltaY,
          preventDefault() { prevented++; }, stopPropagation() { stopped++; }
        });
        assert.equal(handled, true);
        assert.deepEqual(object.document, before);
        assert.equal(prevented, 1);
        assert.equal(stopped, 1);
      }
    }
  }
});

test("flag-only document edits refresh shape and reject an invalid ring", () => {
  const object = template("ring", { innerRadius: 10 });
  const updates = [];
  object.renderFlags = { set: (value) => updates.push(value) };
  const doc = { ...object.document, object, toObject() { return structuredClone(object.document); } };
  refreshUpdatedTemplate(doc);
  assert.deepEqual(updates, [{ refreshShape: true }]);
  assert.equal(validateDocumentChange(doc, { distance: 5 }), false);
  const change = { [`flags.${MODULE_ID}.innerRadius`]: 5 };
  assert.equal(validateDocumentChange(doc, change), undefined);
  assert.equal(change.t, "circle");
});

test("changing variants writes only valid core template types", () => {
  assert.equal(selectionUpdates(variantValue("trapezoid"))["measureTemplate.type"], "ray");
  assert.equal(selectionUpdates(variantValue("star"))["measureTemplate.type"], "circle");
  assert.equal(selectionUpdates(variantValue("cone"))["measureTemplate.type"], "cone");
  assert.equal(selectionUpdates("ray")["measureTemplate.type"], "ray");
  assert.equal(selectionUpdates("ray")[`flags.${MODULE_ID}.variant`], "");
});

test("legacy splash settings cannot replace a custom shape's size or placement class", async () => {
  const action = { flags: { [MODULE_ID]: { variant: "cross" }, [ADVANCED_ID]: { placementType: "splash" } } };
  const input = { t: "circle", distance: 50, flags: { [ADVANCED_ID]: { placementType: "splash", tokenId: "caster" } } };
  const result = await fromData(async (data, context) => {
    assert.equal(context.action.flags[ADVANCED_ID].placementType, "grid");
    assert.equal(data.flags[ADVANCED_ID].placementType, "grid");
    assert.equal(data.distance, 50);
    return { document: data, action: context.action };
  }, input, { action });
  assert.equal(result.document.flags[ADVANCED_ID].tokenId, "caster");
  assert.strictEqual(result.action, action);
  assert.equal(action.flags[ADVANCED_ID].placementType, "splash");
});

test("a native template type change from another editor clears the custom shape", () => {
  const object = template("ring", { innerRadius: 10 });
  const doc = { ...object.document, toObject() { return structuredClone(object.document); } };
  const change = { t: "ray" };
  assert.equal(validateDocumentChange(doc, change), undefined);
  assert.equal(change.t, "ray");
  assert.equal(change.flags[MODULE_ID].variant, "");
});

test("ordinary cones support angle adjustment and retain it through preview initialization", async () => {
  const action = { measureTemplate: { type: "cone" }, flags: { [MODULE_ID]: { angle: 60 } } };
  const result = await fromData(async (data) => ({ document: { ...data, angle: 90 } }), { t: "cone", distance: 30 }, { action });
  assert.equal(result.document.angle, 60);
  const cone = { document: { t: "cone", angle: 90, flags: {} }, _refreshShape() {}, refresh() {}, handleRangeAndTargeting() {} };
  customRotation(cone, { deltaY: 1, altKey: true, preventDefault() {}, stopPropagation() {} });
  assert.equal(cone.document.angle, 95);
  assert.equal(cone.document.flags[MODULE_ID].angle, 95);
});
