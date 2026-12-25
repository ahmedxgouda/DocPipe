import { useCallback, useEffect, useState } from "react";
import { checkAnkiConnection, createAnkiDeck, getAnkiMetadata } from "@/lib/tauri-api";
import type { AnkiMetadata } from "@/interfaces/anki-metadata";
import type { AnkiStatus } from "@/interfaces/anki-status";

const INITIAL_ANKI_STATUS: AnkiStatus = {
  connected: false,
  version: null,
  deckCount: 0,
  error: null,
};

const INITIAL_ANKI_META: AnkiMetadata = {
  decks: ["Default", "Arabic::Grammar", "Study::Notes"],
  models: ["Basic", "Basic (and reversed card)", "Cloze"],
  modelFields: {
    Basic: ["Front", "Back"],
    "Basic (and reversed card)": ["Front", "Back"],
    Cloze: ["Text", "Back Extra"],
  },
};

export function useAnkiConnection(ankiUrl: string) {
  const [ankiStatus, setAnkiStatus] = useState<AnkiStatus>(INITIAL_ANKI_STATUS);
  const [ankiMeta, setAnkiMeta] = useState<AnkiMetadata>(INITIAL_ANKI_META);

  const refreshAnki = useCallback(async () => {
    const status = await checkAnkiConnection(ankiUrl);
    setAnkiStatus(status);
    if (status.connected) {
      try {
        const meta = await getAnkiMetadata(ankiUrl);
        setAnkiMeta(meta);
      } catch {
        // keep cached metadata
      }
    }
  }, [ankiUrl]);

  useEffect(() => {
    const initialTimer = setTimeout(() => {
      void refreshAnki();
    }, 0);
    const interval = setInterval(() => {
      void refreshAnki();
    }, 15000);
    return () => {
      clearTimeout(initialTimer);
      clearInterval(interval);
    };
  }, [refreshAnki]);

  const createDeck = useCallback(
    async (name: string) => {
      if (ankiStatus.connected) {
        await createAnkiDeck(name, ankiUrl);
      }
      setAnkiMeta((prev) => ({
        ...prev,
        decks: Array.from(new Set([...prev.decks, name])).sort(),
      }));
    },
    [ankiStatus.connected, ankiUrl]
  );

  return {
    ankiStatus,
    ankiMeta,
    refreshAnki,
    createDeck,
  };
}
