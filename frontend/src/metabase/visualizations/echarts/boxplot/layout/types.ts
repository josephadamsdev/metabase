import type { LabelLayoutMode } from "../utils";

export type BoxPlotLabelOverflow = {
  top: number;
  bottom: number;
};

export type BoxPlotLayoutModel = {
  innerWidth: number;
  innerHeight: number;
  categoryCount: number;
  categoryWidth: number;
  labelLayoutMode: LabelLayoutMode;
  boxWidth: number;
  boxHalfWidth: number;
  symbolSize: number;
  meanSymbolSize: number;
  labelOffset: number;
  labelOverflow: BoxPlotLabelOverflow;
};
