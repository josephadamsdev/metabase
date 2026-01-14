import type { RowValue } from "metabase-types/api";

import type { ChartDataset, DataKey } from "../../cartesian/model/types";

import type {
  BoxPlotDatum,
  BoxPlotSeriesModel,
  BoxPlotWhiskerType,
} from "./types";

function getQuantile(sortedValues: number[], quantile: number): number {
  const length = sortedValues.length;
  if (length === 0) {
    return 0;
  }
  if (length === 1) {
    return sortedValues[0];
  }

  const index = (length - 1) * quantile;
  const lowerIndex = Math.floor(index);
  const fraction = index - lowerIndex;

  if (fraction === 0) {
    return sortedValues[lowerIndex];
  }

  const lowerValue = sortedValues[lowerIndex];
  const upperValue = sortedValues[lowerIndex + 1];
  return lowerValue + fraction * (upperValue - lowerValue);
}

function findFirstIndexGreaterOrEqual(
  sortedValues: number[],
  target: number,
): number {
  let left = 0;
  let right = sortedValues.length;

  while (left < right) {
    const mid = Math.floor((left + right) / 2);
    if (sortedValues[mid] < target) {
      left = mid + 1;
    } else {
      right = mid;
    }
  }

  return left;
}

function findFirstIndexGreaterThan(
  sortedValues: number[],
  target: number,
): number {
  let left = 0;
  let right = sortedValues.length;

  while (left < right) {
    const mid = Math.floor((left + right) / 2);
    if (sortedValues[mid] <= target) {
      left = mid + 1;
    } else {
      right = mid;
    }
  }

  return left;
}

type CategoryAccumulator = {
  values: number[];
  sum: number;
};

function computeBoxPlotDatum(
  category: RowValue,
  acc: CategoryAccumulator,
  seriesKey: DataKey,
  seriesIndex: number,
  whiskerType: BoxPlotWhiskerType,
): BoxPlotDatum | null {
  const values = acc.values;
  const length = values.length;
  if (length === 0) {
    return null;
  }

  values.sort((a, b) => a - b);

  const min = values[0];
  const max = values[length - 1];
  const q1 = getQuantile(values, 0.25);
  const median = getQuantile(values, 0.5);
  const q3 = getQuantile(values, 0.75);
  const mean = acc.sum / length;

  let whiskerMin: number;
  let whiskerMax: number;
  let outliers: number[];

  if (whiskerType === "min-max") {
    whiskerMin = min;
    whiskerMax = max;
    outliers = [];
  } else {
    const iqr = q3 - q1;
    const lowerBoundValue = q1 - 1.5 * iqr;
    const upperBoundValue = q3 + 1.5 * iqr;

    const firstNonOutlierIndex = findFirstIndexGreaterOrEqual(
      values,
      lowerBoundValue,
    );
    const firstUpperOutlierIndex = findFirstIndexGreaterThan(
      values,
      upperBoundValue,
    );

    const rawWhiskerMin =
      firstNonOutlierIndex < length ? values[firstNonOutlierIndex] : q1;
    const rawWhiskerMax =
      firstUpperOutlierIndex > 0 ? values[firstUpperOutlierIndex - 1] : q3;

    whiskerMin = Math.min(rawWhiskerMin, q1);
    whiskerMax = Math.max(rawWhiskerMax, q3);

    const lowerOutlierCount = firstNonOutlierIndex;
    const upperOutlierCount = length - firstUpperOutlierIndex;

    if (lowerOutlierCount === 0 && upperOutlierCount === 0) {
      outliers = [];
    } else {
      outliers = [];
      for (let i = 0; i < firstNonOutlierIndex; i++) {
        outliers.push(values[i]);
      }
      for (let i = firstUpperOutlierIndex; i < length; i++) {
        outliers.push(values[i]);
      }
    }
  }

  return {
    category,
    seriesKey,
    seriesIndex,
    min: whiskerMin,
    q1,
    median,
    q3,
    max: whiskerMax,
    mean,
    outliers,
    rawValues: values,
  };
}

export function computeMultiSeriesBoxPlotData(
  dataset: ChartDataset,
  dimensionDataKey: DataKey,
  seriesModels: BoxPlotSeriesModel[],
  whiskerType: BoxPlotWhiskerType,
): {
  boxPlotData: BoxPlotDatum[];
  boxPlotDataBySeries: Map<DataKey, BoxPlotDatum[]>;
  categories: RowValue[];
} {
  const seriesDataKeySet = new Set(seriesModels.map(s => s.dataKey));
  const seriesIndexMap = new Map(
    seriesModels.map((s, i) => [s.dataKey, i]),
  );

  type SeriesCategoryKey = string;
  const makeKey = (seriesKey: DataKey, category: RowValue): SeriesCategoryKey =>
    `${seriesKey}\0${String(category)}`;

  const accumulators = new Map<SeriesCategoryKey, CategoryAccumulator>();
  const categoryKeyMap = new Map<SeriesCategoryKey, { seriesKey: DataKey; category: RowValue }>();
  const categorySet = new Set<RowValue>();

  for (let i = 0, len = dataset.length; i < len; i++) {
    const datum = dataset[i];
    const category = datum[dimensionDataKey];
    categorySet.add(category);

    for (const seriesKey of seriesDataKeySet) {
      const value = datum[seriesKey];
      if (typeof value !== "number" || !Number.isFinite(value)) {
        continue;
      }

      const key = makeKey(seriesKey, category);
      let acc = accumulators.get(key);
      if (acc === undefined) {
        acc = { values: [], sum: 0 };
        accumulators.set(key, acc);
        categoryKeyMap.set(key, { seriesKey, category });
      }
      acc.values.push(value);
      acc.sum += value;
    }
  }

  const categories = Array.from(categorySet);

  const boxPlotDataBySeries = new Map<DataKey, BoxPlotDatum[]>();
  for (const seriesModel of seriesModels) {
    boxPlotDataBySeries.set(seriesModel.dataKey, []);
  }

  const allBoxPlotData: BoxPlotDatum[] = [];

  for (const [key, acc] of accumulators) {
    const { seriesKey, category } = categoryKeyMap.get(key)!;
    const seriesIndex = seriesIndexMap.get(seriesKey)!;

    const datum = computeBoxPlotDatum(
      category,
      acc,
      seriesKey,
      seriesIndex,
      whiskerType,
    );

    if (datum) {
      boxPlotDataBySeries.get(seriesKey)!.push(datum);
      allBoxPlotData.push(datum);
    }
  }

  return {
    boxPlotData: allBoxPlotData,
    boxPlotDataBySeries,
    categories,
  };
}
