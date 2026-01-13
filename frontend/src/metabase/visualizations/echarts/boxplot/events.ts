import { t } from "ttag";

import type {
  EChartsTooltipModel,
  EChartsTooltipRow,
} from "metabase/visualizations/components/ChartTooltip/EChartsTooltip";
import { formatValueForTooltip } from "metabase/visualizations/components/ChartTooltip/utils";
import { X_AXIS_DATA_KEY } from "metabase/visualizations/echarts/cartesian/constants/dataset";
import type {
  ChartDataset,
  DataKey,
  Datum,
} from "metabase/visualizations/echarts/cartesian/model/types";
import type { EChartsSeriesMouseEvent } from "metabase/visualizations/echarts/types";
import type { ComputedVisualizationSettings } from "metabase/visualizations/types";
import type { ClickObject } from "metabase-lib";
import type { DatasetColumn } from "metabase-types/api";

import {
  DATA_POINTS_SERIES_NAME,
  MEAN_SERIES_NAME,
  OUTLIERS_SERIES_NAME,
} from "./constants";
import type { BoxPlotChartModel, BoxPlotDatum } from "./model/types";

const BOXPLOT_SCATTER_SERIES_NAMES = new Set([
  OUTLIERS_SERIES_NAME,
  DATA_POINTS_SERIES_NAME,
  MEAN_SERIES_NAME,
]);

function isScatterEventValue(value: unknown): value is [number, number] {
  return (
    Array.isArray(value) &&
    value.length === 2 &&
    typeof value[0] === "number" &&
    typeof value[1] === "number"
  );
}

export function isBoxPlotSeriesEvent(event: EChartsSeriesMouseEvent): boolean {
  if (event.seriesType === "boxplot") {
    return true;
  }

  return BOXPLOT_SCATTER_SERIES_NAMES.has(event.seriesName ?? "");
}

export function getBoxPlotClickData(
  chartModel: BoxPlotChartModel,
  settings: ComputedVisualizationSettings,
  event: EChartsSeriesMouseEvent,
): ClickObject | null {
  const { dataIndex, seriesType, seriesName } = event;
  const { boxPlotData, seriesModels, dimensionModel } = chartModel;

  if (dataIndex == null || !seriesModels[0]) {
    return null;
  }

  const seriesModel = seriesModels[0];
  const dimensionColumn = dimensionModel.column;

  let categoryIndex: number;
  let specificValue: number | null = null;

  if (seriesType === "boxplot") {
    categoryIndex = dataIndex;
    const datum = boxPlotData[categoryIndex];
    specificValue = datum?.median ?? null;
  } else if (seriesName === MEAN_SERIES_NAME) {
    if (isScatterEventValue(event.value)) {
      categoryIndex = event.value[0];
      const datum = boxPlotData[categoryIndex];
      specificValue = datum?.mean ?? null;
    } else {
      categoryIndex = dataIndex;
      const datum = boxPlotData[categoryIndex];
      specificValue = datum?.mean ?? null;
    }
  } else {
    if (isScatterEventValue(event.value)) {
      categoryIndex = event.value[0];
      specificValue = event.value[1];
    } else {
      categoryIndex = dataIndex;
    }
  }

  const datum = boxPlotData[categoryIndex];
  if (!datum) {
    return null;
  }

  const categoryValue = datum.category;

  const dimensions = dimensionColumn
    ? [{ column: dimensionColumn, value: categoryValue }]
    : [];

  const data = [];

  if (dimensionColumn) {
    data.push({
      key: dimensionColumn.display_name,
      value: categoryValue,
      col: dimensionColumn,
    });
  }

  if (specificValue != null && seriesModel.column) {
    data.push({
      key: seriesModel.column.display_name,
      value: specificValue,
      col: seriesModel.column,
    });
  }

  return {
    cardId: seriesModel.cardId,
    event: event.event?.event,
    value: specificValue,
    column: seriesModel.column,
    dimensions,
    data,
    settings,
  };
}

export const getBoxPlotTooltipModel = (
  chartModel: BoxPlotChartModel,
  settings: ComputedVisualizationSettings,
  dataIndex: number,
  seriesName: string | undefined,
  dataValue: unknown,
): EChartsTooltipModel | null => {
  const { boxPlotData, seriesModels, dimensionModel, showMean } = chartModel;
  const metricColumn = seriesModels[0]?.column;

  if (
    seriesName === OUTLIERS_SERIES_NAME ||
    seriesName === DATA_POINTS_SERIES_NAME
  ) {
    return getPointTooltipModel(chartModel, dataValue, settings);
  }

  if (seriesName === MEAN_SERIES_NAME) {
    const categoryIndex = Array.isArray(dataValue)
      ? Math.round(dataValue[0] as number)
      : dataIndex;
    return getBoxTooltipModel(
      boxPlotData,
      dimensionModel.column,
      metricColumn,
      categoryIndex,
      settings,
      showMean,
    );
  }

  return getBoxTooltipModel(
    boxPlotData,
    dimensionModel.column,
    metricColumn,
    dataIndex,
    settings,
    showMean,
  );
};

const getBoxTooltipModel = (
  boxPlotData: BoxPlotDatum[],
  dimensionColumn: DatasetColumn | undefined,
  metricColumn: DatasetColumn | undefined,
  dataIndex: number,
  settings: ComputedVisualizationSettings,
  showMean: boolean,
): EChartsTooltipModel | null => {
  const datum = boxPlotData[dataIndex];

  if (!datum) {
    return null;
  }

  const header = String(
    formatValueForTooltip({
      value: datum.category,
      column: dimensionColumn,
      settings,
    }),
  );

  const formatValue = (value: number) =>
    formatValueForTooltip({
      value,
      column: metricColumn,
      settings,
      isAlreadyScaled: true,
    });

  const rows = [
    {
      name: t`Upper whisker`,
      values: [formatValue(datum.max)],
    },
    {
      name: t`Q3 (75th percentile)`,
      values: [formatValue(datum.q3)],
    },
    {
      name: t`Median`,
      values: [formatValue(datum.median)],
    },
    ...(showMean && Number.isFinite(datum.mean)
      ? [{ name: t`Mean`, values: [formatValue(datum.mean)] }]
      : []),
    {
      name: t`Q1 (25th percentile)`,
      values: [formatValue(datum.q1)],
    },
    {
      name: t`Lower whisker`,
      values: [formatValue(datum.min)],
    },
  ];

  return {
    header,
    rows,
  };
};

function findMatchingRow(
  dataset: ChartDataset,
  categoryValue: unknown,
  metricDataKey: DataKey,
  metricValue: number,
): Datum | null {
  for (const row of dataset) {
    if (
      row[X_AXIS_DATA_KEY] === categoryValue &&
      row[metricDataKey] === metricValue
    ) {
      return row;
    }
  }
  return null;
}

const getPointTooltipModel = (
  chartModel: BoxPlotChartModel,
  dataValue: unknown,
  settings: ComputedVisualizationSettings,
): EChartsTooltipModel | null => {
  const value =
    dataValue != null &&
    typeof dataValue === "object" &&
    "value" in dataValue &&
    Array.isArray((dataValue as { value: unknown }).value)
      ? (dataValue as { value: [number, number] }).value
      : dataValue;

  if (!Array.isArray(value) || value.length < 2) {
    return null;
  }

  const {
    boxPlotData,
    dataset,
    dimensionModel,
    seriesModels,
    columnByDataKey,
    whiskerType,
  } = chartModel;

  const [xValue, yValue] = value as [number, number];
  const categoryIndex = Math.round(xValue);
  const datum = boxPlotData[categoryIndex];

  if (!datum) {
    return null;
  }

  const dimensionColumn = dimensionModel.column;
  const metricColumn = seriesModels[0]?.column;
  const metricDataKey = seriesModels[0]?.dataKey;

  const isOutlier =
    whiskerType === "tukey" && (yValue < datum.min || yValue > datum.max);

  const headerValue = String(
    formatValueForTooltip({
      value: datum.category,
      column: dimensionColumn,
      settings,
    }),
  );
  const header = isOutlier ? `${headerValue} (${t`outlier`})` : headerValue;

  const matchingRow = metricDataKey
    ? findMatchingRow(dataset, datum.category, metricDataKey, yValue)
    : null;

  if (matchingRow) {
    const rows: EChartsTooltipRow[] = [];

    if (metricDataKey && metricColumn) {
      rows.push({
        name: metricColumn.display_name,
        values: [
          formatValueForTooltip({
            value: matchingRow[metricDataKey],
            column: metricColumn,
            settings,
          }),
        ],
      });
    }

    for (const [key, value] of Object.entries(matchingRow)) {
      if (key === X_AXIS_DATA_KEY || key === metricDataKey) {
        continue;
      }

      const column = columnByDataKey[key];
      if (!column || column === dimensionColumn) {
        continue;
      }

      rows.push({
        name: column.display_name,
        values: [
          formatValueForTooltip({
            value,
            column,
            settings,
          }),
        ],
      });
    }

    return { header, rows };
  }

  const metricName = metricColumn?.display_name ?? t`Value`;

  return {
    header,
    rows: [
      {
        name: metricName,
        values: [
          formatValueForTooltip({
            value: yValue,
            column: metricColumn,
            settings,
            isAlreadyScaled: true,
          }),
        ],
      },
    ],
  };
};
