export interface AnkiStatus {
  connected: boolean;
  version: number | null;
  deckCount: number;
  error: string | null;
}
