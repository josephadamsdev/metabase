import type { NumericAxisScaleTransforms } from "../cartesian/model/types";

import {
  BOXPLOT_BOX_WIDTH_RATIO,
  BOXPLOT_MAX_BOX_WIDTH,
  BOXPLOT_MAX_SYMBOL_SIZE,
  BOXPLOT_MIN_BOX_WIDTH,
  BOXPLOT_MIN_SYMBOL_SIZE,
  BOXPLOT_SYMBOL_SIZE_RATIO,
  SIDE_LABELS_MIN_GAP_RATIO,
} from "./constants";

export type LabelLayoutMode = "side" | "vertical";

export type ValueTransformer = (value: number) => number;

export function createValueTransformer(
  yAxisScaleTransforms: NumericAxisScaleTransforms,
): ValueTransformer {
  return (value: number): number =>
    yAxisScaleTransforms.toEChartsAxisValue(value) ?? value;
}

export function getBoxPlotBoxWidth(categoryWidth: number): number {
  const rawBoxWidth = categoryWidth * BOXPLOT_BOX_WIDTH_RATIO;
  return Math.max(
    BOXPLOT_MIN_BOX_WIDTH,
    Math.min(rawBoxWidth, BOXPLOT_MAX_BOX_WIDTH),
  );
}

export function getBoxPlotSymbolSize(categoryWidth: number): number {
  const rawSymbolSize = categoryWidth * BOXPLOT_SYMBOL_SIZE_RATIO;
  return Math.max(
    BOXPLOT_MIN_SYMBOL_SIZE,
    Math.min(rawSymbolSize, BOXPLOT_MAX_SYMBOL_SIZE),
  );
}

export function getLabelLayoutMode(categoryWidth: number): LabelLayoutMode {
  const boxWidth = getBoxPlotBoxWidth(categoryWidth);
  const gap = categoryWidth - boxWidth;
  return gap >= SIDE_LABELS_MIN_GAP_RATIO * boxWidth ? "side" : "vertical";
}
