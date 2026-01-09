import type {
  CardId,
  Collection,
  DashboardId,
  DatabaseId,
} from "metabase-types/api";
import { OmniPickerCollectionItem, OmniPickerDatabaseItem, OmniPickerSchemaItem, OmniPickerTableItem } from "../../EntityPicker";

export type CollectionItem = {
  id: Collection["id"];
  name: Collection["name"];
  model: "collection";
};

export type QuestionItem = OmniPickerCollectionItem & {
  id: CardId;
  name: string;
  model: "card" | "dataset" | "metric";
  db_id: DatabaseId;
};

export type DashboardItem = {
  id: DashboardId;
  name: string;
  model: "dashboard";
};


export type DataPickerValue =
  | OmniPickerTableItem
  | QuestionItem;

export type DataPickerFolderItem =
  | CollectionItem
  | OmniPickerDatabaseItem
  | OmniPickerSchemaItem
  | DashboardItem;

export type DataPickerValueItem =
  | OmniPickerTableItem
  | QuestionItem;

export type DataPickerItem = DataPickerFolderItem | DataPickerValueItem;

