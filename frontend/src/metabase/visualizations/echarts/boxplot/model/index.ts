import { memoize } from "metabase/common/hooks/use-memoized-callback";
import { NULL_DISPLAY_VALUE } from "metabase/lib/constants";
import { formatValue } from "metabase/lib/formatting";
import {
  ECHARTS_CATEGORY_AXIS_NULL_VALUE,
  X_AXIS_DATA_KEY,
} from "metabase/visualizations/echarts/cartesian/constants/dataset";
import {
  computeSplit,
  getYAxisModel,
} from "metabase/visualizations/echarts/cartesian/model/axis";
import {
  getCardsColumnByDataKeyMap,
  getDatasetKey,
  getSortedSeriesModels,
  sortDataset,
} from "metabase/visualizations/echarts/cartesian/model/dataset";
import {
  getCardSeriesModels,
  getDimensionModel,
} from "metabase/visualizations/echarts/cartesian/model/series";
import { getAxisTransforms } from "metabase/visualizations/echarts/cartesian/model/transforms";
import type {
  CategoryXAxisModel,
  ChartDataset,
  DataKey,
  Datum,
  Extent,
  LabelFormatter,
  SeriesExtents,
  YAxisModel,
} from "metabase/visualizations/echarts/cartesian/model/types";
import type { ShowWarning } from "metabase/visualizations/echarts/types";
import type { CartesianChartColumns } from "metabase/visualizations/lib/graph/columns";
import { getCartesianChartColumns } from "metabase/visualizations/lib/graph/columns";
import type { ComputedVisualizationSettings } from "metabase/visualizations/types";
import type {
  DatasetColumn,
  RawSeries,
  RowValue,
  XAxisScale,
} from "metabase-types/api";

import { computeMultiSeriesBoxPlotData } from "./dataset";
import type {
  BoxPlotChartModel,
  BoxPlotDatum,
  BoxPlotLabelFrequency,
  BoxPlotPointsMode,
  BoxPlotSeriesModel,
  BoxPlotShowValuesMode,
  BoxPlotWhiskerType,
} from "./types";

interface BoxPlotDisplaySettings {
  whiskerType: BoxPlotWhiskerType;
  pointsMode: BoxPlotPointsMode;
  showMean: boolean;
}

interface BoxPlotLabelSettings {
  showValuesMode: BoxPlotShowValuesMode | null;
  labelFormatter: LabelFormatter | null;
  labelFrequency: BoxPlotLabelFrequency;
}

function getBoxPlotSortScale(
  settings: ComputedVisualizationSettings,
): XAxisScale {
  if (settings["graph.x_axis._is_timeseries"]) {
    return "timeseries";
  }
  if (settings["graph.x_axis._is_numeric"]) {
    return "linear";
  }
  return "ordinal";
}

function createLabelFormatter(
  metricColumn: DatasetColumn | undefined,
  settings: ComputedVisualizationSettings,
): LabelFormatter {
  const columnSettings = metricColumn
    ? (settings.column?.(metricColumn) ?? {})
    : {};
  const formatting = settings["graph.label_value_formatting"];

  return memoize((value: RowValue) => {
    if (typeof value !== "number") {
      return "";
    }
    return String(
      formatValue(value, {
        column: metricColumn,
        ...columnSettings,
        jsx: false,
        compact: formatting === "compact",
      }),
    );
  });
}

function getBoxPlotDataset(
  rawSeries: RawSeries,
  chartColumns: CartesianChartColumns,
): ChartDataset {
  const dataset: Datum[] = [];
  const hasBreakout = "breakout" in chartColumns;

  for (const cardSeries of rawSeries) {
    const {
      card,
      data: { rows, cols },
    } = cardSeries;

    for (const row of rows) {
      const datum: Datum = { [X_AXIS_DATA_KEY]: row[chartColumns.dimension.index] };

      cols.forEach((col, colIndex) => {
        const breakoutValue = hasBreakout ? row[chartColumns.breakout.index] : undefined;
        const key = getDatasetKey(col, card.id, breakoutValue);
        datum[key] = row[colIndex];
      });

      dataset.push(datum);
    }
  }

  return dataset;
}

function getDisplaySettings(
  settings: ComputedVisualizationSettings,
): BoxPlotDisplaySettings {
  return {
    whiskerType: settings["boxplot.whisker_type"]!,
    pointsMode: settings["boxplot.points_mode"]!,
    showMean: settings["boxplot.show_mean"]!,
  };
}

function getLabelSettings(
  settings: ComputedVisualizationSettings,
  metricColumn: DatasetColumn | undefined,
): BoxPlotLabelSettings {
  const showValues = settings["graph.show_values"]!;

  return {
    showValuesMode: showValues ? settings["boxplot.show_values_mode"]! : null,
    labelFormatter: showValues
      ? createLabelFormatter(metricColumn, settings)
      : null,
    labelFrequency: settings["graph.label_value_frequency"]!,
  };
}

function computeSeriesExtent(seriesData: BoxPlotDatum[]): Extent | null {
  let minY = Infinity;
  let maxY = -Infinity;

  for (const datum of seriesData) {
    if (Number.isFinite(datum.min) && datum.min < minY) {
      minY = datum.min;
    }
    if (Number.isFinite(datum.max) && datum.max > maxY) {
      maxY = datum.max;
    }
    if (Number.isFinite(datum.mean)) {
      if (datum.mean < minY) {
        minY = datum.mean;
      }
      if (datum.mean > maxY) {
        maxY = datum.mean;
      }
    }
    for (const outlier of datum.outliers) {
      if (Number.isFinite(outlier)) {
        if (outlier < minY) {
          minY = outlier;
        }
        if (outlier > maxY) {
          maxY = outlier;
        }
      }
    }
  }

  if (!Number.isFinite(minY) || !Number.isFinite(maxY)) {
    return null;
  }

  return [minY, maxY];
}

function computeBoxPlotSeriesExtents(
  boxPlotDataBySeries: Map<DataKey, BoxPlotDatum[]>,
): SeriesExtents {
  const extents: SeriesExtents = {};

  for (const [dataKey, seriesData] of boxPlotDataBySeries) {
    const extent = computeSeriesExtent(seriesData);
    if (extent != null) {
      extents[dataKey] = extent;
    }
  }

  return extents;
}

function computeCombinedExtent(extents: SeriesExtents): Extent {
  let minY = Infinity;
  let maxY = -Infinity;

  for (const extent of Object.values(extents)) {
    if (extent[0] < minY) {
      minY = extent[0];
    }
    if (extent[1] > maxY) {
      maxY = extent[1];
    }
  }

  return [Number.isFinite(minY) ? minY : 0, Number.isFinite(maxY) ? maxY : 100];
}

function createXAxisFormatter(
  dimensionColumn: DatasetColumn | undefined,
  settings: ComputedVisualizationSettings,
): (value: RowValue) => string {
  const columnSettings =
    dimensionColumn != null ? (settings.column?.(dimensionColumn) ?? {}) : {};

  return (value: RowValue) => {
    if (value === ECHARTS_CATEGORY_AXIS_NULL_VALUE) {
      return NULL_DISPLAY_VALUE;
    }

    return String(
      formatValue(value, {
        column: dimensionColumn,
        ...columnSettings,
        compact: settings["graph.x_axis.axis_enabled"] === "compact",
      }),
    );
  };
}

function createXAxisModel(
  dimensionColumn: DatasetColumn | undefined,
  categoriesCount: number,
  settings: ComputedVisualizationSettings,
): CategoryXAxisModel {
  return {
    axisType: "category",
    label: dimensionColumn?.display_name,
    isHistogram: false,
    formatter: createXAxisFormatter(dimensionColumn, settings),
    valuesCount: categoriesCount,
    canBrush: false,
  };
}

function createYAxisModelWithExtent(
  seriesModels: BoxPlotSeriesModel[],
  dataset: ChartDataset,
  settings: ComputedVisualizationSettings,
  columnByDataKey: Record<string, DatasetColumn>,
  yAxisExtent: [number, number],
  yAxisScaleTransforms: ReturnType<typeof getAxisTransforms>,
): YAxisModel | null {
  const yAxisModel = getYAxisModel(
    seriesModels.map(s => s.dataKey),
    [],
    dataset,
    settings,
    columnByDataKey,
  );

  if (yAxisModel) {
    const [minY, maxY] = yAxisExtent;
    const transformedMinY = yAxisScaleTransforms.toEChartsAxisValue(minY);
    const transformedMaxY = yAxisScaleTransforms.toEChartsAxisValue(maxY);
    yAxisModel.extent = [transformedMinY ?? minY, transformedMaxY ?? maxY];
  }

  return yAxisModel;
}

function shouldAutoSplitBoxPlotYAxis(
  settings: ComputedVisualizationSettings,
  seriesModels: BoxPlotSeriesModel[],
  seriesExtents: SeriesExtents,
): boolean {
  if (!settings["graph.y_axis.auto_split"]) {
    return false;
  }

  if (seriesModels.length <= 1) {
    return false;
  }

  const yExtents = Object.values(seriesExtents);
  if (yExtents.length <= 1) {
    return false;
  }

  const minRange = Math.min(...yExtents.map(extent => extent[1] - extent[0]));
  const maxExtent = Math.max(...yExtents.map(extent => extent[1]));
  const minExtent = Math.min(...yExtents.map(extent => extent[0]));
  const chartRange = maxExtent - minExtent;

  if (chartRange === 0) {
    return false;
  }

  return minRange / chartRange <= 0.05;
}

function getBoxPlotYAxisSplit(
  seriesModels: BoxPlotSeriesModel[],
  seriesExtents: SeriesExtents,
  settings: ComputedVisualizationSettings,
): [Set<DataKey>, Set<DataKey>] {
  const left: DataKey[] = [];
  const right: DataKey[] = [];
  const auto: DataKey[] = [];

  for (const seriesModel of seriesModels) {
    const seriesSettings = settings.series(
      seriesModel.legacySeriesSettingsObjectKey,
    );
    const axis = seriesSettings?.axis;

    if (axis === "left") {
      left.push(seriesModel.dataKey);
    } else if (axis === "right") {
      right.push(seriesModel.dataKey);
    } else {
      auto.push(seriesModel.dataKey);
    }
  }

  if (!shouldAutoSplitBoxPlotYAxis(settings, seriesModels, seriesExtents)) {
    return [new Set([...left, ...auto]), new Set(right)];
  }

  const [autoLeft, autoRight] = computeSplit(seriesExtents, left, right);

  return [new Set(autoLeft), new Set(autoRight)];
}

export function getBoxPlotModel(
  rawSeries: RawSeries,
  settings: ComputedVisualizationSettings,
  hiddenSeries: string[] = [],
  showWarning?: ShowWarning,
): BoxPlotChartModel {
  const [singleRawSeries] = rawSeries;
  const { data } = singleRawSeries;

  const chartColumns = getCartesianChartColumns(data.cols, settings);
  const hasBreakout = "breakout" in chartColumns;
  const cardsColumns = [chartColumns];
  const columnByDataKey = getCardsColumnByDataKeyMap(rawSeries, cardsColumns);
  const dimensionModel = getDimensionModel(rawSeries, cardsColumns);

  const unsortedSeriesModels = getCardSeriesModels(
    singleRawSeries,
    chartColumns,
    hiddenSeries,
    false,
    false,
    settings,
  );
  const seriesModels: BoxPlotSeriesModel[] = getSortedSeriesModels(
    unsortedSeriesModels,
    settings,
  );

  const unsortedDataset = getBoxPlotDataset(rawSeries, chartColumns);
  const sortScale = getBoxPlotSortScale(settings);
  const dataset = sortDataset(unsortedDataset, sortScale, showWarning);

  const displaySettings = getDisplaySettings(settings);

  const { boxPlotData, boxPlotDataBySeries, categories } =
    seriesModels.length > 0
      ? computeMultiSeriesBoxPlotData(
          dataset,
          X_AXIS_DATA_KEY,
          seriesModels,
          displaySettings.whiskerType,
        )
      : {
          boxPlotData: [],
          boxPlotDataBySeries: new Map(),
          categories: [],
        };

  const metricColumn = seriesModels[0]?.column;
  const labelSettings = getLabelSettings(settings, metricColumn);

  const yAxisScaleTransforms = getAxisTransforms(settings["graph.y_axis.scale"]);
  const seriesExtents = computeBoxPlotSeriesExtents(boxPlotDataBySeries);

  const [leftAxisSeriesKeys, rightAxisSeriesKeys] = getBoxPlotYAxisSplit(
    seriesModels,
    seriesExtents,
    settings,
  );

  const leftSeriesModels = seriesModels.filter(s =>
    leftAxisSeriesKeys.has(s.dataKey),
  );
  const rightSeriesModels = seriesModels.filter(s =>
    rightAxisSeriesKeys.has(s.dataKey),
  );

  const leftExtents: SeriesExtents = {};
  const rightExtents: SeriesExtents = {};
  for (const [dataKey, extent] of Object.entries(seriesExtents)) {
    if (leftAxisSeriesKeys.has(dataKey)) {
      leftExtents[dataKey] = extent;
    } else if (rightAxisSeriesKeys.has(dataKey)) {
      rightExtents[dataKey] = extent;
    }
  }

  const leftAxisModel =
    leftSeriesModels.length > 0
      ? createYAxisModelWithExtent(
          leftSeriesModels,
          dataset,
          settings,
          columnByDataKey,
          computeCombinedExtent(leftExtents),
          yAxisScaleTransforms,
        )
      : null;

  const rightAxisModel =
    rightSeriesModels.length > 0
      ? createYAxisModelWithExtent(
          rightSeriesModels,
          dataset,
          settings,
          columnByDataKey,
          computeCombinedExtent(rightExtents),
          yAxisScaleTransforms,
        )
      : null;

  const breakoutColumn = hasBreakout ? chartColumns.breakout.column : undefined;

  return {
    dataset,
    seriesModels,
    yAxisScaleTransforms,
    columnByDataKey,
    dimensionModel,
    boxPlotData,
    boxPlotDataBySeries,
    categories,
    seriesCount: seriesModels.length,
    breakoutColumn,
    xAxisModel: createXAxisModel(
      dimensionModel.column,
      categories.length,
      settings,
    ),
    leftAxisModel,
    rightAxisModel,
    leftAxisSeriesKeys,
    rightAxisSeriesKeys,
    ...displaySettings,
    ...labelSettings,
  };
}
