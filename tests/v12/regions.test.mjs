import assert from "node:assert/strict";
import test from "node:test";
import { MODULE_ID, getOptions, selectionUpdates } from "../../pf1-v12/scripts/constants.mjs";
import { createGeometry, polygonContains } from "../../pf1-v12/scripts/geometry.mjs";
import { createShape, configureActionRegion, rotatePlacement, configure, readRegionParameters, preview } from "../../pf1-v12/scripts/regions.mjs";
import { rootElement } from "../../pf1-v12/scripts/sheets.mjs";

const scene = { grid: { units: "ft" }, dimensions: { distancePixels: 20 } };
globalThis.canvas = { scene, dimensions: scene.dimensions, level: { id: "level" }, tokens: { controlled: [] } };
globalThis.game = { user: { id: "user", color: "#ff0000" }, settings: { get: () => false } };
globalThis.CONST = { REGION_VISIBILITY: { ALWAYS: 2 }, DOCUMENT_OWNERSHIP_LEVELS: { OWNER: 3 } };

test("native polygon shapes preserve scene dimensions and the explicit origin", () => {
  const shape = createShape({ variant: "trapezoid", nearWidth: 10, farWidth: 30 }, 30, {
    pixelsPerUnit: 20, origin: { x: 300, y: 400 }
  });
  assert.deepEqual(shape.points, [300, 300, 900, 100, 900, 700, 300, 500]);
  assert.deepEqual(shape.origin, { x: 300, y: 400 });
  assert.equal(shape.type, "polygon");
  assert.equal(shape.gridBased, undefined);
});

test("cross and star are single filled polygons with their intended exclusions", () => {
  for (const variant of ["cross", "star"]) {
    const shape = createShape({ variant }, 20);
    const points = shape.points.reduce((p, _, i, a) => i % 2 ? p : [...p, { x: a[i], y: a[i + 1] }], []);
    assert.equal(polygonContains(points, { x: 0, y: 0 }), true);
    assert.equal(polygonContains(points, { x: 19, y: 19 }), false);
    assert.equal(shape.points.length, variant === "cross" ? 24 : 20);
  }
});

test("native ring stores the hole in one shape, with no subtractive region shape", () => {
  const ring = createShape({ variant: "ring", innerRadius: 10 }, 20, { pixelsPerUnit: 20 });
  assert.equal(ring.type, "ring");
  assert.equal(ring.radius + ring.outerWidth, 400);
  assert.equal(ring.radius - ring.innerWidth, 200);
  assert.equal(createShape({ variant: "ring" }, 20).innerWidth, 10);
});

test("native cones preserve arbitrary opening angles and facing", () => {
  for (const angle of [1, 30, 90, 180, 360]) {
    const cone = createShape({ variant: "cone", angle }, 30, { direction: 45 });
    assert.equal(cone.angle, angle);
    assert.equal(cone.rotation, 45);
    assert.equal(cone.curvature, "round");
  }
});

test("invalid sizes and impossible shapes are rejected before placement", () => {
  for (const distance of [0, -1, NaN, Infinity]) assert.throws(() => createShape({ variant: "cross" }, distance));
  assert.throws(() => createShape({ variant: "ring", innerRadius: 20 }, 20));
  assert.throws(() => createShape({ variant: "trapezoid", nearWidth: 0, farWidth: 0 }, 20));
  assert.throws(() => createShape({ variant: "invalid" }, 20));
  assert.throws(() => createShape({ variant: "cross" }, 20, { pixelsPerUnit: 0 }));
});

function actionFixture(variant, options = {}) {
  const type = variant === "trapezoid" ? "line" : variant === "cone" ? "cone" : "circle";
  const action = { areaTemplate: { type }, flags: { [MODULE_ID]: { variant, ...options } } };
  const data = {
    shapes: [{ type, x: 0, y: 0, ...(type === "line" ? { length: 400 } : { radius: 400 }), gridBased: true }],
    levels: ["level"], attachment: { token: "caster" }, restriction: { enabled: true },
    flags: { pf1: { origin: { uuid: "action" }, duration: 60, targeting: { enabled: true } } }
  };
  return { action, data, placement: { create: false, allowEmpty: true, preConfirm() {} } };
}

test("PF1 hook keeps duration, targeting, attachment, level and placement callbacks", () => {
  for (const variant of ["cone", "trapezoid", "cross", "star", "ring"]) {
    const { action, data, placement } = actionFixture(variant);
    const original = structuredClone(data);
    const before = JSON.stringify(action);
    const callback = placement.preConfirm;
    configureActionRegion({ action }, data, placement);
    assert.equal(data.shapes.length, 1); // Required by PF1's count/undo implementation.
    assert.deepEqual(data.flags.pf1, original.flags.pf1);
    assert.deepEqual(data.levels, original.levels);
    assert.deepEqual(data.attachment, original.attachment);
    assert.deepEqual(data.restriction, original.restriction);
    assert.equal(placement.preConfirm, callback);
    assert.equal(placement.create, false);
    assert.equal(placement.allowEmpty, true);
    assert.equal(data.flags[MODULE_ID].distance, 20);
    assert.equal(JSON.stringify(action), before);
  }
});

test("ordinary shapes and stale flags leave PF1 placement untouched", () => {
  const { data, placement } = actionFixture("cross");
  const original = JSON.stringify(data);
  const action = { areaTemplate: { type: "line" }, flags: { [MODULE_ID]: { variant: "cross" } } };
  configureActionRegion({ action }, data, placement);
  assert.equal(JSON.stringify(data), original);
  assert.equal(placement.onRotate, undefined);
  assert.equal(getOptions({ areaTemplate: { type: "circle" } }), null);
});

test("self-origin PF1 emanation fallback becomes a single centred custom area", () => {
  const { action, data, placement } = actionFixture("ring", { innerRadius: 5 });
  data.shapes[0] = { type: "emanation", radius: 400, base: { type: "token", width: 2, height: 2 }, gridBased: true };
  configureActionRegion({ action }, data, placement);
  assert.equal(data.shapes[0].type, "ring");
  assert.equal(data.shapes[0].base, undefined);
  assert.equal(data.shapes[0].innerWidth, 300);
});

test("PF1's converted size stays in scene units for metric scenes", () => {
  const { action, data, placement } = actionFixture("trapezoid", { nearWidth: 1.5, farWidth: 4.5 });
  data.shapes[0].length = 9 * 20;
  configureActionRegion({ action }, data, placement);
  assert.equal(data.shapes[0].points[2], 180);
  assert.equal(data.shapes[0].points[3], -45);
  assert.equal(data.flags[MODULE_ID].distance, 9);
});

test("Ctrl and Command wheel are ignored; cone angle and rotation retain controls", () => {
  const shape = { angle: 90, rotate(v) { this.rotation = v; }, updateSource(v) { Object.assign(this, v); } };
  for (const modifier of ["ctrlKey", "metaKey"]) {
    rotatePlacement({ shape, event: { [modifier]: true, delta: 1 } }, { variant: "star" });
    assert.equal(shape.rotation, undefined);
  }
  rotatePlacement({ shape, event: { altKey: true, delta: 1 } }, { variant: "cone" });
  assert.equal(shape.angle, 95);
  rotatePlacement({ shape, event: { altKey: true, shiftKey: true, delta: -1 } }, { variant: "cone" });
  assert.equal(shape.angle, 80);
  rotatePlacement({ shape, event: { shiftKey: true, delta: 1 } }, { variant: "trapezoid" });
  assert.equal(shape.rotation, 15);
  let delegated = false;
  rotatePlacement({ shape, event: {} }, { variant: "cone" }, () => { delegated = true; return false; });
  assert.equal(delegated, true);
});

test("shape switching retains PF1's native action types and clears custom flags", () => {
  assert.deepEqual(selectionUpdates("additional:trapezoid"), { "areaTemplate.type": "line", [`flags.${MODULE_ID}.variant`]: "trapezoid" });
  assert.deepEqual(selectionUpdates("circle"), { "areaTemplate.type": "circle", [`flags.${MODULE_ID}.variant`]: "" });
  assert.throws(() => selectionUpdates("additional:bad"));
});

function regionFixture(variant, distance = 20, more = {}) {
  const options = { variant, ...more };
  const shape = createShape(options, distance, { pixelsPerUnit: 20, origin: { x: 700, y: 600 }, direction: 30 });
  if (shape.type !== "polygon") shape.origin = { x: shape.x, y: shape.y };
  return {
    documentName: "Region", parent: scene, shapes: [shape],
    flags: { [MODULE_ID]: { ...options, distance, schema: 2 } },
    async update(data) { this.updateData = data; return this; }
  };
}

test("editing polygon dimensions keeps native translation, rotation and scale", async () => {
  for (const variant of ["trapezoid", "cross", "star"]) {
    const doc = regionFixture(variant);
    const shape = doc.shapes[0];
    shape.points = shape.points.map((v, i) => (v - (i % 2 ? 600 : 700)) * 2 + (i % 2 ? 600 : 700));
    const parameters = readRegionParameters(doc);
    assert.ok(Math.abs(parameters.distance - 40) < 1e-8);
    assert.ok(Math.abs(parameters.direction - 30) < 1e-8);
    await configure(doc, {});
    const rebuilt = doc.updateData.shapes[0];
    rebuilt.points.forEach((v, i) => assert.ok(Math.abs(v - shape.points[i]) < 1e-7));
    assert.deepEqual(rebuilt.origin, shape.origin);
  }
});

test("cone and ring editing uses current geometry instead of stale creation flags", async () => {
  const cone = regionFixture("cone");
  cone.shapes[0].angle = 120;
  await configure(cone, { distance: 30 });
  assert.equal(cone.updateData.shapes[0].angle, 120);
  assert.equal(cone.updateData.shapes[0].rotation, 30);
  const ring = regionFixture("ring");
  ring.shapes[0].outerWidth = 100;
  assert.equal(readRegionParameters(ring).distance, 25);
  await configure(ring, { innerRadius: 5 });
  assert.equal(ring.updateData.shapes[0].radius, 500);
  assert.equal(ring.updateData.shapes[0].innerWidth, 400);
});

test("explicit rebuilding supports legacy circles and lines after core scene migration", async () => {
  const legacy = regionFixture("cross");
  legacy.shapes[0] = { type: "circle", radius: 400, origin: { x: 300, y: 200 } };
  delete legacy.flags[MODULE_ID].distance;
  await configure(legacy);
  assert.equal(legacy.updateData.shapes[0].type, "polygon");
  assert.deepEqual(legacy.updateData.shapes[0].origin, { x: 300, y: 200 });
  legacy.shapes.push(legacy.shapes[0]);
  await assert.rejects(configure(legacy), /single/);
});

test("standalone placement returns the native Region or null on cancellation", async () => {
  for (const result of [null, { documentName: "Region" }]) {
    canvas.regions = { async placeRegion(data, options) {
      assert.equal(data.shapes.length, 1);
      assert.equal(data.shapes[0].type, "ring");
      assert.equal(data.ownership.user, 3);
      assert.deepEqual(data.levels, ["level"]);
      assert.equal(typeof options.onRotate, "function");
      return result;
    } };
    assert.equal(await preview({ variant: "ring", distance: 20 }), result);
  }
  await assert.rejects(preview({ placement: "self" }), /Select a token/);
});

test("geometry module keeps trapezoids free of a saved rotation offset", () => {
  assert.deepEqual(createGeometry({ variant: "trapezoid", rotation: 90 }, 30).points,
    createGeometry({ variant: "trapezoid", rotation: 0 }, 30).points);
});

test("HTML forms with numbered controls retain their sheet root", () => {
  const firstControl = { querySelector() {} };
  const form = { 0: firstControl, querySelector() {} };
  assert.equal(rootElement(form), form);
  assert.equal(rootElement({ 0: form }), form);
});

test("ellipse and rectangle dimension changes preserve native position and rotation", async () => {
  for (const variant of ["ellipse", "rectangle", "line"]) {
    const doc = regionFixture(variant, 20, { radiusY: 10, width: 5, rotation: 15 });
    const options = readRegionParameters(doc);
    assert.equal(options.distance, 20);
    assert.equal(options.direction, 30);
    await configure(doc, { distance: 40 });
    const shape = doc.updateData.shapes[0];
    assert.equal(shape.rotation, 45);
    assert.equal(shape.x, 700);
    assert.equal(shape.y, 600);
    if (variant === "ellipse") {
      assert.equal(shape.radiusX, 800);
      assert.equal(shape.radiusY, 200);
    } else if (variant === "rectangle") {
      assert.equal(shape.width, 800);
      assert.equal(shape.height, 100);
    } else {
      assert.equal(shape.length, 800);
      assert.equal(shape.width, 100);
    }
  }
});

test("blank rectangle width and ellipse Y radius track the size formula", () => {
  assert.equal(createShape({ variant: "rectangle" }, 30).height, 30);
  assert.equal(createShape({ variant: "ellipse" }, 30).radiusY, 30);
  assert.equal(createShape({ variant: "rectangle", width: 10 }, 30).height, 10);
  assert.equal(createShape({ variant: "ellipse", radiusY: 5 }, 30).radiusY, 5);
});
