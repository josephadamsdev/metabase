import { useCallback, useState } from "react";
import { t } from "ttag";

import type { RecentItem } from "metabase-types/api";

// import type { EntityPickerTab } from "../../../EntityPicker";
import {
  EntityPickerModal,
  OmniPickerItem,
  // defaultOptions as defaultEntityPickerOptions,
} from "../../../EntityPicker";
import { useLogRecentItem } from "../../../EntityPicker/hooks/use-log-recent-item";
import type {
  QuestionPickerItem,
  QuestionPickerModel,
  QuestionPickerOptions,
  QuestionPickerStatePath,
  QuestionPickerValue,
  QuestionPickerValueItem,
} from "../types";

import {
  QuestionPicker,
  // defaultOptions as defaultQuestionPickerOptions,
} from "./QuestionPicker";

interface QuestionPickerModalProps {
  title?: string;
  onChange: (item: QuestionPickerValueItem) => void;
  onClose: () => void;
  options?: QuestionPickerOptions;
  value?: QuestionPickerValue;
  models?: QuestionPickerModel[];
  recentFilter?: (items: RecentItem[]) => RecentItem[];
  shouldDisableItem?: (
    item: OmniPickerItem,
    models?: QuestionPickerModel[],
  ) => boolean;
}

const canSelectItem = (
  item: QuestionPickerItem | null,
): item is QuestionPickerValueItem => {
  return (
    item != null &&
    (item.model === "card" ||
      item.model === "dataset" ||
      item.model === "metric")
  );
};

const defaultOptions: QuestionPickerOptions = {
  // ...defaultEntityPickerOptions,
  // ...defaultQuestionPickerOptions,
};

export const QuestionPickerModal = ({
  title = t`Choose a question or model`,
  onChange,
  onClose,
  value = { model: "collection", id: "root" },
  options = defaultOptions,
  models = ["card", "dataset"],
  recentFilter,
  shouldDisableItem,
}: QuestionPickerModalProps) => {
  options = { ...defaultOptions, ...options };

  const { tryLogRecentItem } = useLogRecentItem();

  const handleOnChange = useCallback(
    (item: QuestionPickerValueItem) => {
      onChange(item);
      tryLogRecentItem(item);
    },
    [onChange, tryLogRecentItem],
  );

  const handleItemSelect = useCallback(
    (item: QuestionPickerItem) => {
      if (canSelectItem(item)) {
        handleOnChange(item);
      }
    },
    [handleOnChange, options],
  );

  return (
    <EntityPickerModal
      title={title}
      onChange={handleItemSelect}
      value={value}
      onClose={onClose}
      models={models}
      options={options}
      searchParams={
        options.showRootCollection === false
        ? { filter_items_in_personal_collection: "only" }
        : options.showPersonalCollections === false
            ? { filter_items_in_personal_collection: "exclude" }
            : undefined
          }
      isSelectableItem={canSelectItem}
      isDisabledItem={shouldDisableItem}
    />
  );
};
