import { t } from "ttag";

import { EntityPickerModal, type OmniPickerItem, type OmniPickerTableItem } from "metabase/common/components/Pickers";
import { useMetadataToasts } from "metabase/metadata/hooks/useMetadataToasts";
import { usePublishTablesMutation } from "metabase-enterprise/api/table";
import { trackDataStudioTablePublished } from "metabase-enterprise/data-studio/analytics";

interface PublishTableModalProps {
  opened: boolean;
  onClose: () => void;
  onPublished: (table: OmniPickerTableItem) => void;
}

const isTableItem = (item?: OmniPickerItem): item is OmniPickerTableItem =>
  !!item && item.model === "table";

export function PublishTableModal({
  opened,
  onClose,
  onPublished,
}: PublishTableModalProps) {
  const { sendSuccessToast } = useMetadataToasts();
  const [publishTables] = usePublishTablesMutation();

  const onConfirm = async (item: OmniPickerItem) => {
    if (!isTableItem(item)) {
      return;
    }
    await publishTables({ table_ids: [item.id] }).unwrap(); // unwrap() allows EntityPicker's error handling to take over
    onClose();
    sendSuccessToast(t`Published`);
    trackDataStudioTablePublished(item.id);
    onPublished(item);
  };

  if (!opened) {
    return null;
  }

  return (
    <EntityPickerModal
      title={t`Select a table to publish`}
      models={["table"]}
      options={{
        hasRecents: false,
        hasConfirmButtons: true,
        confirmButtonText: t`Publish`,
      }}
      onChange={onConfirm}
      onClose={onClose}
    />
  );
}
