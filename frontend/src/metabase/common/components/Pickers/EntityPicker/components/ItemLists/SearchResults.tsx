import { useMemo } from "react";
import { t } from "ttag";
import _ from "underscore";

import { Ellipsified } from "metabase/common/components/Ellipsified";
import EmptyState from "metabase/common/components/EmptyState";
import { LoadingAndErrorWrapper } from "metabase/common/components/LoadingAndErrorWrapper";
import { VirtualizedList } from "metabase/common/components/VirtualizedList";
import { NoObjectError } from "metabase/common/components/errors/NoObjectError";
import { getIcon } from "metabase/lib/icon";
import { PLUGIN_DATA_STUDIO, PLUGIN_MODERATION } from "metabase/plugins";
// import { trackSearchClick } from "metabase/search/analytics";
import {
  Box,
  Flex,
  Icon,
  NavLink,
  SegmentedControl,
  Stack,
  Text,
} from "metabase/ui";

import type { OmniPickerCollectionItem, OmniPickerItem, OmniPickerTableItem } from "../..";
import { useOmniPickerContext } from "../../context";
import { getEntityPickerIcon, isSelectedItem } from "../../utils";

export const SearchResults = ({
  searchResults,
  isLoading,
  error,
  mode,
}: {
  searchResults: OmniPickerItem[];
  isLoading?: boolean;
  error?: unknown;
  mode: "search" | "recents";
}) => {
  const { path, setPath, isDisabledItem, isSelectableItem, options, onChange } =
    useOmniPickerContext();
  const selectedItem = path?.[path.length - 1];

  if (isLoading || error) {
    return (
      <Box h="100%" w="40rem">
        <LoadingAndErrorWrapper loading={isLoading} error={error} />;
      </Box>
    );
  }

  return (
    <Box h="100%" w="40rem">
      {searchResults.length > 0 ? (
        <Stack h="100%" gap={0}>
          {mode === "search" && <SearchScopeSelector />}
          <VirtualizedList
            Wrapper={({ children, ...props }) => (
              <Box py="md" {...props}>
                {children}
              </Box>
            )}
            estimatedItemSize={66}
          >
            {searchResults?.map((item) => {
              const isSelected = isSelectedItem(item, selectedItem);
              const isSelectable = isSelectableItem(item);

              return (
                <Box key={`${item.model}-${item.id}`} pb="xs" px="sm">
                  <NavLink
                    w={"auto"}
                    disabled={isDisabledItem(item) || !isSelectable}
                    rightSection={
                      <LocationInfo item={item} isSelected={isSelected} />
                    }
                    mb={0}
                    label={
                      <Flex align="center">
                        <Ellipsified maw="21rem">{item.name} </Ellipsified>
                        <PLUGIN_MODERATION.ModerationStatusIcon
                          status={
                            "moderated_status" in item && item.moderated_status
                          }
                          filled
                          size={14}
                          ml="0.5rem"
                        />
                      </Flex>
                    }
                    active={isSelected}
                    leftSection={
                      <Icon
                        {...getEntityPickerIcon(item, { isSelected })}
                        size={16}
                      />
                    }
                    onClick={(e: React.MouseEvent) => {
                      e.preventDefault(); // prevent form submission
                      e.stopPropagation(); // prevent parent onClick
                      // trackSearchClick({
                      //   itemType: "item",
                      //   position: index,
                      //   context: "entity-picker",
                      //   searchEngine: searchEngine || "unknown",
                      //   entityModel: item.model,
                      //   entityId: typeof item.id === "number" ? item.id : null,
                      //   searchTerm,
                      // });
                      if (isSelectable) {
                        setPath((prevPath) => [
                          ...prevPath.slice(0, 1),
                          item,
                        ]);

                        if (!options?.hasConfirmButtons) {
                          onChange(item);
                        }
                      }
                    }}
                    variant="default"
                  />
                </Box>
              );
            })}
          </VirtualizedList>
        </Stack>
      ) : (
        <Stack h="100%">
          { mode === "search" && <SearchScopeSelector /> }
          <EmptyState
            title={t`We didn't find anything`}
            illustrationElement={<NoObjectError mb="-1.5rem" />}
          />
        </Stack>
      )}
    </Box>
  );
};

const isTableInDb = (item: OmniPickerItem): item is OmniPickerTableItem => {
  return (
    item.model === "table" &&
    (!("collection" in item) ||(
      !!item.collection &&
      !item.collection.name
    ))
  );
};

const getItemText = (item: OmniPickerItem) => {
  const isTable = isTableInDb(item);

  if (item.model === "schema") {
    return item.id;
  }

  if (item.model === "database") {
    return '';
  }

  return isTable
    ? `${item.database_name}${item.schema ? ` (${item.schema})` : ""}`
    : (item?.collection?.name ?? t`Our analytics`);
};

const getLocationIcon = (item: OmniPickerItem) => {
  if (item.model === "table" || item.model === "schema" || item.model === "database") {
    return null;
  }

  return getIcon({
    ...item,
    model: "collection",
  });
};

const LocationInfo = ({
  item,
  isSelected,
}: {
  item: OmniPickerItem;
  isSelected: boolean;
}) => {
  const itemText = getItemText(item);

  if (!itemText) {
    return null;
  }

  const iconProps = getLocationIcon(item);

  return (
    <Flex gap="xs" align="center">
      {iconProps && <Icon {...iconProps} size={12} />}
      <Text size="sm" c={isSelected ? "text-secondary-inverse" : "text-secondary"}>
        <Ellipsified maw="12rem">{itemText}</Ellipsified>
      </Text>
    </Flex>
  );
};

function SearchScopeSelector() {
  const { previousPath, searchScope, setSearchScope } = useOmniPickerContext();

  const { data: libraryCollection } =
    PLUGIN_DATA_STUDIO.useGetLibraryCollection();

  const lastCollection = useMemo(() => {
    console.log({ previousPath });
    const lastCollectionIndex = previousPath.findLastIndex(
      (item) => item.model === "collection",
    );
    return lastCollectionIndex !== -1
      ? (previousPath[lastCollectionIndex] as OmniPickerCollectionItem)
      : null;
  }, [previousPath]);

  if (!libraryCollection && !lastCollection) {
    return null;
  }

  const isValidScope = (lastCollection: OmniPickerCollectionItem) => {
    if (libraryCollection && (lastCollection.id === libraryCollection.id)) {
      // don't show library twice
      return false;
    }

    if (typeof lastCollection.id === "number") {
      return true;
    }

    if (lastCollection.id === "root" || lastCollection.id === null) {
      // scoped search doesn't work for our analytics
      return false;
    }

    if(lastCollection.id === "databases") {
      return true;
    }

    return false;
  }

  const options = [
    { label: t`Everywhere`, value: "" },
    libraryCollection?.id
      ? { label: t`Library`, value: String(libraryCollection.id) }
      : null,
    lastCollection && isValidScope(lastCollection)
      ? { label: lastCollection.name, value: String(lastCollection.id) }
      : null,
  ].filter((i) => i !== null);

  return (
    <Flex
      justify="space-between"
      align="center"
      px="md"
      py="sm"
      bg="background-secondary"
      mb="xs"
    >
      <Text>{t`Where to search:`}</Text>
      <SegmentedControl
        value={searchScope}
        onChange={setSearchScope}
        data={options}
      />
    </Flex>
  );
}
