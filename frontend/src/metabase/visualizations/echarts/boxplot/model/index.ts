import { memoize } from "metabase/common/hooks/use-memoized-callback";
import { NULL_DISPLAY_VALUE } from "metabase/lib/constants";
import { formatValue } from "metabase/lib/formatting";
import {
  ECHARTS_CATEGORY_AXIS_NULL_VALUE,
  X_AXIS_DATA_KEY,
} from "metabase/visualizations/echarts/cartesian/constants/dataset";
import { getYAxisModel } from "metabase/visualizations/echarts/cartesian/model/axis";
import {
  getCardsColumnByDataKeyMap,
  getDatasetKey,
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
  Datum,
  LabelFormatter,
  YAxisModel,
} from "metabase/visualizations/echarts/cartesian/model/types";
import type { ShowWarning } from "metabase/visualizations/echarts/types";
import { getCartesianChartColumns } from "metabase/visualizations/lib/graph/columns";
import type { ComputedVisualizationSettings } from "metabase/visualizations/types";
import type {
  DatasetColumn,
  RawSeries,
  RowValue,
  XAxisScale,
} from "metabase-types/api";

import { computeBoxPlotData } from "./dataset";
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
  dimensionColumnIndex: number,
): ChartDataset {
  const dataset: Datum[] = [];

  for (const cardSeries of rawSeries) {
    const {
      card,
      data: { rows, cols },
    } = cardSeries;

    const columnKeys = cols.map(col => getDatasetKey(col, card.id));

    for (const row of rows) {
      const datum: Datum = { [X_AXIS_DATA_KEY]: row[dimensionColumnIndex] };

      for (let i = 0; i < columnKeys.length; i++) {
        datum[columnKeys[i]] = row[i];
      }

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

function computeYAxisExtent(boxPlotData: BoxPlotDatum[]): [number, number] {
  let minY = Infinity;
  let maxY = -Infinity;

  for (const datum of boxPlotData) {
    if (Number.isFinite(datum.min) && datum.min < minY) {
      minY = datum.min;
    }
    if (Number.isFinite(datum.max) && datum.max > maxY) {
      maxY = datum.max;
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

function getYAxisPosition(
  seriesModels: BoxPlotSeriesModel[],
  settings: ComputedVisualizationSettings,
): "left" | "right" {
  const firstSeriesModel = seriesModels[0];
  const seriesSettings = firstSeriesModel
    ? settings.series(firstSeriesModel.legacySeriesSettingsObjectKey)
    : null;
  return seriesSettings?.axis === "right" ? "right" : "left";
}

export function getBoxPlotModel(
  rawSeries: RawSeries,
  settings: ComputedVisualizationSettings,
  showWarning?: ShowWarning,
): BoxPlotChartModel {
  const [singleRawSeries] = rawSeries;
  const { data } = singleRawSeries;

  const cardsColumns = [getCartesianChartColumns(data.cols, settings)];
  const columnByDataKey = getCardsColumnByDataKeyMap(rawSeries, cardsColumns);
  const dimensionModel = getDimensionModel(rawSeries, cardsColumns);

  const seriesModels: BoxPlotSeriesModel[] = getCardSeriesModels(
    singleRawSeries,
    cardsColumns[0],
    [],
    false,
    false,
    settings,
  );

  const dimensionColumnIndex = cardsColumns[0].dimension.index;
  const unsortedDataset = getBoxPlotDataset(rawSeries, dimensionColumnIndex);
  const sortScale = getBoxPlotSortScale(settings);
  const dataset = sortDataset(unsortedDataset, sortScale, showWarning);

  const metricColumnName = settings["graph.metrics"]?.[0];
  const metricColumn = data.cols.find(col => col.name === metricColumnName);
  const metricDataKey = metricColumn
    ? getDatasetKey(metricColumn, singleRawSeries.card.id)
    : seriesModels[0]?.dataKey;

  const displaySettings = getDisplaySettings(settings);
  const labelSettings = getLabelSettings(settings, metricColumn);

  const boxPlotData = metricDataKey
    ? computeBoxPlotData(
        dataset,
        X_AXIS_DATA_KEY,
        metricDataKey,
        displaySettings.whiskerType,
      )
    : [];

  const yAxisExtent = computeYAxisExtent(boxPlotData);
  const yAxisScaleTransforms = getAxisTransforms(settings["graph.y_axis.scale"]);

  const yAxisModel = createYAxisModelWithExtent(
    seriesModels,
    dataset,
    settings,
    columnByDataKey,
    yAxisExtent,
    yAxisScaleTransforms,
  );

  const yAxisPosition = getYAxisPosition(seriesModels, settings);
  const isRightAxis = yAxisPosition === "right";

  return {
    dataset,
    seriesModels,
    yAxisScaleTransforms,
    columnByDataKey,
    dimensionModel,
    xAxisModel: createXAxisModel(
      dimensionModel.column,
      boxPlotData.length,
      settings,
    ),
    leftAxisModel: isRightAxis ? null : yAxisModel,
    rightAxisModel: isRightAxis ? yAxisModel : null,
    boxPlotData,
    ...displaySettings,
    ...labelSettings,
  };
}
