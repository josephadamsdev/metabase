import { CHART_STYLE } from "metabase/visualizations/echarts/cartesian/constants/style";
import type { ComputedVisualizationSettings } from "metabase/visualizations/types";

import {
  BOXPLOT_LABEL_PADDING,
  LABEL_DISTANCE,
  MEAN_SYMBOL_SIZE_OFFSET,
} from "../constants";
import type { BoxPlotChartModel } from "../model/types";
import type { LabelLayoutMode } from "../utils";
import {
  getBoxPlotBoxWidth,
  getBoxPlotSymbolSize,
  getLabelLayoutMode,
} from "../utils";

import type { BoxPlotLabelOverflow, BoxPlotLayoutModel } from "./types";

export type { BoxPlotLayoutModel, BoxPlotLabelOverflow };

export function getBoxPlotLayoutModel(
  chartModel: BoxPlotChartModel,
  settings: ComputedVisualizationSettings,
  innerWidth: number,
  innerHeight: number,
): BoxPlotLayoutModel {
  const { boxPlotData } = chartModel;

  const categoryCount = boxPlotData.length;
  const categoryWidth = innerWidth / Math.max(categoryCount, 1);
  const labelLayoutMode = getLabelLayoutMode(categoryWidth);
  const boxWidth = getBoxPlotBoxWidth(categoryWidth);
  const boxHalfWidth = boxWidth / 2;
  const symbolSize = getBoxPlotSymbolSize(categoryWidth);
  const meanSymbolSize = symbolSize + MEAN_SYMBOL_SIZE_OFFSET;
  const labelOffset = boxHalfWidth + BOXPLOT_LABEL_PADDING;

  const labelOverflow = computeLabelOverflow(
    chartModel,
    settings,
    labelLayoutMode,
    symbolSize,
    innerHeight,
  );

  return {
    innerWidth,
    innerHeight,
    categoryCount,
    categoryWidth,
    labelLayoutMode,
    boxWidth,
    boxHalfWidth,
    symbolSize,
    meanSymbolSize,
    labelOffset,
    labelOverflow,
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

  // Transform data values for scale (log, pow, etc.)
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
