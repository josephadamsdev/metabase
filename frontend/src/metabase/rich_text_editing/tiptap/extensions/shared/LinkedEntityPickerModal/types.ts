import { OmniPickerItem } from "metabase/common/components/EntityPicker";

// can't link to schema
export type DocumentLinkedEntityPickerItemValue =
  OmniPickerItem & {
    model: Omit<OmniPickerItem["model"], "schema">;
  };
