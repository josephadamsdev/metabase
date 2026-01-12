import { useCallback } from "react";

import { useLogRecentItemMutation } from "metabase/api";
import { isLoggableActivityModel } from "metabase-types/api";

import type { OmniPickerItem } from "metabase/common/components/EntityPicker";
import type { DataPickerValueItem } from "../../Pickers/DataPicker";
import type { MiniPickerPickableItem } from "../../Pickers/MiniPicker/types";

export const useLogRecentItem = () => {
  const [logRecentItem] = useLogRecentItemMutation();

  const tryLogRecentItem = useCallback(
    (
      item: OmniPickerItem,
    ) => {
      if (isLoggableActivityModel(item)) {
        logRecentItem({
          model_id: item.id,
          model: item.model,
        });
      }
    },
    [logRecentItem],
  );

  return {
    tryLogRecentItem,
  };
};
