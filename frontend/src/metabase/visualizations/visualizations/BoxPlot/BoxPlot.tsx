import type { EChartsType } from "echarts/core";
import { useCallback, useMemo, useRef, useState } from "react";

import { isReducedMotionPreferred } from "metabase/lib/dom";
import { Flex, useMantineTheme } from "metabase/ui";
import { extractRemappings } from "metabase/visualizations";
import { ChartRenderingErrorBoundary } from "metabase/visualizations/components/ChartRenderingErrorBoundary";
import { ResponsiveEChartsRenderer } from "metabase/visualizations/components/EChartsRenderer";
import {
  getBoxPlotModel,
  getBoxPlotOption,
  getBoxPlotTooltipOption,
} from "metabase/visualizations/echarts/boxplot";
import { getChartMeasurements } from "metabase/visualizations/echarts/cartesian/chart-measurements";
import { useCloseTooltipOnScroll } from "metabase/visualizations/echarts/tooltip";
import { useBrowserRenderingContext } from "metabase/visualizations/hooks/use-browser-rendering-context";
import { getDashboardAdjustedSettings } from "metabase/visualizations/shared/settings-adjustments";
import type { VisualizationProps } from "metabase/visualizations/types";
import { getChartPadding } from "metabase/visualizations/visualizations/CartesianChart/padding";
import { useTooltipMouseLeave } from "metabase/visualizations/visualizations/CartesianChart/use-tooltip-mouse-leave";

import S from "./BoxPlot.module.css";
import { BOXPLOT_CHART_DEFINITION } from "./chart-definition";
import { useBoxPlotEvents } from "./events";

function _BoxPlot({
  rawSeries,
  settings: originalSettings,
  fontFamily,
  width,
  height,
  gridSize,
  isDashboard,
  isQueryBuilder,
  onVisualizationClick,
  onHoverChange,
  visualizationIsClickable,
  onChangeCardAndRun,
  onRender,
}: VisualizationProps) {
  const theme = useMantineTheme();
  const padding = getChartPadding({ theme, isQueryBuilder });
  const containerRef = useRef<HTMLDivElement>(null);
  const chartRef = useRef<EChartsType>();
  const [chartSize, setChartSize] = useState({ width: 0, height: 0 });

  // Handle remappings
  const rawSeriesWithRemappings = useMemo(
    () => extractRemappings(rawSeries),
    [rawSeries],
  );

  const settings = useMemo(
    () =>
      getDashboardAdjustedSettings(
        originalSettings,
        isDashboard ?? false,
        width,
        height,
        gridSize,
      ),
    [originalSettings, isDashboard, width, height, gridSize],
  );

  const renderingContext = useBrowserRenderingContext({ fontFamily });

  const showWarning = useCallback(
    (warning: string) => onRender?.({ warnings: [warning] }),
    [onRender],
  );

  const chartModel = useMemo(
    () => getBoxPlotModel(rawSeriesWithRemappings, settings, showWarning),
    [rawSeriesWithRemappings, settings, showWarning],
  );

  const chartMeasurements = useMemo(
    () =>
      getChartMeasurements(
        chartModel,
        settings,
        false,
        chartSize.width,
        chartSize.height,
        renderingContext,
      ),
    [chartModel, settings, chartSize.width, chartSize.height, renderingContext],
  );

  const option = useMemo(() => {
    if (chartSize.width === 0 || chartSize.height === 0) {
      return null;
    }

    const shouldAnimate = !isReducedMotionPreferred();

    return {
      ...getBoxPlotOption(
        chartModel,
        chartMeasurements,
        null,
        [],
        settings,
        chartSize.width,
        shouldAnimate,
        renderingContext,
      ),
      tooltip: getBoxPlotTooltipOption(chartModel, settings, containerRef),
    };
  }, [chartModel, chartMeasurements, settings, chartSize, renderingContext]);

  const { eventHandlers } = useBoxPlotEvents({
    chartRef,
    chartModel,
    rawSeries,
    settings,
    onVisualizationClick,
    visualizationIsClickable,
    onChangeCardAndRun,
  });

  const handleInit = useCallback((chart: EChartsType) => {
    chartRef.current = chart;
  }, []);

  const handleResize = useCallback((width: number, height: number) => {
    setChartSize({ width, height });
  }, []);

  useCloseTooltipOnScroll(chartRef);
  useTooltipMouseLeave(chartRef, onHoverChange, containerRef);

  const hasValidOption = option !== null;

  return (
    <Flex className={S.root} direction="column" h="100%" p={padding}>
      <ResponsiveEChartsRenderer
        key={hasValidOption ? "chart" : "measuring"}
        ref={containerRef}
        option={option ?? {}}
        eventHandlers={hasValidOption ? eventHandlers : undefined}
        onInit={hasValidOption ? handleInit : undefined}
        onResize={handleResize}
      />
    </Flex>
  );
}

export function BoxPlot(props: VisualizationProps) {
  return (
    <ChartRenderingErrorBoundary onRenderError={props.onRenderError}>
      <_BoxPlot {...props} />
    </ChartRenderingErrorBoundary>
  );
}

Object.assign(BoxPlot, BOXPLOT_CHART_DEFINITION);
