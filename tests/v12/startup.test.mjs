import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { MODULE_ID } from "../../pf1-v12/scripts/constants.mjs";

test("v12 registers native region hooks and toolbar without dependency APIs", async () => {
  const previous = { Hooks: globalThis.Hooks, game: globalThis.game, ui: globalThis.ui, CONFIG: globalThis.CONFIG, pf1: globalThis.pf1, foundry: globalThis.foundry, canvas: globalThis.canvas };
  const hooks = new Map();
  const module = {};
  const settings = [];
  try {
    globalThis.pf1 = { components: { ActionUse: class ActionUse { async placeArea() {} } } };
    globalThis.canvas = { scene: { grid: { distance: 5 } } };
    globalThis.CONFIG = { Canvas: { layers: { regions: { layerClass: class RegionLayer {} } } } };
    globalThis.foundry = {
      data: { PolygonShapeData: class Polygon { _createControlHandles() {} moveControlHandle() {} } },
      canvas: { containers: { ShapeControls: class Controls { _prepareDragDropUpdate() {} _refresh() {} } } }
    };
    globalThis.Hooks = { once: (key, fn) => hooks.set(key, fn), on: (key, fn) => hooks.set(key, fn) };
    globalThis.game = {
      system: { id: "pf1", version: "12.0" }, release: { generation: 14 },
      modules: new Map([[MODULE_ID, module]]), user: { can: (permission) => permission === "REGION_CREATE" },
      settings: { register: (...args) => settings.push(args) }
    };
    await import("../../pf1-v12/scripts/main.mjs");
    hooks.get("init")();
    assert.equal(typeof hooks.get("pf1.action.template.configure"), "function");
    assert.equal(typeof hooks.get("renderActionSheet"), "function");
    assert.equal(typeof hooks.get("renderRegionConfig"), "function");
    assert.equal(typeof hooks.get("renderShapeConfig"), "function");
    assert.equal(settings[0][1], "smoothAreaTemplates");
    assert.equal(settings[0][2].default, false);
    assert.equal(typeof module.api.preview, "function");
    assert.equal(typeof module.api.configure, "function");
    const controls = { regions: { tools: {} } };
    hooks.get("getSceneControlButtons")(controls);
    for (const key of ["trapezoid", "cross", "star"]) {
      assert.equal(controls.regions.tools[`pf1${key}`].visible, true);
      assert.equal(controls.regions.tools[`pf1${key}`].creation, true);
      assert.equal(controls.regions.tools[`pf1${key}`].button, undefined);
      assert.equal(controls.regions.tools[`pf1${key}`].onChange, undefined);
    }
    assert.equal(controls.regions.tools.pf1AdditionalTemplates, undefined);
    assert.equal(controls.regions.tools.pf1cone, undefined);
    assert.equal(controls.regions.tools.pf1ring, undefined);
    assert.equal(controls.templates, undefined);
  } finally { Object.assign(globalThis, previous); }
});

test("distribution manifests cap each PF1 major and remove v12 dependencies", () => {
  const legacy = JSON.parse(readFileSync(new URL("../../module.json", import.meta.url)));
  const modern = JSON.parse(readFileSync(new URL("../../pf1-v12/module.json", import.meta.url)));
  assert.equal(legacy.relationships.systems[0].compatibility.maximum, "11.999");
  assert.equal(modern.relationships.systems[0].compatibility.minimum, "12.0");
  assert.equal(modern.relationships.systems[0].compatibility.maximum, "12.999");
  assert.equal(modern.relationships.requires, undefined);
  assert.equal(modern.id, legacy.id);
  assert.equal(modern.compatibility.minimum, "14.370");
});
