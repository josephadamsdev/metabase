import type { ChartMeasurements } from "metabase/visualizations/echarts/cartesian/chart-measurements/types";
import type { DataKey } from "metabase/visualizations/echarts/cartesian/model/types";
import type { RowValue } from "metabase-types/api";

import type { BoxPlotDatum } from "../model/types";
import type { LabelLayoutMode, ValueTransformer } from "../utils";

export type BoxPlotLabelOverflow = {
  top: number;
  bottom: number;
};

export type BoxPlotSideLabelOverflow = {
  left: number;
  right: number;
  leftYAxisOffset: number;
  rightYAxisOffset: number;
};

export type BoxPlotPadding = {
  top: number;
  right: number;
  bottom: number;
  left: number;
};

export type BoxPlotLayoutModel = {
  categoryCount: number;
  categoryWidth: number;
  labelLayoutMode: LabelLayoutMode;
  boxWidth: number;
  boxHalfWidth: number;
  symbolSize: number;
  meanSymbolSize: number;
  labelOffset: number;

  seriesCount: number;
  subcategoryWidth: number;
  getSeriesXOffsetPixels: (seriesIndex: number, seriesCount?: number) => number;

  labelOverflow: BoxPlotLabelOverflow;
  sideLabelOverflow: BoxPlotSideLabelOverflow;
  adjustedPadding: BoxPlotPadding;
  xAxisOffset: number;

  chartMeasurements: ChartMeasurements;

  datumLookup: Map<DataKey, Map<RowValue, BoxPlotDatum>>;
  transformValue: ValueTransformer;
};
