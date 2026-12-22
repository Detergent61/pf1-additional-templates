import assert from "node:assert/strict";
import test from "node:test";
import { ADVANCED_ID, getOptions, MODULE_ID, VARIANTS } from "../scripts/constants.mjs";
import { compatibleAdvancedFlags, resolveSelection, selectedValue, selectionUpdates, variantValue } from "../scripts/selection.mjs";

test("all custom selections round-trip alongside ordinary core types", () => {
  for (const [variant, { type }] of Object.entries(VARIANTS)) {
    const value = variantValue(variant);
    const update = selectionUpdates(value);
    assert.deepEqual(resolveSelection(value), { variant, type });
    assert.equal(update["measureTemplate.type"], type);
    assert.equal(update[`flags.${MODULE_ID}.variant`], variant);
    assert.equal(selectedValue(type, { [MODULE_ID]: { variant } }), value);
    assert.equal(selectionUpdates(value, { measured: true }).t, type);
  }
  for (const type of ["", "circle", "ray", "rect"]) {
    assert.deepEqual(resolveSelection(type), { type, variant: "" });
    assert.equal(selectionUpdates(type)[`flags.${MODULE_ID}.variant`], "");
  }
  assert.throws(() => resolveSelection(variantValue("missing")), /Unknown/);
});

test("Cone is the single selection for both existing and formerly adjustable cones", () => {
  assert.equal(variantValue("cone"), "cone");
  assert.deepEqual(resolveSelection("cone"), { variant: "cone", type: "cone" });
  assert.deepEqual(resolveSelection(`${MODULE_ID}:cone`), { variant: "cone", type: "cone" });
  assert.equal(selectedValue("cone", { [MODULE_ID]: { variant: "cone", angle: 120 } }), "cone");
  assert.equal(selectionUpdates("cone")[`flags.${MODULE_ID}.variant`], "cone");
});

test("existing cones expose angle controls without requiring a saved custom variant", () => {
  const action = { measureTemplate: { type: "cone" }, flags: {} };
  assert.equal(getOptions(action).angle, 90);
  assert.equal(getOptions({ t: "cone", angle: 60, flags: {} }).angle, 60);
  assert.equal(getOptions({ ...action, flags: { [MODULE_ID]: { angle: 120 } } }).angle, 120);
  assert.deepEqual(action.flags, {});
});

test("shape switches preserve compatible placement and clear incompatible attachment", () => {
  const flags = { [ADVANCED_ID]: { placementType: "self", movesWithToken: true, deletion: "timespan", textureAlpha: 0.25 } };
  const ring = selectionUpdates(variantValue("ring"), { flags });
  assert.equal(ring[`flags.${ADVANCED_ID}.placementType`], "self");
  assert.equal(ring[`flags.${ADVANCED_ID}.movesWithToken`], true);
  const cone = selectionUpdates(variantValue("cone"), { flags });
  assert.equal(cone[`flags.${ADVANCED_ID}.placementType`], "self");
  assert.equal(cone[`flags.${ADVANCED_ID}.movesWithToken`], false);
  assert.equal(flags[ADVANCED_ID].movesWithToken, true);
  assert.equal(flags[ADVANCED_ID].textureAlpha, 0.25);
});

test("splash is exclusive to ordinary circles and directional shapes reject grid placement", () => {
  assert.equal(compatibleAdvancedFlags("circle", "", { placementType: "splash" }).placementType, "splash");
  for (const variant of ["cross", "star", "ring"]) {
    assert.equal(compatibleAdvancedFlags("circle", variant, { placementType: "splash" }).placementType, "grid");
  }
  for (const [type, variant] of [["cone", "cone"], ["ray", "trapezoid"]]) {
    assert.equal(compatibleAdvancedFlags(type, variant, { placementType: "grid" }).placementType, "selectTargetSquare");
  }
  assert.equal(compatibleAdvancedFlags("rect", "", { placementType: "self" }).placementType, "centered");
});
