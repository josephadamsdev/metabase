import { useMemo } from "react";

import { useListRecentsQuery } from "metabase/api";
import { useOmniPickerContext } from "metabase/common/components/EntityPicker/context";
import type { RecentItem } from "metabase-types/api";

import type { OmniPickerItem } from "../..";

import { SearchResults } from "./SearchResults";

const MAX_RECENTS = 10;

const makeIntoPickerItem = (item: RecentItem): OmniPickerItem => {
  if (item.model !== "table") {
    return {
      ...item,
      collection: {
        ...item.parent_collection,
        id: item.parent_collection?.id ?? 'root',
      },
    };
  }
  return {
    ...item,
    database_name: item.database.name,
    db_id: item.database.id,
    schema: item.table_schema,
  };
}

export const RecentsItemList = () => {
  const { isHiddenItem, isDisabledItem } = useOmniPickerContext();

  const { data: results, error, isLoading } = useListRecentsQuery();

  const filteredResults = useMemo(() => {
    return results?.map(makeIntoPickerItem)
      .filter(
        // don't show something you can't pick at all
        (item) => !isHiddenItem(item) && !isDisabledItem(item)
      )
      .slice(0, MAX_RECENTS) ?? [];
  }, [results, isHiddenItem, isDisabledItem]);

  return (
    <SearchResults
      searchResults={filteredResults}
      isLoading={isLoading}
      error={error}
      mode="recents"
    />
  );
};
