import { canCollectionCardBeUsed } from "metabase/common/components/Pickers/utils";
import { isNullOrUndefined } from "metabase/lib/types";
import * as Lib from "metabase-lib";
import { getSchemaName } from "metabase-lib/v1/metadata/utils/schema";
import type {
  CollectionItem,
  CollectionItemModel,
  DatabaseId,
} from "metabase-types/api";

import type { OmniPickerItem } from "../EntityPicker";

import {
  type DataPickerValue,
  isQuestionItem,
  isSchemaItem,
  isTableItem,
} from "./types";

export const getDataPickerValue = (
  query: Lib.Query,
  stageIndex: number,
  joinable: Lib.Joinable,
): DataPickerValue & { db_id?: DatabaseId } | undefined => {
  const pickerInfo = Lib.pickerInfo(query, joinable);
  const displayInfo = Lib.displayInfo(query, stageIndex, joinable);

  if (!pickerInfo) {
    return undefined;
  }

  if (pickerInfo.cardId != null) {
    return {
      id: pickerInfo.cardId,
      name: displayInfo.displayName,
      model: displayInfo.isModel
        ? "dataset"
        : displayInfo.isMetric
          ? "metric"
          : "card",
      database_id: pickerInfo.databaseId,
    };
  }

  return {
    id: pickerInfo.tableId,
    name: displayInfo.displayName,
    model: "table",
    database_id: pickerInfo.databaseId,
    db_id: pickerInfo.databaseId, // for compatibility with MiniPicker for now
    schema: getSchemaName(displayInfo.schema),
  };
};

export const createShouldShowItem = (
  models: DataPickerValue["model"][],
  databaseId?: DatabaseId,
) => {
  return (
    item: OmniPickerItem,
  ) => {
    if (item.model === "collection") {
      if (item.id === "root") {
        return true;
      }

      const below = item.below ?? [];
      const here = item.here ?? [];
      const contents = [...below, ...here];
      const hasCards = models.some((model: DataPickerValue["model"]) =>
        contents.includes(model as CollectionItemModel),
      );

      return hasCards;
    }

    if (!isNullOrUndefined(databaseId) && item.model === "database") {
      return item.id === databaseId;
    }

    if (isTableItem(item)) {
      console.log({ item, databaseId })
      return isNullOrUndefined(databaseId) || item.database_id === databaseId;
    }

    if (isSchemaItem(item)) {
      return isNullOrUndefined(databaseId) || item.database_id === databaseId;
    }

    const hasNoDb =
      isNullOrUndefined(databaseId) ||
      !hasDatabaseId(item) ||
      isNullOrUndefined(item.database_id);

    if (isQuestionItem(item)) {
      return (
        canCollectionCardBeUsed(item) &&
        (hasNoDb || item.database_id === databaseId)
      );
    }

    if (hasNoDb && models.includes(item.model)) {
      return true;
    }

    return item.database_id === databaseId;
  };
};

const hasDatabaseId = (
  value: OmniPickerItem,
): value is Pick<CollectionItem, "database_id"> => {
  return typeof value === "object" && value != null && "database_id" in value;
};
