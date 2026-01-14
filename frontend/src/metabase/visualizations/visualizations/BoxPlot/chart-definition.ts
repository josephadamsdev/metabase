import { t } from "ttag";

import {
  BOXPLOT_DATA_SETTINGS,
  BOXPLOT_SETTINGS,
  GRAPH_AXIS_SETTINGS,
} from "metabase/visualizations/lib/settings/graph";
import { GRAPH_GOAL_SETTINGS } from "metabase/visualizations/lib/settings/goal";
import { validateChartDataSettings } from "metabase/visualizations/lib/settings/validation";
import { dimensionIsTimeseries } from "metabase/visualizations/lib/timeseries";
import { getColumnCardinality } from "metabase/visualizations/lib/utils";
import {
  getDefaultSize,
  getMinSize,
} from "metabase/visualizations/shared/utils/sizes";
import type {
  ComputedVisualizationSettings,
  VisualizationSettingsDefinitions,
} from "metabase/visualizations/types";
import { transformSeries } from "metabase/visualizations/visualizations/CartesianChart/chart-definition-legacy";
import { isDimension, isMetric } from "metabase-lib/v1/types/utils/isa";
import type { DatasetColumn, DatasetData, RawSeries } from "metabase-types/api";

const MIN_ROWS_FOR_BOXPLOT = 1;
const MAX_BOXPLOT_CATEGORIES = 50;

function getDimensionScore(data: DatasetData, colIndex: number): number {
  const { cols, rows } = data;
  const col = cols[colIndex];
  const cardinality = getColumnCardinality(cols, rows, colIndex);
  const isUnaggregated = cardinality < rows.length;
  const hasReasonableCategories =
    cardinality > 0 && cardinality <= MAX_BOXPLOT_CATEGORIES;

  if (!isUnaggregated || !hasReasonableCategories) {
    return -1;
  }

  if (dimensionIsTimeseries(data, colIndex)) {
    return 3;
  }

  if (col.binning_info != null) {
    return 1;
  }

  return 2;
}

function findSensibleBoxPlotColumns(data: DatasetData): {
  dimension: DatasetColumn;
  metric: DatasetColumn;
} | null {
  const { cols, rows } = data;

  if (rows.length < MIN_ROWS_FOR_BOXPLOT) {
    return null;
  }

  const dimensionColumns = cols.filter(
    (col): col is DatasetColumn => isDimension(col) && !isMetric(col),
  );
  const metricColumns = cols.filter((col): col is DatasetColumn =>
    isMetric(col),
  );

  if (dimensionColumns.length === 0 || metricColumns.length === 0) {
    return null;
  }

  let bestDimension: DatasetColumn | null = null;
  let bestScore = -1;

  for (const dimension of dimensionColumns) {
    const dimensionIndex = cols.indexOf(dimension);
    const score = getDimensionScore(data, dimensionIndex);
    if (score > bestScore) {
      bestScore = score;
      bestDimension = dimension;
    }
  }

  if (bestDimension === null) {
    return null;
  }

  return {
    dimension: bestDimension,
    metric: metricColumns[0],
  };
}

export const BOXPLOT_CHART_DEFINITION = {
  getUiName: () => t`Box Plot`,
  identifier: "boxplot",
  iconName: "boxplot",
  noun: t`box plot`,
  minSize: getMinSize("boxplot"),
  defaultSize: getDefaultSize("boxplot"),
  maxMetricsSupported: Infinity,
  maxDimensionsSupported: 2,
  transformSeries,

  isSensible: (data: DatasetData) => {
    return findSensibleBoxPlotColumns(data) !== null;
  },

  checkRenderable: (
    _series: RawSeries,
    settings: ComputedVisualizationSettings,
  ) => {
    validateChartDataSettings(settings);
  },

  settings: {
    ...BOXPLOT_SETTINGS,
    ...GRAPH_GOAL_SETTINGS,
    ...GRAPH_AXIS_SETTINGS,
    ...BOXPLOT_DATA_SETTINGS,
  } as any as VisualizationSettingsDefinitions,
};
