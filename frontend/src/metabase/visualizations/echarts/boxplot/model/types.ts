import type {
  BoxPlotPointsMode,
  BoxPlotShowValuesMode,
  BoxPlotWhiskerType,
  DatasetColumn,
  RowValue,
} from "metabase-types/api";

import type {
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

export type BoxPlotSeriesModel = RegularSeriesModel;

export type BoxPlotChartModel = {
  // Core data
  boxPlotData: BoxPlotDatum[];
  dataset: ChartDataset;

  // Dimension model for column info
  dimensionModel: DimensionModel;

  // Column lookup
  columnByDataKey: Record<DataKey, DatasetColumn>;

  // Series (single series - BoxPlot only supports one metric)
  seriesModels: BoxPlotSeriesModel[];

  // Axis models
  xAxisModel: CategoryXAxisModel;
  leftAxisModel: YAxisModel | null;
  rightAxisModel: YAxisModel | null;
  yAxisScaleTransforms: NumericAxisScaleTransforms;

  // BoxPlot-specific display settings
  pointsMode: BoxPlotPointsMode;
  whiskerType: BoxPlotWhiskerType;
  showMean: boolean;
  showValuesMode: BoxPlotShowValuesMode | null;
  labelFormatter: LabelFormatter | null;
  labelFrequency: BoxPlotLabelFrequency;
};
