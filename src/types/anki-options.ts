import type { FieldMapping } from "./field-mapping";

export interface AnkiOptions {
  deckName: string;
  modelName: string;
  fieldMapping: FieldMapping;
  tags: string[];
  allowDuplicate: boolean;
  embedDedupeMarker: boolean;
}
