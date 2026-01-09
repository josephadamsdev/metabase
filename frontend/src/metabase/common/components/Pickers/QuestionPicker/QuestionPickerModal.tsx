import { useCallback } from "react";
import { t } from "ttag";

import type { RecentItem } from "metabase-types/api";

import {
  EntityPickerModal,
  EntityPickerOptions,
  OmniPickerItem,
} from "../../EntityPicker";
import type {
  QuestionPickerModel,
  QuestionPickerValue,
  QuestionPickerValueItem,
} from "./types";

interface QuestionPickerModalProps {
  title?: string;
  onChange: (item: QuestionPickerValueItem) => void;
  onClose: () => void;
  options?: EntityPickerOptions;
  value?: QuestionPickerValue;
  models?: QuestionPickerModel[];
  recentFilter?: (items: RecentItem[]) => RecentItem[];
  shouldDisableItem?: (
    item: OmniPickerItem,
    models?: QuestionPickerModel[],
  ) => boolean;
}

const canSelectItem = (
  item: OmniPickerItem | null,
): item is QuestionPickerValueItem => {
  return (
    item != null &&
    (item.model === "card" ||
      item.model === "dataset" ||
      item.model === "metric")
  );
};

export const QuestionPickerModal = ({
  title = t`Choose a question or model`,
  onChange,
  onClose,
  value = { model: "collection", id: "root" },
  options = {},
  models = ["card", "dataset"],
  shouldDisableItem,
}: QuestionPickerModalProps) => {
  const handleChange = useCallback(
    (item: OmniPickerItem) => {
      if (canSelectItem(item)) {
        onChange(item);
      }
    },
    [onChange],
  );

  return (
    <EntityPickerModal
      title={title}
      onChange={handleChange}
      value={value}
      onClose={onClose}
      models={models}
      options={options}
      searchParams={
        options.hasRootCollection === false
        ? { filter_items_in_personal_collection: "only" }
        : options.hasPersonalCollections === false
            ? { filter_items_in_personal_collection: "exclude" }
            : undefined
          }
      isSelectableItem={canSelectItem}
      isDisabledItem={shouldDisableItem}
    />
  );
};
