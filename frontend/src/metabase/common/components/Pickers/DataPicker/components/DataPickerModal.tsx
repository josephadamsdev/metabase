import { useCallback, useMemo, useState } from "react";
import { c } from "ttag";

import { useSetting } from "metabase/common/hooks";
import { Button, Checkbox, Icon, Popover } from "metabase/ui";
import { getQuestionVirtualTableId } from "metabase-lib/v1/metadata/utils/saved-questions";
import type {
  DatabaseId,
  RecentContexts,
  RecentItem,
  TableId,
} from "metabase-types/api";

import { EntityPickerModal, EntityPickerOptions, OmniPickerItem } from "../../../EntityPicker";
import { useLogRecentItem } from "../../../EntityPicker/hooks/use-log-recent-item";
import type { CollectionPickerItem } from "../../CollectionPicker";
import {
  type QuestionPickerModel,
} from "../../QuestionPicker";
import type {
  DataPickerItem,
  DataPickerModalOptions,
  DataPickerValue,
} from "../types";
import {
  createShouldShowItem,
  isValueItem,
} from "../utils";
import { EntityPickerModalOptions } from "metabase/common/components/EntityPicker/components/EntityPickerModal/EntityPickerModal";

interface Props {
  /**
   * Limit selection to a particular database
   */
  databaseId?: DatabaseId;
  title: string;
  value: DataPickerValue | undefined;
  models?: DataPickerValue["model"][];
  onChange: (value: TableId) => void;
  onClose: () => void;
  shouldDisableItem?: (
    item: DataPickerItem | CollectionPickerItem | RecentItem,
  ) => boolean;
  options?: EntityPickerOptions;
}

type FilterOption = { label: string; value: QuestionPickerModel };

const QUESTION_PICKER_MODELS: QuestionPickerModel[] = [
  "card",
  "dataset",
  "metric",
  "dashboard",
  "table",
];

const RECENTS_CONTEXT: RecentContexts[] = ["selections"];

export const DataPickerModal = ({
  databaseId,
  title,
  value,
  onChange,
  onClose,
  shouldDisableItem,
  options: passedOptions,
  models: passedModels = ["card", "dataset", "metric", "table"],
}: Props) => {

  const hasNestedQueriesEnabled = useSetting("enable-nested-queries");

  const models: QuestionPickerModel[] = hasNestedQueriesEnabled
    ? passedModels
    : ["table"];

  const { tryLogRecentItem } = useLogRecentItem();

  const searchParams = useMemo(() => {
    const tableParams = databaseId ? { table_db_id: databaseId } : undefined;
    return {
      include_dashboard_questions: true,
      ...tableParams,
    };
  }, [databaseId]);

  const shouldDisable = useMemo(() => {
    const shouldShow = createShouldShowItem(models, databaseId);

    return (i: OmniPickerItem) => !shouldShow(i) || Boolean(shouldDisableItem && shouldDisableItem(i));
  }, [databaseId, models, shouldDisableItem]);

  const handleItemSelect = useCallback(
    (item: OmniPickerItem) => {
      if (!isValueItem(item)) {
        return;
      }

      const id =
        item.model === "table" ? item.id : getQuestionVirtualTableId(item.id);
      onChange(id);
      tryLogRecentItem(item);
      onClose();
    },
    [onChange, onClose, tryLogRecentItem],
  );

  return (
    <EntityPickerModal
      models={models}
      value={value}
      options={{
        hasSearch: true,
        hasRecents: true,
        hasLibrary: true,
        hasDatabases: true,
        hasRootCollection: true,
        hasConfirmButtons: false,
        hasPersonalCollection: true,
        hasPersonalCollections: true,
        ...passedOptions,
      }}
      recentsContext={RECENTS_CONTEXT}
      searchParams={searchParams}
      title={title}
      onClose={onClose}
      onChange={handleItemSelect}
      isDisabledItem={shouldDisable}
    />
  );
};
