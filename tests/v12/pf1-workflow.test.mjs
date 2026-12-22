import test from "node:test";
import assert from "node:assert/strict";
import { existsSync, readFileSync } from "node:fs";
import path from "node:path";
import { runInNewContext } from "node:vm";
import { configureActionRegion } from "../../pf1-v12/scripts/regions.mjs";
import { MODULE_ID } from "../../pf1-v12/scripts/constants.mjs";
import { installEllipsePlacement } from "../../pf1-v12/scripts/placement.mjs";

const mapPath = process.env.PF1_SOURCE_MAP ?? path.join(process.env.LOCALAPPDATA ?? "", "FoundryVTT/Data/systems/pf1/pf1.mjs.map");

function fixture({ variant = "ring", count = 1, clicks = ["place"], self = false, dimensions = {}, smooth = false } = {}) {
  const map = JSON.parse(readFileSync(mapPath, "utf8"));
  const source = map.sourcesContent[map.sources.findIndex((s) => s.endsWith("/components/action-use.mjs"))];
  // Execute the installed system's unchanged placement/count/undo methods.
  const start = source.indexOf("  async promptAreaPlacement()");
  const end = source.indexOf("  /**\n   * Dice So Nice", start);
  assert.ok(start >= 0 && end > start, "PF1 source structure changed; review integration");
  const calls = [];
  const scene = { dimensions: { width: 10000, height: 10000 } };
  class Region {
    constructor(data, { parent = scene } = {}) { this.parent = parent; this.data = structuredClone(data); }
    get shapes() {
      return this.data.shapes.map((shape) => {
        Object.defineProperty(shape, "move", { configurable: true, value(origin) {
          const old = shape.origin ?? { x: shape.x, y: shape.y };
          if (shape.points) shape.points = shape.points.map((v, i) => v + (i % 2 ? origin.y - old.y : origin.x - old.x));
          if (shape.origin) shape.origin = { x: origin.x, y: origin.y };
          else Object.assign(shape, origin);
        } });
        return shape;
      });
    }
    toObject() { return structuredClone(this.data); }
    async update(update) { Object.assign(this.data, structuredClone(update)); return this; }
    async delete() { this.deleted = true; }
    static async create(data, options) { return new Region(data, options); }
  }
  const sandbox = {
    console, structuredClone, Symbol,
    RollPF: { safeRollSync: (formula) => ({ total: Number(formula) }) },
    game: { user: { color: "#ff0000" }, time: { worldTime: 100 } },
    CONST: { REGION_VISIBILITY: { ALWAYS: 2 } },
    CONFIG: { Region: { documentClass: Region } },
    ui: { notifications: { warn() {}, info: () => ({ update() {}, remove() {} }) } },
    canvas: {
      scene, dimensions: { distancePixels: 20 }, level: { id: "level" }, grid: { distance: 5 },
      regions: { async placeRegion(data, options) {
        calls.push({ data: structuredClone(data), options });
        const click = clicks.shift() ?? "place";
        const region = new Region(data);
        if (click === "cancel") region.data.shapes = [];
        if (click === "shift") options.preConfirm({ event: { shiftKey: true } });
        return region;
      } }
    },
    pf1: {
      documents: { RegionDocumentPF: Region },
      utils: {
        convertDistance: (d) => [d],
        internal: {
          MinimizeApps: class { [Symbol.dispose]() {} },
          callHook: (name, ...args) => {
            assert.equal(name, "pf1.action.template.configure");
            const prior = game.settings.get;
            game.settings.get = () => smooth;
            try { configureActionRegion(...args); } finally { game.settings.get = prior; }
          }
        }
      }
    }
  };
  const ActionUse = runInNewContext(`(class ActionUse { ${source.slice(start, end)} })`, sandbox);
  installEllipsePlacement(ActionUse);
  const use = new ActionUse();
  use.item = { name: "Spell" };
  use.action = {
    uuid: "Item.spell.Action.action", name: "Area", flags: { [MODULE_ID]: { variant, ...dimensions } },
    areaTemplate: { type: variant === "trapezoid" ? "line" : ["cone", "rectangle", "line"].includes(variant) ? variant : "circle", size: "20", expansion: "emanation", origin: { self } },
    duration: { units: "round" }, getDuration: async () => 60
  };
  use.token = self ? { id: "caster", _source: { x: 50, y: 50, width: 1, height: 1, shape: 1 }, getCenterPoint: () => ({ x: 100, y: 100 }), getMovementOrigin: () => ({ x: 100, y: 100 }) } : null;
  use.actor = { getCombatants: () => [] };
  use.shared = { config: { areaTemplate: true, templateCount: count }, useTargets: true, targetDisposition: -1 };
  return { use, calls };
}

test("installed PF1 workflow creates two rings as two native shapes in one Region", { skip: !existsSync(mapPath) }, async () => {
  const { use, calls } = fixture({ count: 2 });
  assert.equal(await use.promptAreaPlacement(), true);
  assert.equal(calls.length, 2);
  assert.deepEqual(Array.from(use.shared.template.shapes, (s) => s.type), ["ring", "ring"]);
  assert.equal(use.shared.template.data.flags.pf1.duration, 60);
  assert.equal(use.shared.template.data.flags.pf1.origin.uuid, use.action.uuid);
  assert.equal(use.shared.template.data.flags.pf1.targeting.disposition, -1);
});

test("installed PF1 right-click workflow undoes an area then cancels the empty Region", { skip: !existsSync(mapPath) }, async () => {
  const { use } = fixture({ count: 2, clicks: ["place", "cancel", "cancel"] });
  assert.equal(await use.promptAreaPlacement(), false);
  assert.equal(use.shared.template.deleted, true);
  assert.equal(use.shared.template.shapes.length, 0);
});

test("installed PF1 Shift-confirm ends placement without creating the preview", { skip: !existsSync(mapPath) }, async () => {
  const { use } = fixture({ clicks: ["shift"] });
  assert.equal(await use.promptAreaPlacement(), true);
  assert.equal(use.shared.template, undefined);
});

test("installed PF1 self-origin emanation centres and attaches a native custom area", { skip: !existsSync(mapPath) }, async () => {
  for (const variant of ["circle", "cross", "star", "ring"]) {
    const { use, calls } = fixture({ variant, self: true });
    assert.equal(await use.promptAreaPlacement(), true);
    assert.equal(calls.length, 0);
    const region = use.shared.template;
    assert.equal(region.data.attachment.token, "caster");
    const shape = region.shapes[0];
    const origin = shape.origin ?? { x: shape.x, y: shape.y };
    assert.equal(origin.x, 100);
    assert.equal(origin.y, 100);
  }
});

test("installed PF1 self-origin directional previews keep the caster origin and use mouse aiming", { skip: !existsSync(mapPath) }, async () => {
  for (const variant of ["cone", "line", "trapezoid", "rectangle"]) {
    const { use, calls } = fixture({ variant, self: true });
    assert.equal(await use.promptAreaPlacement(), true);
    const data = calls[0].data;
    assert.equal(data.shapes[0].origin?.x ?? data.shapes[0].x, 100);
    assert.equal(data.shapes[0].origin?.y ?? data.shapes[0].y, 100);
    if (variant === "rectangle") {
      assert.equal(data.shapes[0].anchorX, 0.5);
      assert.equal(data.shapes[0].anchorY, 0.5);
    }
    const moves = [], turns = [];
    const current = { move: (...args) => moves.push(args), rotate: (delta) => turns.push(delta) };
    assert.equal(calls[0].options.onMove({ shape: current, position: { x: 100, y: 400 }, snap: false }), false);
    assert.equal(moves[0][0].x, 100);
    assert.equal(moves[0][0].y, 100);
    assert.equal(moves[0][1].snap, false);
    if (variant !== "rectangle") assert.equal(turns[0], 90);
    else assert.equal(turns.length, 0);
  }
});

test("smooth item setting changes both native geometry and highlighting, default stays grid shaped", { skip: !existsSync(mapPath) }, async () => {
  for (const variant of ["circle", "cone", "ellipse", "ring", "rectangle", "line", "cross"]) {
    for (const smooth of [false, true]) {
      const { use } = fixture({ variant, smooth });
      assert.equal(await use.promptAreaPlacement(), true);
      const region = use.shared.template.data;
      assert.equal(region.highlightMode, smooth ? "shapes" : "coverage");
      if (region.shapes[0].type !== "polygon") assert.equal(region.shapes[0].gridBased, !smooth);
    }
  }
});

test("installed PF1 workflow places independent ellipse radii, rectangle sides and line width", { skip: !existsSync(mapPath) }, async () => {
  for (const variant of ["ellipse", "rectangle", "line"]) {
    const { use } = fixture({ variant, dimensions: { radiusY: 10, width: 5, rotation: 30 } });
    assert.equal(await use.promptAreaPlacement(), true);
    const shape = use.shared.template.shapes[0];
    assert.equal(shape.type, variant);
    assert.equal(shape.rotation, 30);
    if (variant === "ellipse") {
      assert.equal(shape.radiusX, 400);
      assert.equal(shape.radiusY, 200);
    } else if (variant === "rectangle") {
      assert.equal(shape.width, 400);
      assert.equal(shape.height, 100);
    } else {
      assert.equal(shape.length, 400);
      assert.equal(shape.width, 100);
    }
  }
});

test("self-origin ellipses always preview for wheel rotation, like rectangles", { skip: !existsSync(mapPath) }, async () => {
  const { use, calls } = fixture({ variant: "ellipse", self: true, dimensions: { radiusY: 10 } });
  assert.equal(await use.promptAreaPlacement(), true);
  assert.equal(calls.length, 1);
  const region = use.shared.template.data;
  assert.equal(region.shapes[0].type, "ellipse");
  assert.equal(region.shapes[0].radiusX, 400);
  assert.equal(region.shapes[0].radiusY, 200);
  assert.equal(region.attachment.token, "caster");
  assert.equal(region.flags.pf1.duration, 60);
  const shape = { rotation: 0, rotate(delta) { this.rotation += delta; }, move(point) { this.origin = point; } };
  calls[0].options.onRotate({ shape, event: { delta: 1 } });
  assert.equal(shape.rotation, 5);
  calls[0].options.onMove({ shape, position: { x: 999, y: 999 } });
  assert.equal(shape.rotation, 5);
  assert.equal(shape.origin.x, 100);
  assert.equal(shape.origin.y, 100);
});

test("ellipse rotation preview preserves native cancellation and early confirmation", { skip: !existsSync(mapPath) }, async () => {
  const cancelled = fixture({ variant: "ellipse", self: true, clicks: ["cancel"] });
  assert.equal(await cancelled.use.promptAreaPlacement(), false);
  assert.equal(cancelled.use.shared.template, undefined);
  const early = fixture({ variant: "ellipse", self: true, clicks: ["shift"] });
  assert.equal(await early.use.promptAreaPlacement(), true);
  assert.equal(early.use.shared.template, undefined);
});

test("circle and ring retain their immediate self placement", { skip: !existsSync(mapPath) }, async () => {
  for (const variant of ["circle", "ring"]) {
    const { use, calls } = fixture({ variant, self: true });
    assert.equal(await use.promptAreaPlacement(), true);
    assert.equal(calls.length, 0);
  }
});

test("ellipse placement integration installs once and forwards unrelated parameters", async () => {
  let received;
  class ActionUse {
    action = { areaTemplate: { type: "circle" }, flags: { [MODULE_ID]: { variant: "ellipse" } } };
    async placeArea(options) { received = options; return "region"; }
  }
  installEllipsePlacement(ActionUse);
  const first = ActionUse.prototype.placeArea;
  installEllipsePlacement(ActionUse);
  assert.equal(ActionUse.prototype.placeArea, first);
  assert.equal(await new ActionUse().placeArea({ autoPlace: true, selfOrigin: true, retained: 42 }), "region");
  assert.deepEqual(received, { autoPlace: false, selfOrigin: true, retained: 42 });
});
