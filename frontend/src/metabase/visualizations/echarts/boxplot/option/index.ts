import type { EChartsCoreOption } from "echarts/core";

import type { ChartMeasurements } from "metabase/visualizations/echarts/cartesian/chart-measurements/types";
import { getSharedEChartsOptions } from "metabase/visualizations/echarts/cartesian/option";
import {
  buildCategoricalDimensionAxis,
  buildMetricAxis,
} from "metabase/visualizations/echarts/cartesian/option/axis";
import {
  getGoalLineParams,
  getGoalLineSeriesOption,
} from "metabase/visualizations/echarts/cartesian/option/goal-line";
import { getTimelineEventsSeries } from "metabase/visualizations/echarts/cartesian/timeline-events/option";
import type { TimelineEventsModel } from "metabase/visualizations/echarts/cartesian/timeline-events/types";
import type {
  ComputedVisualizationSettings,
  RenderingContext,
} from "metabase/visualizations/types";
import type { TimelineEventId } from "metabase-types/api";

import { BOXPLOT_DATA_LABEL_STYLE } from "../constants";
import { getBoxPlotLayoutModel } from "../layout";
import type { BoxPlotLayoutModel } from "../layout/types";
import type { BoxPlotChartModel } from "../model/types";

import {
  buildEChartsBoxPlotLabelsSeries,
  buildEChartsBoxPlotSeries,
  buildEChartsMeanSeries,
  buildEChartsPointsSeries,
} from "./series";

type SideLabelOverflow = {
  left: number;
  right: number;
  yAxisOffset: number;
  yAxisPosition: "left" | "right";
};

function calculateSideLabelOverflow(
  chartModel: BoxPlotChartModel,
  layoutModel: BoxPlotLayoutModel,
  settings: ComputedVisualizationSettings,
  renderingContext: RenderingContext,
): SideLabelOverflow {
  const { boxPlotData, showValuesMode, labelFormatter } = chartModel;

  const firstSeriesModel = chartModel.seriesModels[0];
  const seriesSettings = firstSeriesModel
    ? settings.series(firstSeriesModel.legacySeriesSettingsObjectKey)
    : null;
  const yAxisPosition: "left" | "right" =
    seriesSettings?.axis === "right" ? "right" : "left";

  if (!showValuesMode || !labelFormatter || boxPlotData.length === 0) {
    return { left: 0, right: 0, yAxisOffset: 0, yAxisPosition };
  }

  const { labelLayoutMode, categoryWidth, labelOffset } = layoutModel;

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

  // Space from category center to the chart edge for the first/last category
  const spaceFromCenterToEdge = categoryWidth / 2;

  const firstDatum = boxPlotData[0];
  const lastDatum = boxPlotData[layoutModel.categoryCount - 1];

  let leftOverflow = 0;
  let rightOverflow = 0;

  if (labelLayoutMode === "side") {
    // For left-side labels (q1, q3): positioned at dx = -labelOffset from center,
    // with text aligned right, so total extension is labelOffset + labelWidth
    const leftLabels =
      showValuesMode === "all" ? [firstDatum.q1, firstDatum.q3] : [];
    const maxLeftLabelWidth =
      leftLabels.length > 0 ? Math.max(...leftLabels.map(measureLabel)) : 0;
    const leftExtension =
      maxLeftLabelWidth > 0 ? labelOffset + maxLeftLabelWidth : 0;
    leftOverflow = Math.max(0, leftExtension - spaceFromCenterToEdge);

    // For right-side labels (min, median, max): positioned at dx = +labelOffset from center,
    // with text aligned left, so total extension is labelOffset + labelWidth
    const rightLabels =
      showValuesMode === "median"
        ? [lastDatum.median]
        : [lastDatum.min, lastDatum.max, lastDatum.median];
    const maxRightLabelWidth = Math.max(...rightLabels.map(measureLabel), 0);
    const rightExtension =
      maxRightLabelWidth > 0 ? labelOffset + maxRightLabelWidth : 0;
    rightOverflow = Math.max(0, rightExtension - spaceFromCenterToEdge);
  } else {
    // Vertical mode: labels are centered above/below the data point
    // Still need to check if wide labels on edge categories overflow
    const allFirstLabels =
      showValuesMode === "all"
        ? [firstDatum.min, firstDatum.q1, firstDatum.median, firstDatum.q3, firstDatum.max]
        : [firstDatum.median];
    const maxFirstLabelWidth = Math.max(...allFirstLabels.map(measureLabel), 0);
    // Centered label extends half its width to each side
    leftOverflow = Math.max(0, maxFirstLabelWidth / 2 - spaceFromCenterToEdge);

    const allLastLabels =
      showValuesMode === "all"
        ? [lastDatum.min, lastDatum.q1, lastDatum.median, lastDatum.q3, lastDatum.max]
        : [lastDatum.median];
    const maxLastLabelWidth = Math.max(...allLastLabels.map(measureLabel), 0);
    rightOverflow = Math.max(0, maxLastLabelWidth / 2 - spaceFromCenterToEdge);
  }

  if (yAxisPosition === "left") {
    return {
      left: leftOverflow,
      right: rightOverflow,
      yAxisOffset: leftOverflow,
      yAxisPosition,
    };
  } else {
    return {
      left: leftOverflow,
      right: rightOverflow,
      yAxisOffset: rightOverflow,
      yAxisPosition,
    };
  }
}

export function getBoxPlotOption(
  chartModel: BoxPlotChartModel,
  chartMeasurements: ChartMeasurements,
  timelineEventsModel: TimelineEventsModel | null,
  selectedTimelineEventsIds: TimelineEventId[],
  settings: ComputedVisualizationSettings,
  chartWidth: number,
  isAnimated: boolean,
  renderingContext: RenderingContext,
): EChartsCoreOption {
  const { boxPlotData, xAxisModel } = chartModel;

  if (boxPlotData.length === 0) {
    return {};
  }

  const { bounds } = chartMeasurements;

  const innerWidth = bounds.right - bounds.left;
  const innerHeight = bounds.bottom - bounds.top;

  const layoutModel = getBoxPlotLayoutModel(
    chartModel,
    settings,
    innerWidth,
    innerHeight,
  );

  const hasTimelineEvents = timelineEventsModel != null;
  const timelineEventsSeries = hasTimelineEvents
    ? getTimelineEventsSeries(
        timelineEventsModel,
        selectedTimelineEventsIds,
        renderingContext,
      )
    : null;

  const boxPlotSeries = buildEChartsBoxPlotSeries(chartModel, renderingContext);
  const pointsSeries = buildEChartsPointsSeries(
    chartModel,
    layoutModel,
    renderingContext,
  );
  const meanSeries = buildEChartsMeanSeries(
    chartModel,
    layoutModel,
    renderingContext,
  );
  const labelsSeries = buildEChartsBoxPlotLabelsSeries(
    chartModel,
    layoutModel,
    renderingContext,
  );

  const goalSeriesOption = getGoalLineSeriesOption(
    getGoalLineParams(chartModel),
    settings,
    renderingContext,
  );

  const series = [
    boxPlotSeries,
    ...pointsSeries,
    meanSeries,
    ...labelsSeries,
    goalSeriesOption,
    timelineEventsSeries,
  ].flatMap(option => option ?? []);

  const xAxis = buildCategoricalDimensionAxis(
    {
      formatter: xAxisModel.formatter,
      column: chartModel.dimensionModel.column,
      datasetLength: boxPlotData.length,
    },
    settings,
    chartMeasurements,
    renderingContext,
  );

  const yAxisModel = chartModel.leftAxisModel ?? chartModel.rightAxisModel;
  const yAxisPosition = chartModel.leftAxisModel ? "left" : "right";
  const ticksWidth =
    yAxisPosition === "left"
      ? chartMeasurements.ticksDimensions.yTicksWidthLeft
      : chartMeasurements.ticksDimensions.yTicksWidthRight;

  const yAxisOption = yAxisModel
    ? buildMetricAxis(
        yAxisModel,
        chartModel.yAxisScaleTransforms,
        ticksWidth,
        settings,
        yAxisPosition,
        true,
        renderingContext,
      )
    : null;

  const categoryData = boxPlotData.map(d => xAxisModel.formatter(d.category));

  const sideLabelOverflow = calculateSideLabelOverflow(
    chartModel,
    layoutModel,
    settings,
    renderingContext,
  );

  const { labelOverflow } = layoutModel;

  const adjustedPadding = {
    ...chartMeasurements.padding,
    top: chartMeasurements.padding.top + labelOverflow.top,
    bottom: chartMeasurements.padding.bottom + labelOverflow.bottom,
    left: chartMeasurements.padding.left + sideLabelOverflow.left,
    right: chartMeasurements.padding.right + sideLabelOverflow.right,
  };

  const yAxis = yAxisOption
    ? {
        ...yAxisOption,
        ...(sideLabelOverflow.yAxisOffset !== 0 &&
          yAxisPosition === sideLabelOverflow.yAxisPosition && {
            offset: sideLabelOverflow.yAxisOffset,
          }),
      }
    : undefined;

  const xAxisOffset = labelOverflow.bottom;

  return {
    ...getSharedEChartsOptions(isAnimated),
    grid: {
      ...adjustedPadding,
      outerBoundsMode: "none",
    },
    series,
    yAxis,
    xAxis: {
      ...xAxis,
      data: categoryData,
      ...(xAxisOffset > 0 && { offset: xAxisOffset }),
    },
  };
}
