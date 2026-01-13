import type { OmniPickerItem } from "metabase/common/components/Pickers/EntityPicker/types";

export type EntryPickerItem = OmniPickerItem & {
  model: "question" | "model" | "metric" | "table" | "transform" ;
}

export type EntryPickerItemId = EntryPickerItem["id"];

export type EntryPickerItemModel = EntryPickerItem["model"];
