import type { EChartsCoreOption } from "echarts/core";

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

import type { BoxPlotLayoutModel } from "../layout/types";
import type { BoxPlotChartModel } from "../model/types";

import {
  buildEChartsBoxPlotLabelsSeries,
  buildEChartsBoxPlotSeries,
  buildEChartsMeanSeries,
  buildEChartsPointsSeries,
} from "./series";

export function getBoxPlotOption(
  chartModel: BoxPlotChartModel,
  layoutModel: BoxPlotLayoutModel,
  timelineEventsModel: TimelineEventsModel | null,
  selectedTimelineEventsIds: TimelineEventId[],
  settings: ComputedVisualizationSettings,
  isAnimated: boolean,
  renderingContext: RenderingContext,
): EChartsCoreOption {
  const { categories, xAxisModel } = chartModel;

  if (categories.length === 0) {
    return {};
  }

  const { adjustedPadding, sideLabelOverflow, xAxisOffset, chartMeasurements } =
    layoutModel;

  const hasTimelineEvents = timelineEventsModel != null;
  const timelineEventsSeries = hasTimelineEvents
    ? getTimelineEventsSeries(
        timelineEventsModel,
        selectedTimelineEventsIds,
        renderingContext,
      )
    : null;

  const boxPlotSeriesArray = buildEChartsBoxPlotSeries(
    chartModel,
    layoutModel,
    renderingContext,
  );
  const pointsSeries = buildEChartsPointsSeries(
    chartModel,
    layoutModel,
    renderingContext,
    settings,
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
    settings,
  );

  const goalSeriesOption = getGoalLineSeriesOption(
    getGoalLineParams(chartModel),
    settings,
    renderingContext,
  );

  const series = [
    ...boxPlotSeriesArray,
    ...pointsSeries,
    ...meanSeries,
    ...labelsSeries,
    goalSeriesOption,
    timelineEventsSeries,
  ].flatMap((option) => option ?? []);

  const xAxis = buildCategoricalDimensionAxis(
    {
      formatter: xAxisModel.formatter,
      column: chartModel.dimensionModel.column,
      datasetLength: categories.length,
    },
    settings,
    chartMeasurements,
    renderingContext,
  );

  const { leftAxisModel, rightAxisModel } = chartModel;

  const leftYAxisOption = leftAxisModel
    ? buildMetricAxis(
        leftAxisModel,
        chartModel.yAxisScaleTransforms,
        chartMeasurements.ticksDimensions.yTicksWidthLeft,
        settings,
        "left",
        true,
        renderingContext,
      )
    : null;

  const rightYAxisOption = rightAxisModel
    ? buildMetricAxis(
        rightAxisModel,
        chartModel.yAxisScaleTransforms,
        chartMeasurements.ticksDimensions.yTicksWidthRight,
        settings,
        "right",
        true,
        renderingContext,
      )
    : null;

  const categoryData = categories.map((c) => xAxisModel.formatter(c));

  const leftYAxis = leftYAxisOption
    ? {
        ...leftYAxisOption,
        ...(sideLabelOverflow.leftYAxisOffset > 0 && {
          offset: sideLabelOverflow.leftYAxisOffset,
        }),
      }
    : null;

  const rightYAxis = rightYAxisOption
    ? {
        ...rightYAxisOption,
        ...(sideLabelOverflow.rightYAxisOffset > 0 && {
          offset: sideLabelOverflow.rightYAxisOffset,
        }),
      }
    : null;

  let yAxis;
  if (leftYAxis && rightYAxis) {
    yAxis = [leftYAxis, rightYAxis];
  } else if (leftYAxis) {
    yAxis = leftYAxis;
  } else if (rightYAxis) {
    yAxis = rightYAxis;
  }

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
