import type { ChartMeasurements } from "metabase/visualizations/echarts/cartesian/chart-measurements/types";
import { CHART_STYLE } from "metabase/visualizations/echarts/cartesian/constants/style";
import type { DataKey } from "metabase/visualizations/echarts/cartesian/model/types";
import type {
  ComputedVisualizationSettings,
  RenderingContext,
} from "metabase/visualizations/types";
import type { RowValue } from "metabase-types/api";

import {
  BOXPLOT_DATA_LABEL_STYLE,
  BOXPLOT_LABEL_PADDING,
  LABEL_DISTANCE,
  MEAN_SYMBOL_SIZE_OFFSET,
} from "../constants";
import type { BoxPlotChartModel, BoxPlotDatum } from "../model/types";
import type { LabelLayoutMode } from "../utils";
import {
  createValueTransformer,
  getBoxPlotBoxWidth,
  getBoxPlotSymbolSize,
  getLabelLayoutMode,
} from "../utils";

import type {
  BoxPlotLabelOverflow,
  BoxPlotLayoutModel,
  BoxPlotPadding,
  BoxPlotSideLabelOverflow,
} from "./types";

export type {
  BoxPlotLayoutModel,
  BoxPlotLabelOverflow,
  BoxPlotSideLabelOverflow,
  BoxPlotPadding,
};

type LayoutParams = {
  chartModel: BoxPlotChartModel;
  chartMeasurements: ChartMeasurements;
  settings: ComputedVisualizationSettings;
  chartWidth: number;
  renderingContext: RenderingContext;
};

function createDatumLookup(
  boxPlotDataBySeries: Map<DataKey, BoxPlotDatum[]>,
): Map<DataKey, Map<RowValue, BoxPlotDatum>> {
  const lookup = new Map<DataKey, Map<RowValue, BoxPlotDatum>>();

  for (const [dataKey, datums] of boxPlotDataBySeries) {
    const categoryMap = new Map<RowValue, BoxPlotDatum>();
    for (const datum of datums) {
      categoryMap.set(datum.category, datum);
    }
    lookup.set(dataKey, categoryMap);
  }

  return lookup;
}

export function getBoxPlotLayoutModel(
  params: LayoutParams,
): BoxPlotLayoutModel {
  const { chartModel, chartMeasurements, settings, chartWidth, renderingContext } =
    params;

  const { bounds, padding: basePadding } = chartMeasurements;
  const boundsWidth = bounds.right - bounds.left;
  const boundsHeight = bounds.bottom - bounds.top;

  const { categories, seriesCount, boxPlotDataBySeries, yAxisScaleTransforms } =
    chartModel;
  const categoryCount = categories.length;

  const datumLookup = createDatumLookup(boxPlotDataBySeries);
  const transformValue = createValueTransformer(yAxisScaleTransforms);

  // First pass: calculate preliminary layout using bounds width
  // This is used for label overflow detection
  const preliminaryCategoryWidth = boundsWidth / Math.max(categoryCount, 1);
  const preliminarySubcategoryWidth =
    preliminaryCategoryWidth / Math.max(seriesCount, 1);
  const preliminaryLabelLayoutMode = getLabelLayoutMode(
    preliminarySubcategoryWidth,
  );
  const preliminarySymbolSize = getBoxPlotSymbolSize(
    preliminarySubcategoryWidth,
  );

  // Calculate vertical label overflow (top/bottom)
  const labelOverflow = computeLabelOverflow(
    chartModel,
    settings,
    preliminaryLabelLayoutMode,
    preliminarySymbolSize,
    boundsHeight,
  );

  // Calculate preliminary box dimensions for side label overflow
  const preliminaryBoxWidth = getBoxPlotBoxWidth(preliminarySubcategoryWidth);
  const preliminaryLabelOffset =
    preliminaryBoxWidth / 2 + BOXPLOT_LABEL_PADDING;

  // Calculate horizontal label overflow (left/right)
  const sideLabelOverflow = computeSideLabelOverflow(
    chartModel,
    settings,
    preliminaryCategoryWidth,
    preliminaryLabelLayoutMode,
    preliminaryLabelOffset,
    seriesCount,
    renderingContext,
  );

  // Calculate adjusted padding
  const adjustedPadding: BoxPlotPadding = {
    top: basePadding.top + labelOverflow.top,
    bottom: basePadding.bottom + labelOverflow.bottom,
    left: basePadding.left + sideLabelOverflow.left,
    right: basePadding.right + sideLabelOverflow.right,
  };

  // Calculate the actual grid width that ECharts will use
  // This matches ECharts' gridRect.width calculation exactly
  const actualGridWidth =
    chartWidth - adjustedPadding.left - adjustedPadding.right;

  // Second pass: calculate final layout using actual grid width
  // This ensures scatter offsets match ECharts' boxplot positioning exactly
  const categoryWidth = actualGridWidth / Math.max(categoryCount, 1);
  const subcategoryWidth = categoryWidth / Math.max(seriesCount, 1);

  const labelLayoutMode = getLabelLayoutMode(subcategoryWidth);
  const boxWidth = getBoxPlotBoxWidth(subcategoryWidth);
  const boxHalfWidth = boxWidth / 2;
  const symbolSize = getBoxPlotSymbolSize(subcategoryWidth);
  const meanSymbolSize = symbolSize + MEAN_SYMBOL_SIZE_OFFSET;
  const labelOffset = boxHalfWidth + BOXPLOT_LABEL_PADDING;

  // Returns pixel offset from category center
  // This matches ECharts boxplot layout algorithm exactly (from boxplotLayout.js)
  // Formula: availableWidth = bandWidth * 0.8 - 2
  //          boxGap = availableWidth / seriesCount * 0.3
  //          boxWidth = (availableWidth - boxGap * (seriesCount - 1)) / seriesCount
  //          offset = boxWidth/2 - availableWidth/2 + seriesIndex * (boxGap + boxWidth)
  // The optional overrideSeriesCount parameter allows calculating offsets for visible series only
  const getSeriesXOffsetPixels = (
    seriesIndex: number,
    overrideSeriesCount?: number,
  ): number => {
    const effectiveSeriesCount = overrideSeriesCount ?? seriesCount;
    if (effectiveSeriesCount <= 1) {
      return 0;
    }
    const availableWidth = categoryWidth * 0.8 - 2;
    const boxGap = (availableWidth / effectiveSeriesCount) * 0.3;
    const seriesBoxWidth =
      (availableWidth - boxGap * (effectiveSeriesCount - 1)) /
      effectiveSeriesCount;
    const step = boxGap + seriesBoxWidth;
    const base = seriesBoxWidth / 2 - availableWidth / 2;
    return base + seriesIndex * step;
  };

  const xAxisOffset = labelOverflow.bottom;

  return {
    categoryCount,
    categoryWidth,
    labelLayoutMode,
    boxWidth,
    boxHalfWidth,
    symbolSize,
    meanSymbolSize,
    labelOffset,
    seriesCount,
    subcategoryWidth,
    getSeriesXOffsetPixels,
    labelOverflow,
    sideLabelOverflow,
    adjustedPadding,
    xAxisOffset,
    chartMeasurements,
    datumLookup,
    transformValue,
  };
}

function computeSideLabelOverflow(
  chartModel: BoxPlotChartModel,
  settings: ComputedVisualizationSettings,
  categoryWidth: number,
  labelLayoutMode: LabelLayoutMode,
  labelOffset: number,
  seriesCount: number,
  renderingContext: RenderingContext,
): BoxPlotSideLabelOverflow {
  const {
    categories,
    boxPlotDataBySeries,
    seriesModels,
    showValuesMode,
    labelFormatter,
    leftAxisModel,
    rightAxisModel,
  } = chartModel;

  const hasLeftAxis = leftAxisModel != null;
  const hasRightAxis = rightAxisModel != null;

  if (!showValuesMode || !labelFormatter || categories.length === 0) {
    return { left: 0, right: 0, leftYAxisOffset: 0, rightYAxisOffset: 0 };
  }

  // Use the ECharts boxplot layout formula to calculate series offsets
  const getSeriesXOffset = (seriesIndex: number): number => {
    if (seriesCount <= 1) {
      return 0;
    }
    const availableWidth = categoryWidth * 0.8 - 2;
    const boxGap = (availableWidth / seriesCount) * 0.3;
    const seriesBoxWidth =
      (availableWidth - boxGap * (seriesCount - 1)) / seriesCount;
    const step = boxGap + seriesBoxWidth;
    const base = seriesBoxWidth / 2 - availableWidth / 2;
    return base + seriesIndex * step;
  };

  const fontStyle = {
    weight: BOXPLOT_DATA_LABEL_STYLE.fontWeight,
    size: BOXPLOT_DATA_LABEL_STYLE.fontSize,
    family: renderingContext.fontFamily,
  };

  const measureLabel = (value: number): number => {
    if (!Number.isFinite(value)) {
      return 0;
    }
    return renderingContext.measureText(labelFormatter(value), fontStyle);
  };

  const spaceFromCenterToEdge = categoryWidth / 2;
  const firstCategory = categories[0];
  const lastCategory = categories[categories.length - 1];

  let leftOverflow = 0;
  let rightOverflow = 0;

  seriesModels.forEach((seriesModel, seriesIndex) => {
    const seriesData = boxPlotDataBySeries.get(seriesModel.dataKey) ?? [];
    const xOffset = getSeriesXOffset(seriesIndex);

    const firstDatum = seriesData.find((d) => d.category === firstCategory);
    const lastDatum = seriesData.find((d) => d.category === lastCategory);

    if (labelLayoutMode === "side") {
      if (firstDatum) {
        const leftLabels =
          showValuesMode === "all" ? [firstDatum.q1, firstDatum.q3] : [];
        const maxLeftLabelWidth =
          leftLabels.length > 0 ? Math.max(...leftLabels.map(measureLabel)) : 0;
        const leftExtension =
          maxLeftLabelWidth > 0
            ? labelOffset + maxLeftLabelWidth + Math.abs(Math.min(0, xOffset))
            : 0;
        leftOverflow = Math.max(
          leftOverflow,
          leftExtension - spaceFromCenterToEdge,
        );
      }

      if (lastDatum) {
        const rightLabels =
          showValuesMode === "median"
            ? [lastDatum.median]
            : [lastDatum.min, lastDatum.max, lastDatum.median];
        const maxRightLabelWidth = Math.max(
          ...rightLabels.map(measureLabel),
          0,
        );
        const rightExtension =
          maxRightLabelWidth > 0
            ? labelOffset + maxRightLabelWidth + Math.max(0, xOffset)
            : 0;
        rightOverflow = Math.max(
          rightOverflow,
          rightExtension - spaceFromCenterToEdge,
        );
      }
    } else {
      if (firstDatum) {
        const allFirstLabels =
          showValuesMode === "all"
            ? [
                firstDatum.min,
                firstDatum.q1,
                firstDatum.median,
                firstDatum.q3,
                firstDatum.max,
              ]
            : [firstDatum.median];
        const maxFirstLabelWidth = Math.max(
          ...allFirstLabels.map(measureLabel),
          0,
        );
        leftOverflow = Math.max(
          leftOverflow,
          maxFirstLabelWidth / 2 +
            Math.abs(Math.min(0, xOffset)) -
            spaceFromCenterToEdge,
        );
      }

      if (lastDatum) {
        const allLastLabels =
          showValuesMode === "all"
            ? [
                lastDatum.min,
                lastDatum.q1,
                lastDatum.median,
                lastDatum.q3,
                lastDatum.max,
              ]
            : [lastDatum.median];
        const maxLastLabelWidth = Math.max(
          ...allLastLabels.map(measureLabel),
          0,
        );
        rightOverflow = Math.max(
          rightOverflow,
          maxLastLabelWidth / 2 + Math.max(0, xOffset) - spaceFromCenterToEdge,
        );
      }
    }
  });

  leftOverflow = Math.max(0, leftOverflow);
  rightOverflow = Math.max(0, rightOverflow);

  return {
    left: leftOverflow,
    right: rightOverflow,
    leftYAxisOffset: hasLeftAxis ? leftOverflow : 0,
    rightYAxisOffset: hasRightAxis ? rightOverflow : 0,
  };
}

function computeLabelOverflow(
  chartModel: BoxPlotChartModel,
  settings: ComputedVisualizationSettings,
  labelLayoutMode: LabelLayoutMode,
  symbolSize: number,
  innerHeight: number,
): BoxPlotLabelOverflow {
  const {
    boxPlotData,
    pointsMode,
    showValuesMode,
    labelFormatter,
    yAxisScaleTransforms,
  } = chartModel;

  if (showValuesMode == null || !labelFormatter || boxPlotData.length === 0) {
    return { top: 0, bottom: 0 };
  }

  const { toEChartsAxisValue } = yAxisScaleTransforms;

  const labelHeight = CHART_STYLE.seriesLabels.size;
  const symbolRadius = symbolSize / 2;

  const showsOutlierLabels = pointsMode !== "none";
  const showsMinMaxLabels = showValuesMode === "all";

  let dataMin = Infinity;
  let dataMax = -Infinity;
  let minIsOutlier = false;
  let maxIsOutlier = false;

  for (const datum of boxPlotData) {
    if (Number.isFinite(datum.min) && datum.min < dataMin) {
      dataMin = datum.min;
      minIsOutlier = false;
    }
    if (Number.isFinite(datum.max) && datum.max > dataMax) {
      dataMax = datum.max;
      maxIsOutlier = false;
    }

    if (showsOutlierLabels) {
      for (const outlier of datum.outliers) {
        if (Number.isFinite(outlier)) {
          if (outlier < dataMin) {
            dataMin = outlier;
            minIsOutlier = true;
          }
          if (outlier > dataMax) {
            dataMax = outlier;
            maxIsOutlier = true;
          }
        }
      }
    }
  }

  if (!Number.isFinite(dataMin) || !Number.isFinite(dataMax)) {
    return { top: 0, bottom: 0 };
  }

  const transformedDataMin = toEChartsAxisValue(dataMin);
  const transformedDataMax = toEChartsAxisValue(dataMax);

  if (transformedDataMin == null || transformedDataMax == null) {
    return { top: 0, bottom: 0 };
  }

  const isAutoRange = settings["graph.y_axis.auto_range"] === true;
  const customMin = settings["graph.y_axis.min"];
  const customMax = settings["graph.y_axis.max"];

  let axisMin = transformedDataMin;
  let axisMax = transformedDataMax;

  if (typeof customMin === "number" && Number.isFinite(customMin)) {
    const transformedCustomMin = toEChartsAxisValue(customMin);
    if (transformedCustomMin != null) {
      axisMin = transformedCustomMin;
    }
  } else if (!isAutoRange && dataMin > 0) {
    const transformedZero = toEChartsAxisValue(0);
    if (transformedZero != null) {
      axisMin = transformedZero;
    }
  }

  if (typeof customMax === "number" && Number.isFinite(customMax)) {
    const transformedCustomMax = toEChartsAxisValue(customMax);
    if (transformedCustomMax != null) {
      axisMax = transformedCustomMax;
    }
  } else if (!isAutoRange && dataMax < 0) {
    const transformedZero = toEChartsAxisValue(0);
    if (transformedZero != null) {
      axisMax = transformedZero;
    }
  }

  const hasBottomLabel =
    showsMinMaxLabels ||
    (showsOutlierLabels && boxPlotData.some((d) => d.outliers.length > 0));
  const hasTopLabel = hasBottomLabel;

  const getBottomExtension = () => {
    if (minIsOutlier) {
      return symbolRadius + LABEL_DISTANCE + labelHeight;
    }
    return labelLayoutMode === "vertical"
      ? LABEL_DISTANCE + labelHeight
      : labelHeight / 2;
  };

  const getTopExtension = () => {
    if (maxIsOutlier) {
      return symbolRadius + LABEL_DISTANCE + labelHeight;
    }
    return labelLayoutMode === "vertical"
      ? LABEL_DISTANCE + labelHeight
      : labelHeight / 2;
  };

  let bottomOverflow = 0;
  let topOverflow = 0;

  if (innerHeight > 0) {
    const axisRange = axisMax - axisMin;
    if (axisRange > 0) {
      const pixelsPerUnit = innerHeight / axisRange;
      const bottomPixelsFromAxis =
        (transformedDataMin - axisMin) * pixelsPerUnit;
      const topPixelsFromAxis = (axisMax - transformedDataMax) * pixelsPerUnit;

      const bottomExtension = getBottomExtension();
      const topExtension = getTopExtension();

      if (hasBottomLabel && bottomPixelsFromAxis < bottomExtension) {
        bottomOverflow = bottomExtension;
      }
      if (hasTopLabel && topPixelsFromAxis < topExtension) {
        topOverflow = topExtension;
      }
    }
  } else {
    if (hasBottomLabel && transformedDataMin <= axisMin) {
      bottomOverflow = getBottomExtension();
    }
    if (hasTopLabel && transformedDataMax >= axisMax) {
      topOverflow = getTopExtension();
    }
  }

  return {
    bottom: bottomOverflow,
    top: topOverflow,
  };
}
