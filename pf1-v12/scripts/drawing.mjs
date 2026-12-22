import { MODULE_ID } from "./constants.mjs";
import { createShape } from "./regions.mjs";

export const DRAWING_TOOLS = Object.freeze({
  pf1trapezoid: { variant: "trapezoid", nearWidth: 5, farWidth: 10 },
  pf1cross: { variant: "cross", armWidth: 5 },
  pf1star: { variant: "star", points: 5, innerRatio: 50 }
});

export function drawingOptions(tool) {
  const defaults = DRAWING_TOOLS[tool];
  if (!defaults) return null;
  const options = { ...defaults };
  // Toolbar defaults are specified in feet; all stored dimensions use scene units.
  for (const key of ["nearWidth", "farWidth", "armWidth"]) {
    if (key in options) options[key] = pf1.utils.convertDistance(options[key])[0];
  }
  return options;
}

/** Extend the configured layer, leaving native tools and their lifecycle intact. */
export function additionalRegionLayer(Base) {
  return class AdditionalRegionLayer extends Base {
    _createDragPreviewData(event) {
      const data = super._createDragPreviewData(event);
      if (DRAWING_TOOLS[game.activeTool]) data.highlightMode = "shapes";
      return data;
    }

    _createDragShapeData(event) {
      const data = super._createDragShapeData(event);
      const options = drawingOptions(game.activeTool);
      if (!options) return data;
      event.interactionData.pf1AdditionalShape = { options, distance: 0 };
      return { ...data, type: "polygon", points: [0, 0, 0, 0], origin: { x: 0, y: 0 } };
    }

    _onDragLeftStart(event) {
      super._onDragLeftStart(event);
      if (event.interactionData.pf1AdditionalShape) {
        // A regular polygon completes with one drag, unlike the free polygon tool.
        event.interactionData.cancelled = true;
      }
    }

    _onDragLeftMove(event) {
      const interaction = event.interactionData;
      const custom = interaction.pf1AdditionalShape;
      if (!custom) return super._onDragLeftMove(event);
      // Reuse native cone sizing/angle snapping, with geometric (smooth) distances.
      const driver = custom.driver ??= new foundry.data.ConeShapeData({
        x: interaction.origin.x, y: interaction.origin.y, radius: 0,
        angle: 90, rotation: 0, gridBased: false
      }, { parent: interaction.preview.document });
      driver._onDragMove(event);
      const pixelsPerUnit = canvas.dimensions.distancePixels;
      custom.distance = driver.radius / pixelsPerUnit;
      const origin = { x: driver.x, y: driver.y };
      const hole = interaction.shape.hole;
      const shape = custom.distance > 0 ? createShape(custom.options, custom.distance, {
        pixelsPerUnit, origin, gridBased: false,
        direction: driver.rotation + (custom.options.variant === "star" ? 90 : 0)
      }) : { type: "polygon", origin, points: [origin.x, origin.y, origin.x, origin.y] };
      interaction.shape.updateSource({ ...shape, hole });
      this._updateDragPreview(event);
    }

    _updateDragPreview(event) {
      super._updateDragPreview(event);
      const interaction = event.interactionData;
      const custom = interaction.pf1AdditionalShape;
      if (!custom) return;
      const original = interaction.preview._original?.document;
      const namespace = { ...(original?.flags?.[MODULE_ID] ?? {}) };
      const byShape = { ...namespace.byShape };
      if (!namespace.byShape && namespace.variant) {
        for (let i = 0; i < (original?.shapes.length ?? 0); i++) byShape[i] = { ...namespace };
      }
      const index = original?.shapes.length ?? 0;
      const metadata = { ...custom.options, distance: custom.distance, schema: 2 };
      byShape[index] = metadata;
      interaction.preview.document.updateSource({
        highlightMode: "shapes",
        [`flags.${MODULE_ID}`]: { ...namespace, ...(original ? {} : metadata), byShape }
      });
    }

    _onDragLeftDrop(event) {
      const interaction = event.interactionData;
      if (interaction.pf1AdditionalShape) {
        // Core polygon completion removes a temporary final vertex. Supply it
        // explicitly, so the completed regular polygon retains every real vertex.
        const points = interaction.shape.points;
        interaction.shape.updateSource({ points: [...points, points[0], points[1]] });
        interaction.cancelled = true;
      }
      return super._onDragLeftDrop(event);
    }

    async _commitDragLeftDrop(event) {
      const interaction = event.interactionData;
      const original = interaction.preview?._original;
      if (!interaction.pf1AdditionalShape || !original) return super._commitDragLeftDrop(event);
      if (original.document.locked) return;
      interaction.clearPreviewContainer = false;
      try {
        const data = interaction.preview.document.toObject();
        await original.document.update({ shapes: data.shapes, highlightMode: data.highlightMode, [`flags.${MODULE_ID}`]: data.flags[MODULE_ID] });
      } finally { this.clearPreviewContainer(); }
    }
  };
}

export function installDrawingLayer() {
  const config = CONFIG.Canvas.layers.regions;
  config.layerClass = additionalRegionLayer(config.layerClass);
}
