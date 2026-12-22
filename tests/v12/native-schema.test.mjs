import test from "node:test";
import assert from "node:assert/strict";
import { existsSync } from "node:fs";
import path from "node:path";
import { pathToFileURL } from "node:url";
import { createShape } from "../../pf1-v12/scripts/regions.mjs";

// Optional integration against the user's installed, licensed Foundry source.
// No Foundry code is bundled in this project or its distributions.
const root = process.env.FOUNDRY_APP_PATH ?? path.join(process.env.LOCALAPPDATA ?? "", "Programs/Foundry Virtual Tabletop/resources/app");
const entry = path.join(root, "common/server.mjs");
test("generated shapes validate against the installed Foundry v14 data models", { skip: !existsSync(entry) }, async () => {
  const foundry = await import(pathToFileURL(entry).href);
  const classes = { polygon: foundry.data.PolygonShapeData, cone: foundry.data.ConeShapeData, ring: foundry.data.RingShapeData,
    ellipse: foundry.data.EllipseShapeData, rectangle: foundry.data.RectangleShapeData, line: foundry.data.LineShapeData, circle: foundry.data.CircleShapeData };
  for (const variant of ["cone", "trapezoid", "cross", "star", "ring", "ellipse", "rectangle", "line", "circle"]) {
    const source = createShape({ variant }, 20, { pixelsPerUnit: 20 });
    const shape = new classes[source.type](source, { strict: true });
    assert.equal(shape.validate(), true);
    assert.equal(shape.invalid, false);
    const restored = new classes[source.type](JSON.parse(JSON.stringify(shape.toObject())), { strict: true });
    assert.deepEqual(restored.toObject(), shape.toObject());
  }
});

test("native ring grid geometry contains an outer boundary and inner hole", { skip: !existsSync(entry) }, async () => {
  const foundry = await import(pathToFileURL(entry).href);
  const grid = new foundry.grid.SquareGrid({ size: 100, distance: 5 });
  const ring = createShape({ variant: "ring", innerRadius: 10 }, 20, { pixelsPerUnit: 20 });
  const [inner, outer] = grid.getRing({ x: 0, y: 0 }, ring.radius / 20, ring.innerWidth / 20, ring.outerWidth / 20);
  assert.equal(Math.max(...inner.map((p) => p.x)), 200);
  assert.equal(Math.max(...outer.map((p) => p.x)), 400);
});
