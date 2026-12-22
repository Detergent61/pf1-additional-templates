import { MODULE_ID } from "./constants.mjs";

export function registerSettings() {
  game.settings.register(MODULE_ID, "smoothAreaTemplates", {
    name: "Smooth Item Area Templates",
    hint: "Use smooth geometric outlines for newly placed item action areas instead of grid-shaped areas. This also uses geometric distances for their boundaries.",
    scope: "world", config: true, type: Boolean, default: false
  });
}

export const smoothAreaTemplates = () => game.settings.get(MODULE_ID, "smoothAreaTemplates") === true;
