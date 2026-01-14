import type {
  BoxPlotPointsMode,
  BoxPlotShowValuesMode,
  BoxPlotWhiskerType,
  DatasetColumn,
  RowValue,
} from "metabase-types/api";

import type {
  BreakoutSeriesModel,
  CategoryXAxisModel,
  ChartDataset,
  DataKey,
  DimensionModel,
  LabelFormatter,
  NumericAxisScaleTransforms,
  RegularSeriesModel,
  YAxisModel,
} from "../../cartesian/model/types";

export type { BoxPlotPointsMode, BoxPlotShowValuesMode, BoxPlotWhiskerType };

export type BoxPlotDatum = {
  category: RowValue;
  seriesKey: DataKey;
  seriesIndex: number;
  min: number;
  q1: number;
  median: number;
  q3: number;
  max: number;
  mean: number;
  outliers: number[];
  rawValues: number[];
};

export type BoxPlotLabelFrequency = "fit" | "all";

export type BoxPlotSeriesModel = RegularSeriesModel | BreakoutSeriesModel;

export type BoxPlotChartModel = {
  // Core data - flattened across all series
  boxPlotData: BoxPlotDatum[];
  dataset: ChartDataset;

  // Multi-series data structures
  boxPlotDataBySeries: Map<DataKey, BoxPlotDatum[]>;
  categories: RowValue[];
  seriesCount: number;

  // Dimension model for column info
  dimensionModel: DimensionModel;

  // Breakout column info (if using breakout mode)
  breakoutColumn?: DatasetColumn;

  // Column lookup
  columnByDataKey: Record<DataKey, DatasetColumn>;

  // Series models (multiple for multi-series)
  seriesModels: BoxPlotSeriesModel[];

  // Axis models
  xAxisModel: CategoryXAxisModel;
  leftAxisModel: YAxisModel | null;
  rightAxisModel: YAxisModel | null;
  yAxisScaleTransforms: NumericAxisScaleTransforms;

  // Series axis assignment for yAxisIndex
  leftAxisSeriesKeys: Set<DataKey>;
  rightAxisSeriesKeys: Set<DataKey>;

  // BoxPlot-specific display settings
  pointsMode: BoxPlotPointsMode;
  whiskerType: BoxPlotWhiskerType;
  showMean: boolean;
  showValuesMode: BoxPlotShowValuesMode | null;
  labelFormatter: LabelFormatter | null;
  labelFrequency: BoxPlotLabelFrequency;
};
