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
import type { DatasetColumn, RowValue } from "metabase-types/api";

import {
  DATA_POINTS_SERIES_NAME,
  MEAN_SERIES_NAME,
  OUTLIERS_SERIES_NAME,
} from "./constants";
import type {
  BoxPlotChartModel,
  BoxPlotDatum,
  BoxPlotSeriesModel,
} from "./model/types";

function isScatterEventValue(value: unknown): value is [number, number] {
  return (
    Array.isArray(value) &&
    value.length === 2 &&
    typeof value[0] === "number" &&
    typeof value[1] === "number"
  );
}

function isBoxPlotScatterSeriesName(seriesName: string): boolean {
  return (
    seriesName.startsWith(OUTLIERS_SERIES_NAME) ||
    seriesName.startsWith(DATA_POINTS_SERIES_NAME) ||
    seriesName.startsWith(MEAN_SERIES_NAME)
  );
}

export function isBoxPlotSeriesEvent(event: EChartsSeriesMouseEvent): boolean {
  if (event.seriesType === "boxplot") {
    return true;
  }

  const seriesName = event.seriesName ?? "";
  return isBoxPlotScatterSeriesName(seriesName);
}

function extractSeriesDataKeyFromName(seriesName: string): DataKey | null {
  const prefixes = [
    `${OUTLIERS_SERIES_NAME}_`,
    `${DATA_POINTS_SERIES_NAME}_`,
    `${MEAN_SERIES_NAME}_`,
  ];

  for (const prefix of prefixes) {
    if (seriesName.startsWith(prefix)) {
      return seriesName.slice(prefix.length);
    }
  }

  return null;
}

export function getBoxPlotClickData(
  chartModel: BoxPlotChartModel,
  settings: ComputedVisualizationSettings,
  event: EChartsSeriesMouseEvent,
): ClickObject | null {
  const { dataIndex, seriesType, seriesName, seriesId } = event;
  const {
    categories,
    boxPlotDataBySeries,
    seriesModels,
    dimensionModel,
    breakoutColumn,
  } = chartModel;

  if (dataIndex == null || seriesModels.length === 0) {
    return null;
  }

  let seriesModel = seriesModels[0];

  if (seriesType === "boxplot" && seriesId) {
    const foundModel = seriesModels.find(s => s.dataKey === seriesId);
    if (foundModel) {
      seriesModel = foundModel;
    }
  } else if (seriesName) {
    const extractedDataKey = extractSeriesDataKeyFromName(seriesName);
    if (extractedDataKey) {
      const foundModel = seriesModels.find(s => s.dataKey === extractedDataKey);
      if (foundModel) {
        seriesModel = foundModel;
      }
    }
  }

  const dimensionColumn = dimensionModel.column;
  const seriesData = boxPlotDataBySeries.get(seriesModel.dataKey) ?? [];

  let categoryIndex: number;
  let specificValue: number | null = null;

  if (seriesType === "boxplot") {
    categoryIndex = dataIndex;
    const category = categories[categoryIndex];
    const datum = seriesData.find(d => d.category === category);
    specificValue = datum?.median ?? null;
  } else if (seriesName?.startsWith(MEAN_SERIES_NAME)) {
    if (isScatterEventValue(event.value)) {
      categoryIndex = Math.round(event.value[0]);
      const category = categories[categoryIndex];
      const datum = seriesData.find(d => d.category === category);
      specificValue = datum?.mean ?? null;
    } else {
      categoryIndex = dataIndex;
      const category = categories[categoryIndex];
      const datum = seriesData.find(d => d.category === category);
      specificValue = datum?.mean ?? null;
    }
  } else {
    if (isScatterEventValue(event.value)) {
      categoryIndex = Math.round(event.value[0]);
      specificValue = event.value[1];
    } else {
      categoryIndex = dataIndex;
    }
  }

  const categoryValue = categories[categoryIndex];
  if (categoryValue === undefined) {
    return null;
  }

  const dimensions: { column: DatasetColumn; value: unknown }[] = [];
  const data: { key: string; value: unknown; col: DatasetColumn }[] = [];

  if (dimensionColumn) {
    dimensions.push({ column: dimensionColumn, value: categoryValue });
    data.push({
      key: dimensionColumn.display_name,
      value: categoryValue,
      col: dimensionColumn,
    });
  }

  if (breakoutColumn && "breakoutValue" in seriesModel) {
    dimensions.push({
      column: breakoutColumn,
      value: seriesModel.breakoutValue,
    });
    data.push({
      key: breakoutColumn.display_name,
      value: seriesModel.breakoutValue,
      col: breakoutColumn,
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
  seriesId: string | undefined,
  dataValue: unknown,
): EChartsTooltipModel | null => {
  const {
    categories,
    boxPlotDataBySeries,
    seriesModels,
    dimensionModel,
    showMean,
  } = chartModel;

  let seriesModel = seriesModels[0];
  if (!seriesModel) {
    return null;
  }

  if (seriesId) {
    const foundModel = seriesModels.find(s => s.dataKey === seriesId);
    if (foundModel) {
      seriesModel = foundModel;
    }
  } else if (seriesName) {
    const extractedDataKey = extractSeriesDataKeyFromName(seriesName);
    if (extractedDataKey) {
      const foundModel = seriesModels.find(s => s.dataKey === extractedDataKey);
      if (foundModel) {
        seriesModel = foundModel;
      }
    }
  }

  const seriesData = boxPlotDataBySeries.get(seriesModel.dataKey) ?? [];
  const metricColumn = seriesModel.column;

  if (
    seriesName?.startsWith(OUTLIERS_SERIES_NAME) ||
    seriesName?.startsWith(DATA_POINTS_SERIES_NAME)
  ) {
    return getPointTooltipModel(
      chartModel,
      seriesModel,
      seriesData,
      dataValue,
      settings,
    );
  }

  const { breakoutColumn } = chartModel;

  if (seriesName?.startsWith(MEAN_SERIES_NAME)) {
    const categoryIndex = Array.isArray(dataValue)
      ? Math.round(dataValue[0] as number)
      : dataIndex;
    return getBoxTooltipModel(
      seriesData,
      categories,
      seriesModel,
      dimensionModel.column,
      metricColumn,
      breakoutColumn,
      categoryIndex,
      settings,
      showMean,
    );
  }

  return getBoxTooltipModel(
    seriesData,
    categories,
    seriesModel,
    dimensionModel.column,
    metricColumn,
    breakoutColumn,
    dataIndex,
    settings,
    showMean,
  );
};

const getBoxTooltipModel = (
  seriesData: BoxPlotDatum[],
  categories: RowValue[],
  seriesModel: BoxPlotSeriesModel,
  dimensionColumn: DatasetColumn | undefined,
  metricColumn: DatasetColumn | undefined,
  breakoutColumn: DatasetColumn | undefined,
  dataIndex: number,
  settings: ComputedVisualizationSettings,
  showMean: boolean,
): EChartsTooltipModel | null => {
  const category = categories[dataIndex];
  const datum = seriesData.find(d => d.category === category);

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

  const hasBreakout =
    breakoutColumn != null && "breakoutValue" in seriesModel;

  const rows: EChartsTooltipRow[] = [
    ...(hasBreakout
      ? [
          {
            name: breakoutColumn.display_name,
            values: [
              formatValueForTooltip({
                value: seriesModel.breakoutValue,
                column: breakoutColumn,
                settings,
              }),
            ],
          },
        ]
      : []),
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
  seriesModel: BoxPlotSeriesModel,
  seriesData: BoxPlotDatum[],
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

  const { categories, dataset, dimensionModel, seriesModels, columnByDataKey, whiskerType } =
    chartModel;

  const [xValue, yValue] = value as [number, number];
  const categoryIndex = Math.round(xValue);
  const category = categories[categoryIndex];
  const datum = seriesData.find(d => d.category === category);

  if (!datum) {
    return null;
  }

  const dimensionColumn = dimensionModel.column;
  const metricColumn = seriesModel.column;
  const metricDataKey = seriesModel.dataKey;

  const isOutlier =
    whiskerType === "tukey" && (yValue < datum.min || yValue > datum.max);

  const categoryFormatted = String(
    formatValueForTooltip({
      value: datum.category,
      column: dimensionColumn,
      settings,
    }),
  );

  const header = isOutlier
    ? `${categoryFormatted} (${t`outlier`})`
    : categoryFormatted;

  const { breakoutColumn } = chartModel;
  const hasBreakout =
    breakoutColumn != null && "breakoutValue" in seriesModel;

  const matchingRow = findMatchingRow(dataset, datum.category, metricDataKey, yValue);

  if (matchingRow) {
    const rows: EChartsTooltipRow[] = [];

    if (hasBreakout) {
      rows.push({
        name: breakoutColumn.display_name,
        values: [
          formatValueForTooltip({
            value: seriesModel.breakoutValue,
            column: breakoutColumn,
            settings,
          }),
        ],
      });
    }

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

    for (const [key, rowValue] of Object.entries(matchingRow)) {
      if (key === X_AXIS_DATA_KEY || key === metricDataKey) {
        continue;
      }

      const column = columnByDataKey[key];
      if (!column || column === dimensionColumn || column === breakoutColumn) {
        continue;
      }

      rows.push({
        name: column.display_name,
        values: [
          formatValueForTooltip({
            value: rowValue,
            column,
            settings,
          }),
        ],
      });
    }

    return { header, rows };
  }

  const metricName = metricColumn?.display_name ?? t`Value`;

  const fallbackRows: EChartsTooltipRow[] = [];

  if (hasBreakout) {
    fallbackRows.push({
      name: breakoutColumn.display_name,
      values: [
        formatValueForTooltip({
          value: seriesModel.breakoutValue,
          column: breakoutColumn,
          settings,
        }),
      ],
    });
  }

  fallbackRows.push({
    name: metricName,
    values: [
      formatValueForTooltip({
        value: yValue,
        column: metricColumn,
        settings,
        isAlreadyScaled: true,
      }),
    ],
  });

  return {
    header,
    rows: fallbackRows,
  };
};
