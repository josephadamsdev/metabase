import { useMemo } from "react";
import { t } from "ttag";

import {
  skipToken,
  useGetCollectionQuery,
  useListCollectionItemsQuery,
  useListDatabasesQuery,
} from "metabase/api";
import { useGetPersonalCollection, useSetting } from "metabase/common/hooks";
import { PERSONAL_COLLECTIONS } from "metabase/entities/collections/constants";
import { useSelector } from "metabase/lib/redux";
import { PLUGIN_DATA_STUDIO, PLUGIN_TENANTS } from "metabase/plugins";
import { getUser, getUserIsAdmin } from "metabase/selectors/user";

import { useOmniPickerContext } from "../context";
import type { OmniPickerItem } from "../types";
import { getValidCollectionItemModels } from "../utils";

const personalCollectionsRoot: OmniPickerItem = {
  ...PERSONAL_COLLECTIONS,
  can_write: false,
  model: "collection",
  location: "/",
  here: ["collection"],
  below: ["collection"],
};

const getTenantSpecificCollectionsRoot = (): OmniPickerItem | null => {
  const base = PLUGIN_TENANTS.TENANT_SPECIFIC_COLLECTIONS;
  if (!base) {
    return null;
  }
  return {
    ...base,
    can_write: false,
    model: "collection",
    location: "/",
    here: ["collection", "card", "dashboard"],
    below: ["collection"],
  };
};

/**
 * This will generate a list of the top level items for the entity picker
 */
export const useRootItems = () => {
  const { options, models, searchQuery, namespaces } = useOmniPickerContext();
  const isAdmin = useSelector(getUserIsAdmin);

  const { data: databaseData, isLoading: isLoadingDatabases } =
    useListDatabasesQuery(undefined, { skip: !options.hasDatabases });
  const databases = databaseData?.data ?? [];
  const tenantsEnabled = useSetting("use-tenants");
  const currentUser = useSelector(getUser);

  const { data: personalCollection, isLoading: isLoadingPersonalCollection } =
    useGetPersonalCollection();

  const { data: libraryCollection } =
    PLUGIN_DATA_STUDIO.useGetLibraryCollection({
      skip: !options.hasLibrary,
    });

  const {
    data: personalCollectionItems,
    isLoading: isLoadingPersonalCollectionItems,
  } = useListCollectionItemsQuery(
    personalCollection
      ? {
          id: personalCollection.id,
          models: ["collection", "dashboard"],
          limit: 0, // we only want total number of items
        }
      : skipToken,
  );
  const totalPersonalCollectionItems = personalCollectionItems?.total ?? 0;

  const {
    data: rootCollection,
    isLoading: isLoadingRootCollection,
    error: rootCollectionError,
  } = useGetCollectionQuery({ id: "root" });

  const items = useMemo(() => {
    const collectionItems: OmniPickerItem[] = [];
    const validCollectionModels = getValidCollectionItemModels(models);

    if (searchQuery) {
      collectionItems.push({
        id: "search-results",
        can_write: false,
        model: "collection",
        name: t`Search results for "${searchQuery}"`,
        below: validCollectionModels,
      });
    }

    if (
      options.hasLibrary &&
      libraryCollection &&
      namespaces.includes(null)
    ) {
      collectionItems.push({
        ...libraryCollection,
        model: "collection",
        can_write: false,
        location: "/",
        collection: undefined,
      });
    }

    if (options.hasRecents) {
      collectionItems.push({
        id: "recents",
        name: t`Recent items`,
        model: "collection",
        can_write: false,
        location: "/",
        here: validCollectionModels,
      });
    }

    if (options.hasDatabases && databases.length > 0) {
      collectionItems.push({
        id: "databases",
        name: t`Databases`,
        model: "collection",
        can_write: false,
        location: "/",
        here: ["collection"],
        below: ["table"],
      });
    }

    if (namespaces.includes("snippets")) {
      collectionItems.push({
        ...rootCollection,
        id: "root",
        model: "collection",
        here: ["collection"],
        location: "/",
        below: validCollectionModels,
        namespace: "snippets",
        name: t`SQL snippets`
      });
    }

    if (namespaces.includes("transforms")) {
      collectionItems.push({
        ...rootCollection,
        id:  'root',
        model: "collection",
        here: ["collection"],
        location: "/",
        below: validCollectionModels,
        namespace: "transforms",
        name: t`Transforms`
      });
    }

    if (options?.hasRootCollection && namespaces.includes(null)) {
      if (rootCollection && !rootCollectionError) {
        collectionItems.push({
          ...rootCollection,
          id: 'root',
          model: "collection",
          here: ["collection"],
          location: "/",
          namespace: null,
          below: validCollectionModels,
        });
      } else if (rootCollectionError) {
        collectionItems.push({
          id: 'root',
          name: t`Collections`,
          here: ["collection"],
          can_write: false,
          model: "collection",
          namespace: null,
          location: "/",
        });
      }
    }

    // FIXME: we should handle this at a higher level by setting the correct namespaces
    // Only show tenant collections if NOT restricted to a different namespace
    // When restrictToNamespace is "default", we exclude tenant collections
    // const shouldShowTenantCollections =
    //   tenantsEnabled &&
    //   currentUser &&
    //   options?.restrictToNamespace !== "default";

    if (namespaces.includes(PLUGIN_TENANTS.SHARED_TENANT_NAMESPACE)) {
      collectionItems.push({
        name: t`Shared collections`,
        id: "tenant",
        namespace: PLUGIN_TENANTS.SHARED_TENANT_NAMESPACE,
        here: ["collection", "card", "dashboard"],
        can_write: true,
        model: "collection",
        location: "/",
      });
    }

    if (namespaces.includes(PLUGIN_TENANTS.TENANT_SPECIFIC_NAMESPACE)) {
      const userTenantCollectionId = currentUser?.tenant_collection_id;

      if (userTenantCollectionId && tenantsEnabled) { // show user's tenant collection
        collectionItems.push({
          name: t`Our data`,
          id: userTenantCollectionId,
          here: ["collection", "card", "dashboard"],
          can_write: true,
          namespace: null,
          model: "collection",
          location: "/",
          type: "tenant-specific-root-collection",
        });
      }
      const tenantSpecificRoot = getTenantSpecificCollectionsRoot();
      if (tenantSpecificRoot && isAdmin) { // show all tenant collections to admins
        collectionItems.push(tenantSpecificRoot);
      }
    }

    if (
      options?.hasPersonalCollections &&
      namespaces.includes(null) &&
      currentUser &&
      !!personalCollection
    ) {
      collectionItems.push({
        ...personalCollection,
        namespace: null,
        here: totalPersonalCollectionItems ? ["collection"] : [],
        below: totalPersonalCollectionItems ? validCollectionModels : [],
        model: "collection",
        can_write: true,
      });

      if (isAdmin) {
        collectionItems.push({
          ...personalCollectionsRoot,
          namespace: null,
          here: ["collection"],
          below: validCollectionModels,
          location: "/",
        });
      }
    }

    return collectionItems;
  }, [
    searchQuery,
    personalCollection,
    rootCollection,
    isAdmin,
    options,
    databases.length,
    rootCollectionError,
    totalPersonalCollectionItems,
    libraryCollection,
    namespaces,
    models,
    tenantsEnabled,
    currentUser,
  ]);

  const isLoading =
    isLoadingDatabases ||
    isLoadingRootCollection ||
    isLoadingPersonalCollection ||
    isLoadingPersonalCollectionItems;

  return { items, isLoading };
};
