export interface AnkiPushSummary {
  added: number;
  skippedDuplicates: number;
  failed: number;
  errors: string[];
  deckName: string;
}
