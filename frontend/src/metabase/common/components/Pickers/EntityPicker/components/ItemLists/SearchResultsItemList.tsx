import { useMemo } from "react";
import { pick } from "underscore";

import { skipToken, useSearchQuery } from "metabase/api";
import { type CollectionId, SEARCH_MODELS, type SchemaName, type SearchModel, type SearchRequest, type SearchResult } from "metabase-types/api";

import { useOmniPickerContext } from "../../context";
import type { OmniPickerItem } from "../../types";

import { SearchResults } from "./SearchResults";

const makeIntoPickerItem = (item: SearchResult): OmniPickerItem => {
  if (item.model === "table") {
    return {
      ...pick(item, ["id", "name", "collection", "database_id"]),
      model: "table",
      database_name: item.database_name ?? undefined,
      schema: item.table_schema as SchemaName,
    };
  }

  return {
    ...item,
    type: "type" in item ? item.type : item.collection_type,
  } as OmniPickerItem;
};

const useApiSearch = ({
  searchQuery, searchScope, models, searchParams
}:{
  searchScope?: 'databases' | CollectionId;
  models: OmniPickerItem["model"][];
  searchQuery?: string;
  searchParams?: Partial<SearchRequest>;
}) => {
  const { searchCollection, searchModels } = useMemo(() => {
    if (searchScope === "databases") {
      // if we're searching the databases scope, only search for tables
      return {
        searchCollection: undefined,
        searchModels: ["table" as const],
      };
    }
    return {
      searchCollection: searchScope || undefined,
      searchModels: models.filter(model => SEARCH_MODELS.includes(model as SearchModel)) as SearchModel[],
    };
  }, [searchScope, models]);

  const apiQuery: SearchRequest = useMemo(() => ({
    q: searchQuery || "",
    collection: searchCollection,
    models: searchModels,
    limit: 50,
    calculate_available_models: true,
    ...(searchParams || {}),
  }), [searchQuery, searchCollection, searchModels]);

  return useSearchQuery(apiQuery?.q?.length ? apiQuery : skipToken);
};

export const SearchResultsItemList = () => {
  const { models, searchQuery, isHiddenItem, isDisabledItem, searchScope, searchParams } =
    useOmniPickerContext();

  const {
    data: results,
    error,
    isLoading,
  } = useApiSearch({
    models,
    searchQuery,
    searchScope,
    searchParams,
  });

  const filteredResults = useMemo(() => results?.data?.map(makeIntoPickerItem)
  .filter(
    // don't show something you can't pick at all
    (item) => !isHiddenItem(item) || !isDisabledItem(item)
  ) || [], [results, isHiddenItem, isDisabledItem]);

  return (
    <SearchResults
      searchResults={filteredResults}
      isLoading={isLoading}
      error={error}
      mode="search"
    />
  );
};
