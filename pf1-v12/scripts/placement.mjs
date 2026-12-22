import { getOptions } from "./constants.mjs";

const ELLIPSE_PLACEMENT = Symbol.for("pf1-additional-templates.ellipsePlacement");

/** PF1 decides to auto-place self-origin circles before its configuration hook.
 * Ellipses need the interactive path so the normal rotation callback
 * can run. Keep PF1's own creation, cancellation and targeting workflow intact.
 */
export function installEllipsePlacement(ActionUse = pf1.components.ActionUse) {
  const original = ActionUse.prototype.placeArea;
  if (original[ELLIPSE_PLACEMENT]) return;
  async function placeArea(options = {}) {
    const ellipse = getOptions(this.action);
    if (ellipse?.variant === "ellipse" && options.autoPlace) {
      return original.call(this, { ...options, autoPlace: false });
    }
    return original.call(this, options);
  }
  Object.defineProperty(placeArea, ELLIPSE_PLACEMENT, { value: true });
  ActionUse.prototype.placeArea = placeArea;
}
