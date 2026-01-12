import type {
  CardId,
  CollectionId,
  CollectionType,
  DashboardId,
} from "metabase-types/api";

import type {
  OmniPickerCollectionItem,
} from "../../EntityPicker";
import { Collection } from "react-virtualized";

export type CollectionItemId = CollectionId | CardId | DashboardId;

/**
 * Returns the collection type for an item.
 * Recent items and search results use `collection_type` field,
 * while regular collection picker items use `type` field.
 */
export function getCollectionType(
  item: OmniPickerCollectionItem,
): CollectionType | null {
  if (item.model === "collection") {
    return item.type ?? null;
  }
  return null;
}

export type CollectionPickerValueItem =
  | (Omit<OmniPickerCollectionItem, "model" | "id"> & {
      id: CollectionId;
      model: "collection";
    })
  | (Omit<OmniPickerCollectionItem, "model" | "id"> & {
      id: DashboardId;
      model: "dashboard";
      collection_id: CollectionId | null;
    });
