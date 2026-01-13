import type { EChartsType } from "echarts/core";
import { useCallback, useMemo } from "react";

import {
  getBoxPlotClickData,
  isBoxPlotSeriesEvent,
} from "metabase/visualizations/echarts/boxplot";
import type { BoxPlotChartModel } from "metabase/visualizations/echarts/boxplot/model/types";
import type { EChartsSeriesMouseEvent } from "metabase/visualizations/echarts/types";
import type {
  ComputedVisualizationSettings,
  OnChangeCardAndRun,
} from "metabase/visualizations/types";
import type { EChartsEventHandler } from "metabase/visualizations/types/echarts";
import type { ClickObject } from "metabase-lib";
import type { CardId, RawSeries } from "metabase-types/api";

type UseBoxPlotEventsProps = {
  chartRef: React.RefObject<EChartsType | undefined>;
  chartModel: BoxPlotChartModel;
  rawSeries: RawSeries;
  settings: ComputedVisualizationSettings;
  onVisualizationClick: (clickObject: ClickObject | null) => void;
  visualizationIsClickable: (clickObject: ClickObject | null) => boolean;
  onChangeCardAndRun?: OnChangeCardAndRun | null;
};

function handleOpenQuestion(
  cardId: CardId | undefined,
  rawSeries: RawSeries,
  onChangeCardAndRun: OnChangeCardAndRun | null | undefined,
) {
  if (cardId != null && onChangeCardAndRun) {
    const nextCard =
      rawSeries.find((series) => series.card.id === cardId)?.card ??
      rawSeries[0].card;
    onChangeCardAndRun({ nextCard });
  }
}

export function useBoxPlotEvents({
  chartModel,
  rawSeries,
  settings,
  onVisualizationClick,
  visualizationIsClickable,
  onChangeCardAndRun,
}: UseBoxPlotEventsProps) {
  const handleClick = useCallback(
    (event: EChartsSeriesMouseEvent) => {
      if (!isBoxPlotSeriesEvent(event)) {
        return;
      }

      const clickData = getBoxPlotClickData(chartModel, settings, event);

      if (clickData && !visualizationIsClickable(clickData)) {
        handleOpenQuestion(clickData.cardId, rawSeries, onChangeCardAndRun);
      }

      onVisualizationClick(clickData);
    },
    [
      chartModel,
      rawSeries,
      settings,
      onVisualizationClick,
      visualizationIsClickable,
      onChangeCardAndRun,
    ],
  );

  const eventHandlers: EChartsEventHandler[] = useMemo(
    () => [
      {
        eventName: "click",
        handler: handleClick,
      },
    ],
    [handleClick],
  );

  return { eventHandlers };
}
