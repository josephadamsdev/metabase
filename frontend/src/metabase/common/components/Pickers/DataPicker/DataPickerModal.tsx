import { useCallback, useMemo } from "react";

import { useSetting } from "metabase/common/hooks";
import { getQuestionVirtualTableId } from "metabase-lib/v1/metadata/utils/saved-questions";
import type {
  DatabaseId,
  RecentContexts,
  TableId,
} from "metabase-types/api";

import type { EntityPickerOptions, OmniPickerItem } from "../EntityPicker";
import { EntityPickerModal } from "../EntityPicker";

import type {
  DataPickerValue
} from "./types";
import {
  isDataPickerValue
} from "./types";
import {
  createShouldShowItem,
} from "./utils";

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
    item: OmniPickerItem,
  ) => boolean;
  options?: EntityPickerOptions;
}

const QUESTION_PICKER_MODELS: DataPickerValue["model"][] = [
  "card",
  "dataset",
  "metric",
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
  models: passedModels = QUESTION_PICKER_MODELS,
}: Props) => {

  const hasNestedQueriesEnabled = useSetting("enable-nested-queries");

  const models: DataPickerValue["model"][] = useMemo(
    () => hasNestedQueriesEnabled
      ? passedModels
      : ["table"]
    , [hasNestedQueriesEnabled, passedModels]
  );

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
      if (!isDataPickerValue(item)) {
        return;
      }

      const id = item.model === "table"
        ? item.id
        : getQuestionVirtualTableId(item.id);
      onChange(id);
      onClose();
    },
    [onChange, onClose],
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
