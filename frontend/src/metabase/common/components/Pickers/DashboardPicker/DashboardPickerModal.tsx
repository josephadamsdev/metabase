import { t } from "ttag";

import type { RecentItem, SearchResult } from "metabase-types/api";

import {
  EntityPickerModal,
} from "../../EntityPicker";

import { EntityPickerOptions, OmniPickerItem } from "../../EntityPicker";

export interface DashboardPickerModalProps {
  title?: string;
  onChange: (item: OmniPickerItem) => void;
  onClose: () => void;
  options?: EntityPickerOptions;
  value?: Pick<OmniPickerItem, "model" | "id">;
  searchFilter?: (searchResults: SearchResult[]) => SearchResult[];
  recentFilter?: (recents: RecentItem[]) => RecentItem[];
  shouldDisableItem?: (
    item: OmniPickerItem,
    isReadOnlyCollection?: boolean,
  ) => boolean;
  canSelectCollection?: boolean;
}

export const DashboardPickerModal = ({
  title = t`Choose a dashboard`,
  onChange,
  onClose,
  value = { model: "collection", id: "root" },
  options = {},
}: DashboardPickerModalProps) => {


  return (
    <EntityPickerModal
      title={title}
      onChange={onChange}
      models={["dashboard"]}
      onClose={onClose}
      value={value}
      options={options}
      searchParams={
        options.hasRootCollection === false
          ? { filter_items_in_personal_collection: "only" }
          : options.hasPersonalCollections === false
            ? { filter_items_in_personal_collection: "exclude" }
            : undefined
      }
    />
  );
};
