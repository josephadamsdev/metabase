import Color from "color";
import type {
  BoxplotSeriesOption,
  LineSeriesOption,
  ScatterSeriesOption,
} from "echarts/charts";

import { CHART_STYLE, Z_INDEXES } from "metabase/visualizations/echarts/cartesian/constants/style";
import type { LabelFormatter } from "metabase/visualizations/echarts/cartesian/model/types";
import type {
  ComputedVisualizationSettings,
  RenderingContext,
} from "metabase/visualizations/types";

import {
  BLUR_OPACITY,
  BOXPLOT_DATA_LABEL_STYLE,
  BOXPLOT_MAX_BOX_WIDTH,
  BOXPLOT_MIN_BOX_WIDTH,
  BOXPLOT_SERIES_NAME,
  BOX_FILL_OPACITY,
  DATA_POINTS_SERIES_NAME,
  EMPHASIS_DARKEN_FACTOR,
  LABEL_DISTANCE,
  MEAN_SERIES_NAME,
  NON_OUTLIER_OPACITY,
  OUTLIERS_SERIES_NAME,
} from "../constants";
import type { BoxPlotLayoutModel } from "../layout/types";
import type { BoxPlotChartModel, BoxPlotDatum } from "../model/types";

function getSeriesYAxisIndex(
  chartModel: BoxPlotChartModel,
  dataKey: string,
): number {
  const { leftAxisSeriesKeys, rightAxisSeriesKeys } = chartModel;

  if (rightAxisSeriesKeys.has(dataKey)) {
    return leftAxisSeriesKeys.size > 0 ? 1 : 0;
  }
  return 0;
}

export function buildEChartsBoxPlotSeries(
  chartModel: BoxPlotChartModel,
  layoutModel: BoxPlotLayoutModel,
  renderingContext: RenderingContext,
): BoxplotSeriesOption[] {
  const { seriesModels, categories } = chartModel;
  const { boxWidth, datumLookup, transformValue } = layoutModel;

  return seriesModels
    .filter(seriesModel => seriesModel.visible)
    .map(seriesModel => {
      const seriesDatumMap = datumLookup.get(seriesModel.dataKey);
      const seriesColor = seriesModel.color ?? renderingContext.getColor("brand");
      const fillColor = Color(seriesColor).alpha(BOX_FILL_OPACITY).string();

      const data = categories.map(category => {
        const datum = seriesDatumMap?.get(category);
        if (!datum) {
          return [NaN, NaN, NaN, NaN, NaN];
        }
        return [
          transformValue(datum.min),
          transformValue(datum.q1),
          transformValue(datum.median),
          transformValue(datum.q3),
          transformValue(datum.max),
        ];
      });

      const yAxisIndex = getSeriesYAxisIndex(chartModel, seriesModel.dataKey);

      return {
        type: "boxplot",
        id: seriesModel.dataKey,
        name: seriesModel.name ?? BOXPLOT_SERIES_NAME,
        data,
        z: Z_INDEXES.series,
        yAxisIndex,
        boxWidth: [BOXPLOT_MIN_BOX_WIDTH, Math.min(boxWidth, BOXPLOT_MAX_BOX_WIDTH)],
        itemStyle: {
          color: fillColor,
          borderColor: seriesColor,
          borderWidth: 1,
        },
        emphasis: {
          focus: "series",
          scale: false,
          itemStyle: {
            color: fillColor,
            borderColor: Color(seriesColor)
              .darken(EMPHASIS_DARKEN_FACTOR)
              .string(),
            borderWidth: 1,
            shadowBlur: 0,
            shadowOffsetX: 0,
            shadowOffsetY: 0,
            shadowColor: "transparent",
            opacity: 1,
          },
        },
        blur: {
          itemStyle: {
            opacity: BLUR_OPACITY,
          },
        },
      };
    });
}

export function buildEChartsMeanSeries(
  chartModel: BoxPlotChartModel,
  layoutModel: BoxPlotLayoutModel,
  renderingContext: RenderingContext,
): ScatterSeriesOption[] {
  const { showMean, seriesModels, categories } = chartModel;
  const { getSeriesXOffsetPixels, datumLookup, transformValue } = layoutModel;

  if (!showMean) {
    return [];
  }

  const result: ScatterSeriesOption[] = [];

  const visibleSeriesModels = seriesModels.filter(s => s.visible);
  const visibleSeriesCount = visibleSeriesModels.length;

  visibleSeriesModels.forEach((seriesModel, visibleSeriesIndex) => {
    const seriesDatumMap = datumLookup.get(seriesModel.dataKey);
    const seriesColor = seriesModel.color ?? renderingContext.getColor("brand");
    const meanColor = Color(seriesColor).darken(0.3).hex();

    const xOffsetPixels = getSeriesXOffsetPixels(visibleSeriesIndex, visibleSeriesCount);

    const meanData: [number, number][] = [];

    categories.forEach((category, categoryIndex) => {
      const datum = seriesDatumMap?.get(category);
      if (datum && Number.isFinite(datum.mean)) {
        meanData.push([categoryIndex, transformValue(datum.mean)]);
      }
    });

    if (meanData.length === 0) {
      return;
    }

    const yAxisIndex = getSeriesYAxisIndex(chartModel, seriesModel.dataKey);

    result.push({
      type: "scatter",
      name: `${MEAN_SERIES_NAME}_${seriesModel.dataKey}`,
      data: meanData,
      z: Z_INDEXES.series + 1,
      yAxisIndex,
      symbol: "diamond",
      symbolSize: layoutModel.meanSymbolSize,
      symbolOffset: [xOffsetPixels, 0],
      itemStyle: {
        color: meanColor,
        opacity: 1,
        borderColor: renderingContext.getColor("background-primary"),
        borderWidth: 1,
      },
      emphasis: {
        focus: "self",
        scale: 1.2,
      },
      blur: {
        itemStyle: {
          opacity: BLUR_OPACITY,
        },
      },
    });
  });

  return result;
}

export function buildEChartsPointsSeries(
  chartModel: BoxPlotChartModel,
  layoutModel: BoxPlotLayoutModel,
  renderingContext: RenderingContext,
  settings: ComputedVisualizationSettings,
): ScatterSeriesOption[] {
  const {
    pointsMode,
    seriesModels,
    categories,
    yAxisScaleTransforms,
    showValuesMode,
    labelFormatter,
    labelFrequency,
  } = chartModel;
  const { getSeriesXOffsetPixels, datumLookup, transformValue } = layoutModel;
  const { fromEChartsAxisValue } = yAxisScaleTransforms;

  if (pointsMode === "none") {
    return [];
  }

  const globalShowLabels = showValuesMode != null && labelFormatter != null;
  const hideOverlap = labelFrequency === "fit";

  const result: ScatterSeriesOption[] = [];

  const visibleSeriesModels = seriesModels.filter(s => s.visible);
  const visibleSeriesCount = visibleSeriesModels.length;

  visibleSeriesModels.forEach((seriesModel, visibleSeriesIndex) => {
    const seriesSettings = settings?.series(
      seriesModel.legacySeriesSettingsObjectKey,
    );
    const showSeriesValues = seriesSettings?.show_series_values ?? true;
    const showLabels = globalShowLabels && showSeriesValues;

    const seriesDatumMap = datumLookup.get(seriesModel.dataKey);
    const seriesColor = seriesModel.color ?? renderingContext.getColor("brand");

    const xOffsetPixels = getSeriesXOffsetPixels(visibleSeriesIndex, visibleSeriesCount);
    const yAxisIndex = getSeriesYAxisIndex(chartModel, seriesModel.dataKey);

    const outliersData: [number, number][] = [];
    const nonOutliersData: [number, number][] = [];
    const medianByCategory: (number | null)[] = [];

    categories.forEach((category, categoryIndex) => {
      const datum = seriesDatumMap?.get(category);
      if (!datum) {
        medianByCategory.push(null);
        return;
      }

      medianByCategory.push(transformValue(datum.median));

      datum.outliers.forEach(value => {
        outliersData.push([categoryIndex, transformValue(value)]);
      });

      if (pointsMode === "all") {
        const outlierSet = new Set(datum.outliers);
        datum.rawValues.forEach(value => {
          if (!outlierSet.has(value)) {
            nonOutliersData.push([categoryIndex, transformValue(value)]);
          }
        });
      }
    });

    const createOutliersDataWithLabels = () => {
      if (!showLabels) {
        return outliersData;
      }

      return outliersData.map(point => {
        const [categoryIndex, yValue] = point;
        const median = medianByCategory[categoryIndex];
        const isAboveMedian = median != null && yValue >= median;

        return {
          value: point,
          label: {
            show: true,
            position: isAboveMedian ? ("top" as const) : ("bottom" as const),
            distance: LABEL_DISTANCE,
            fontFamily: renderingContext.fontFamily,
            fontWeight: BOXPLOT_DATA_LABEL_STYLE.fontWeight,
            fontSize: BOXPLOT_DATA_LABEL_STYLE.fontSize,
            color: renderingContext.getColor("text-primary"),
            textBorderColor: renderingContext.getColor("background-primary"),
            textBorderWidth: BOXPLOT_DATA_LABEL_STYLE.textBorderWidth,
            formatter: () => {
              const originalValue = fromEChartsAxisValue(yValue);
              return labelFormatter(originalValue);
            },
          },
        };
      });
    };

    if (pointsMode === "outliers") {
      if (outliersData.length > 0) {
        result.push({
          type: "scatter",
          name: `${OUTLIERS_SERIES_NAME}_${seriesModel.dataKey}`,
          data: createOutliersDataWithLabels(),
          z: Z_INDEXES.series,
          yAxisIndex,
          symbolSize: layoutModel.symbolSize,
          symbolOffset: [xOffsetPixels, 0],
          itemStyle: {
            color: seriesColor,
            opacity: CHART_STYLE.opacity.scatter,
            borderColor: renderingContext.getColor("background-primary"),
            borderWidth: 1,
          },
          ...(showLabels && { labelLayout: { hideOverlap } }),
          emphasis: { focus: "self", itemStyle: { opacity: 1 } },
          blur: { itemStyle: { opacity: BLUR_OPACITY } },
        });
      }
    } else {
      if (nonOutliersData.length > 0) {
        result.push({
          type: "scatter",
          name: `${DATA_POINTS_SERIES_NAME}_${seriesModel.dataKey}`,
          data: nonOutliersData,
          z: Z_INDEXES.series,
          yAxisIndex,
          symbolSize: layoutModel.symbolSize,
          symbolOffset: [xOffsetPixels, 0],
          itemStyle: {
            color: seriesColor,
            opacity: NON_OUTLIER_OPACITY,
            borderColor: renderingContext.getColor("background-primary"),
            borderWidth: 1,
          },
          label: { show: false },
          emphasis: { focus: "self", itemStyle: { opacity: 1 } },
          blur: { itemStyle: { opacity: BLUR_OPACITY } },
        });
      }

      if (outliersData.length > 0) {
        result.push({
          type: "scatter",
          name: `${OUTLIERS_SERIES_NAME}_${seriesModel.dataKey}`,
          data: createOutliersDataWithLabels(),
          z: Z_INDEXES.series + 1,
          yAxisIndex,
          symbolSize: layoutModel.symbolSize,
          symbolOffset: [xOffsetPixels, 0],
          itemStyle: {
            color: seriesColor,
            opacity: CHART_STYLE.opacity.scatter,
            borderColor: renderingContext.getColor("background-primary"),
            borderWidth: 1,
          },
          ...(showLabels && { labelLayout: { hideOverlap } }),
          emphasis: { focus: "self", itemStyle: { opacity: 1 } },
          blur: { itemStyle: { opacity: BLUR_OPACITY } },
        });
      }
    }
  });

  return result;
}

type LabelPosition = "min" | "q1" | "median" | "q3" | "max";

const LABEL_SIDES: Record<LabelPosition, "left" | "right"> = {
  min: "right",
  q1: "left",
  median: "right",
  q3: "left",
  max: "right",
};

const LABEL_VERTICALS: Record<LabelPosition, "top" | "bottom"> = {
  min: "bottom",
  q1: "bottom",
  median: "top",
  q3: "top",
  max: "top",
};

export function buildEChartsBoxPlotLabelsSeries(
  chartModel: BoxPlotChartModel,
  layoutModel: BoxPlotLayoutModel,
  renderingContext: RenderingContext,
  settings: ComputedVisualizationSettings,
): LineSeriesOption[] {
  const {
    seriesModels,
    categories,
    showValuesMode,
    labelFormatter,
    labelFrequency,
    yAxisScaleTransforms,
  } = chartModel;
  const { labelLayoutMode, labelOffset, getSeriesXOffsetPixels, datumLookup, transformValue } =
    layoutModel;

  if (showValuesMode == null || !labelFormatter) {
    return [];
  }

  const hideOverlap = labelFrequency === "fit";
  const { fromEChartsAxisValue } = yAxisScaleTransforms;

  const result: LineSeriesOption[] = [];

  const visibleSeriesModels = seriesModels.filter(s => s.visible);
  const visibleSeriesCount = visibleSeriesModels.length;

  visibleSeriesModels.forEach((seriesModel, visibleSeriesIndex) => {
    const seriesSettings = settings?.series(
      seriesModel.legacySeriesSettingsObjectKey,
    );
    const showSeriesValues = seriesSettings?.show_series_values ?? true;
    if (!showSeriesValues) {
      return;
    }

    const seriesDatumMap = datumLookup.get(seriesModel.dataKey);
    const xOffset = getSeriesXOffsetPixels(visibleSeriesIndex, visibleSeriesCount);
    const yAxisIndex = getSeriesYAxisIndex(chartModel, seriesModel.dataKey);

    const createLabelSeries = (
      position: LabelPosition,
      getValue: (datum: BoxPlotDatum) => number,
      formatter: LabelFormatter,
    ): LineSeriesOption => {
      const data = categories.map(category => {
        const datum = seriesDatumMap?.get(category);
        if (!datum) {
          return null;
        }
        const value = getValue(datum);
        return Number.isFinite(value) ? transformValue(value) : null;
      });

      const useSideLabels = labelLayoutMode === "side";
      const side = LABEL_SIDES[position];
      const isLeft = side === "left";
      const vertical = LABEL_VERTICALS[position];
      const isTop = vertical === "top";

      return {
        type: "line",
        name: `BoxPlot ${position} labels_${seriesModel.dataKey}`,
        data,
        z: Z_INDEXES.dataLabels,
        yAxisIndex,
        symbol: "circle",
        symbolSize: 0,
        silent: true,
        lineStyle: {
          opacity: 0,
        },
        label: {
          show: true,
          position: useSideLabels ? side : vertical,
          align: useSideLabels ? (isLeft ? "right" : "left") : "center",
          verticalAlign: useSideLabels ? "middle" : isTop ? "bottom" : "top",
          fontFamily: renderingContext.fontFamily,
          fontWeight: BOXPLOT_DATA_LABEL_STYLE.fontWeight,
          fontSize: BOXPLOT_DATA_LABEL_STYLE.fontSize,
          color: renderingContext.getColor("text-primary"),
          textBorderColor: renderingContext.getColor("background-primary"),
          textBorderWidth: BOXPLOT_DATA_LABEL_STYLE.textBorderWidth,
          formatter: params => {
            const yValue = params.value as number | null;
            if (yValue == null) {
              return "";
            }
            const originalValue = fromEChartsAxisValue(yValue);
            return formatter(originalValue);
          },
        },
        labelLayout: useSideLabels
          ? () => ({
              hideOverlap,
              dx: (isLeft ? -labelOffset : labelOffset) + xOffset,
            })
          : () => ({
              hideOverlap,
              dx: xOffset,
            }),
        emphasis: {
          disabled: true,
        },
      };
    };

    if (showValuesMode === "median") {
      result.push(createLabelSeries("median", d => d.median, labelFormatter));
    } else {
      result.push(
        createLabelSeries("min", d => d.min, labelFormatter),
        createLabelSeries("q1", d => d.q1, labelFormatter),
        createLabelSeries("median", d => d.median, labelFormatter),
        createLabelSeries("q3", d => d.q3, labelFormatter),
        createLabelSeries("max", d => d.max, labelFormatter),
      );
    }
  });

  return result;
}
