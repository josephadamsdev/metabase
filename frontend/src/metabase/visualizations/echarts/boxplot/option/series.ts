import Color from "color";
import type {
  BoxplotSeriesOption,
  LineSeriesOption,
  ScatterSeriesOption,
} from "echarts/charts";

import { CHART_STYLE, Z_INDEXES } from "metabase/visualizations/echarts/cartesian/constants/style";
import type { LabelFormatter } from "metabase/visualizations/echarts/cartesian/model/types";
import type { RenderingContext } from "metabase/visualizations/types";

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
import { type ValueTransformer, createValueTransformer } from "../utils";

export function buildEChartsBoxPlotSeries(
  chartModel: BoxPlotChartModel,
  renderingContext: RenderingContext,
): BoxplotSeriesOption {
  const { boxPlotData, seriesModels, yAxisScaleTransforms } = chartModel;

  const seriesColor =
    seriesModels[0]?.color ?? renderingContext.getColor("brand");
  const fillColor = Color(seriesColor).alpha(BOX_FILL_OPACITY).string();

  const transformValue = createValueTransformer(yAxisScaleTransforms);

  const data = boxPlotData.map((datum: BoxPlotDatum) => [
    transformValue(datum.min),
    transformValue(datum.q1),
    transformValue(datum.median),
    transformValue(datum.q3),
    transformValue(datum.max),
  ]);

  return {
    type: "boxplot",
    name: seriesModels[0]?.name ?? BOXPLOT_SERIES_NAME,
    data,
    z: Z_INDEXES.series,
    boxWidth: [BOXPLOT_MIN_BOX_WIDTH, BOXPLOT_MAX_BOX_WIDTH],
    itemStyle: {
      color: fillColor,
      borderColor: seriesColor,
      borderWidth: 1,
    },
    emphasis: {
      focus: "self",
      scale: false,
      itemStyle: {
        color: fillColor,
        borderColor: Color(seriesColor).darken(EMPHASIS_DARKEN_FACTOR).string(),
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
}

export function buildEChartsMeanSeries(
  chartModel: BoxPlotChartModel,
  layoutModel: BoxPlotLayoutModel,
  renderingContext: RenderingContext,
): ScatterSeriesOption | null {
  const { boxPlotData, showMean, seriesModels, yAxisScaleTransforms } =
    chartModel;

  if (!showMean) {
    return null;
  }

  const seriesColor =
    seriesModels[0]?.color ?? renderingContext.getColor("brand");
  const meanColor = Color(seriesColor).darken(0.3).hex();

  const transformValue = createValueTransformer(yAxisScaleTransforms);

  const meanData: [number, number][] = boxPlotData
    .map((datum, categoryIndex): [number, number] | null => {
      if (!Number.isFinite(datum.mean)) {
        return null;
      }
      return [categoryIndex, transformValue(datum.mean)];
    })
    .filter((item): item is [number, number] => item !== null);

  if (meanData.length === 0) {
    return null;
  }

  return {
    type: "scatter",
    name: MEAN_SERIES_NAME,
    data: meanData,
    z: Z_INDEXES.series + 1,
    symbol: "diamond",
    symbolSize: layoutModel.meanSymbolSize,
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
  };
}

function getOutliersData(
  boxPlotData: BoxPlotDatum[],
  transformValue: ValueTransformer,
): [number, number][] {
  const data: [number, number][] = [];
  boxPlotData.forEach((datum, categoryIndex) => {
    datum.outliers.forEach(value => {
      data.push([categoryIndex, transformValue(value)]);
    });
  });
  return data;
}

function getNonOutliersData(
  boxPlotData: BoxPlotDatum[],
  transformValue: ValueTransformer,
): [number, number][] {
  const data: [number, number][] = [];
  boxPlotData.forEach((datum, categoryIndex) => {
    const outlierSet = new Set(datum.outliers);
    datum.rawValues.forEach(value => {
      if (!outlierSet.has(value)) {
        data.push([categoryIndex, transformValue(value)]);
      }
    });
  });
  return data;
}

export function buildEChartsPointsSeries(
  chartModel: BoxPlotChartModel,
  layoutModel: BoxPlotLayoutModel,
  renderingContext: RenderingContext,
): ScatterSeriesOption[] {
  const {
    boxPlotData,
    pointsMode,
    seriesModels,
    yAxisScaleTransforms,
    showValuesMode,
    labelFormatter,
    labelFrequency,
  } = chartModel;
  const { fromEChartsAxisValue } = yAxisScaleTransforms;

  if (pointsMode === "none") {
    return [];
  }

  const seriesColor =
    seriesModels[0]?.color ?? renderingContext.getColor("brand");

  const transformValue = createValueTransformer(yAxisScaleTransforms);

  const outliersData = getOutliersData(boxPlotData, transformValue);

  const showLabels = showValuesMode != null && labelFormatter != null;
  const hideOverlap = labelFrequency === "fit";

  const medianByCategory = boxPlotData.map(d => transformValue(d.median));

  const createOutliersDataWithLabels = () => {
    if (!showLabels) {
      return outliersData;
    }

    return outliersData.map(point => {
      const [categoryIndex, yValue] = point;
      const isAboveMedian = yValue >= medianByCategory[categoryIndex];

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

  const scatterSeriesOptions = {
    large: true,
  };

  if (pointsMode === "outliers") {
    if (outliersData.length === 0) {
      return [];
    }

    return [
      {
        type: "scatter",
        name: OUTLIERS_SERIES_NAME,
        data: createOutliersDataWithLabels(),
        z: Z_INDEXES.series,
        symbolSize: layoutModel.symbolSize,
        itemStyle: {
          color: seriesColor,
          opacity: CHART_STYLE.opacity.scatter,
          borderColor: renderingContext.getColor("background-primary"),
          borderWidth: 1,
        },
        ...(showLabels && { labelLayout: { hideOverlap } }),
        emphasis: { focus: "self", itemStyle: { opacity: 1 } },
        blur: { itemStyle: { opacity: BLUR_OPACITY } },
        ...scatterSeriesOptions,
      },
    ];
  }

  const series: ScatterSeriesOption[] = [];

  const nonOutliersData = getNonOutliersData(boxPlotData, transformValue);
  if (nonOutliersData.length > 0) {
    series.push({
      type: "scatter",
      name: DATA_POINTS_SERIES_NAME,
      data: nonOutliersData,
      z: Z_INDEXES.series,
      symbolSize: layoutModel.symbolSize,
      itemStyle: {
        color: seriesColor,
        opacity: NON_OUTLIER_OPACITY,
        borderColor: renderingContext.getColor("background-primary"),
        borderWidth: 1,
      },
      label: { show: false },
      emphasis: { focus: "self", itemStyle: { opacity: 1 } },
      blur: { itemStyle: { opacity: BLUR_OPACITY } },
      ...scatterSeriesOptions,
    });
  }

  if (outliersData.length > 0) {
    series.push({
      type: "scatter",
      name: OUTLIERS_SERIES_NAME,
      data: createOutliersDataWithLabels(),
      z: Z_INDEXES.series + 1,
      symbolSize: layoutModel.symbolSize,
      itemStyle: {
        color: seriesColor,
        opacity: CHART_STYLE.opacity.scatter,
        borderColor: renderingContext.getColor("background-primary"),
        borderWidth: 1,
      },
      ...(showLabels && { labelLayout: { hideOverlap } }),
      emphasis: { focus: "self", itemStyle: { opacity: 1 } },
      blur: { itemStyle: { opacity: BLUR_OPACITY } },
      ...scatterSeriesOptions,
    });
  }

  return series;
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
): LineSeriesOption[] {
  const {
    boxPlotData,
    showValuesMode,
    labelFormatter,
    labelFrequency,
    yAxisScaleTransforms,
  } = chartModel;

  if (showValuesMode == null || !labelFormatter) {
    return [];
  }

  const { labelLayoutMode, labelOffset } = layoutModel;
  const hideOverlap = labelFrequency === "fit";

  const { fromEChartsAxisValue } = yAxisScaleTransforms;
  const transformValue = createValueTransformer(yAxisScaleTransforms);

  const createLabelSeries = (
    position: LabelPosition,
    getValue: (datum: BoxPlotDatum) => number,
    formatter: LabelFormatter,
  ): LineSeriesOption => {
    const data = boxPlotData.map(datum => {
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
      name: `BoxPlot ${position} labels`,
      data,
      z: Z_INDEXES.dataLabels,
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
            dx: isLeft ? -labelOffset : labelOffset,
          })
        : { hideOverlap },
      emphasis: {
        disabled: true,
      },
    };
  };

  if (showValuesMode === "median") {
    return [createLabelSeries("median", d => d.median, labelFormatter)];
  }

  return [
    createLabelSeries("min", d => d.min, labelFormatter),
    createLabelSeries("q1", d => d.q1, labelFormatter),
    createLabelSeries("median", d => d.median, labelFormatter),
    createLabelSeries("q3", d => d.q3, labelFormatter),
    createLabelSeries("max", d => d.max, labelFormatter),
  ];
}
