import assert from "node:assert/strict";
import test from "node:test";
import { createGeometry, normalizeOptions, validateOptions } from "../scripts/geometry.mjs";

test("trapezoid uses independently sized ends and rotates about the near edge", () => {
  const shape = createGeometry({ variant: "trapezoid", nearWidth: 10, farWidth: 30 }, 20);
  assert.equal(shape.contains(0, 5), true);
  assert.equal(shape.contains(10, 9), true);
  assert.equal(shape.contains(10, 11), false);
  assert.equal(shape.contains(20, 15), true);
  assert.equal(shape.contains(-0.1, 0), false);
  const rotated = createGeometry({ variant: "trapezoid", nearWidth: 10, farWidth: 30 }, 20, 90);
  assert.equal(rotated.contains(-9, 10), true);
  assert.equal(rotated.contains(10, 0), false);
});

test("trapezoids ignore saved rotation offsets while retaining directional aiming", () => {
  const options = { variant: "trapezoid", nearWidth: 10, farWidth: 30, rotation: 45 };
  const shape = createGeometry(options, 20, 90);
  const expected = createGeometry({ ...options, rotation: 0 }, 20, 90);
  assert.deepEqual(shape.points, expected.points);
  assert.equal(shape.contains(-9, 10), true);
  assert.equal(options.rotation, 45);
});

test("zero-width trapezoid end forms a triangle", () => {
  const shape = createGeometry({ variant: "trapezoid", nearWidth: 0, farWidth: 20 }, 20);
  assert.equal(shape.contains(0, 0), true);
  assert.equal(shape.contains(1, 2), false);
  assert.equal(shape.contains(10, 4), true);
});

test("cross includes all four arms and excludes all four corner gaps", () => {
  const shape = createGeometry({ variant: "cross", armWidth: 5 }, 20);
  for (const p of [[0, 0], [19, 0], [-19, 0], [0, 19], [0, -19], [2.5, 19]]) {
    assert.equal(shape.contains(...p), true, p.join(","));
  }
  for (const p of [[10, 10], [-10, 10], [10, -10], [-10, -10], [21, 0]]) {
    assert.equal(shape.contains(...p), false, p.join(","));
  }
  assert.equal(createGeometry({ variant: "cross", armWidth: 5, rotation: 45 }, 20).contains(10, 10), true);
});

test("star has configurable point count and excludes valleys", () => {
  const shape = createGeometry({ variant: "star", points: 5, innerRatio: 40 }, 20);
  assert.equal(shape.points.length, 10);
  assert.equal(shape.contains(0, 0), true);
  assert.equal(shape.contains(0, -19), true);
  assert.equal(shape.contains(0, 19), false);
  assert.equal(createGeometry({ variant: "star", points: 8 }, 20).points.length, 16);
});

test("ring excludes its centre and preserves both circular boundaries", () => {
  const shape = createGeometry({ variant: "ring", innerRadius: 10 }, 20);
  assert.equal(shape.contains(0, 0), false);
  assert.equal(shape.contains(9.9, 0), false);
  assert.equal(shape.contains(10, 0), true);
  assert.equal(shape.contains(15, 0), true);
  assert.equal(shape.contains(20, 0), true);
  assert.equal(shape.contains(20.01, 0), false);
  assert.equal(createGeometry({ variant: "ring", innerRadius: 0 }, 20).contains(0, 0), true);
});

test("blank ring radius scales with outer radius and pixel scale is applied once", () => {
  assert.equal(createGeometry({ variant: "ring", innerRadius: null }, 40).inner, 20);
  const shape = createGeometry({ variant: "ring", innerRadius: "" }, 20, 0, 20);
  assert.equal(shape.outer, 400);
  assert.equal(shape.inner, 200);
  assert.equal(shape.contains(199, 0), false);
  assert.equal(shape.contains(250, 0), true);
  assert.equal(createGeometry({ variant: "cross", armWidth: 5 }, 20, 0, 20).contains(50, 350), true);
});

test("dimensions and cone angles handle edge values deterministically", () => {
  assert.equal(normalizeOptions({ angle: 720 }).angle, 360);
  assert.equal(normalizeOptions({ angle: 0 }).angle, 1);
  assert.equal(normalizeOptions({ points: 100 }).points, 32);
  assert.equal(normalizeOptions({ nearWidth: 0 }).nearWidth, 0);
  assert.throws(() => validateOptions({ variant: "ring", innerRadius: 20 }, 20), /inner radius/);
  assert.throws(() => validateOptions({ variant: "trapezoid", nearWidth: 0, farWidth: 0 }, 20), /width/);
  assert.throws(() => validateOptions({ variant: "star" }, 0), /size/);
});
