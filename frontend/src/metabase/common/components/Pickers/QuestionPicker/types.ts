import type {
  CardId,
} from "metabase-types/api";

import { OmniPickerItem } from "../../EntityPicker";

export type QuestionPickerModel =
  | Extract<
      OmniPickerItem["model"],
      "card" | "dataset" | "metric" | "collection" | "dashboard"
    >
  | "table";
export type QuestionPickerValueModel = Extract<
  OmniPickerItem["model"],
  "card" | "dataset" | "metric"
>;

export type QuestionPickerValueItem = OmniPickerItem & {
  id: CardId;
  model: QuestionPickerValueModel;
};

export type QuestionPickerValue = Pick<OmniPickerItem, "id" | "model">;

