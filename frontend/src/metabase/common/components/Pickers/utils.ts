import { t } from "ttag";

import { PERSONAL_COLLECTIONS } from "metabase/entities/collections/constants";
import type { EntityType } from "metabase/entities/containers/rtk-query/types/entities";
import { isNullOrUndefined } from "metabase/lib/types";
import { PLUGIN_TENANTS } from "metabase/plugins";
import type {
  CollectionId,
  CollectionItem,
  CollectionNamespace,
} from "metabase-types/api";

import type { OmniPickerCollectionItem, OmniPickerItem } from "./EntityPicker";

export const getNamespaceForItem = (
  item: Pick<OmniPickerItem, "id" | "namespace"> | null | undefined,
): CollectionNamespace | undefined => {
  if (!item) {
    return undefined;
  }

  const tenantNamespace = PLUGIN_TENANTS.getNamespaceForTenantId(item.id);
  if (tenantNamespace) {
    return tenantNamespace as CollectionNamespace;
  }

  return item.namespace;
};

export const isNamespaceRoot = (item: OmniPickerItem): boolean => {
  return PLUGIN_TENANTS.isTenantCollectionId(item.id);
};

export const shouldDisableItemForSavingModel = (
  item: OmniPickerItem,
  savingModel?: EntityType,
): boolean => {
  if (savingModel === "collection") {
    return false;
  }

  return isNamespaceRoot(item);
};

export const getDisabledReasonForSavingModel = (
  item: OmniPickerItem,
  savingModel?: EntityType,
): string | undefined => {
  if (!shouldDisableItemForSavingModel(item, savingModel)) {
    return undefined;
  }

  if (PLUGIN_TENANTS.isTenantCollectionId(item.id)) {
    const tenantReason = PLUGIN_TENANTS.getTenantRootDisabledReason();
    if (tenantReason) {
      return tenantReason;
    }
  }

  return t`Items cannot be saved to this collection.`;
};

export const canCollectionCardBeUsed = (
  item: CollectionItem | OmniPickerItem,
): boolean => {
  if (item.model === "card") {
    return "can_run_adhoc_query" in item ? !!item.can_run_adhoc_query : true;
  }

  return true;
};

/**
 * Returns true if the item is the collection itself or a descendant of it.
 * Used to prevent circular references when moving or editing collections.
 */
export function isItemInCollectionOrItsDescendants(
  item: Pick<OmniPickerCollectionItem, "id" | "effective_location" | "location">,
  collectionId: CollectionId | undefined,
): boolean {
  if (collectionId === undefined) {
    return false;
  }

  const location = item.effective_location ?? item.location;
  return (
    item.id === collectionId ||
    location?.split("/").includes(String(collectionId)) === true
  );
}
