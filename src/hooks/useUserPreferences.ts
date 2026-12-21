import { useCallback, useEffect, useMemo, useState } from "react";
import { DEFAULT_PREFERENCES, PRESET_DEFINITIONS } from "@/constants/pipeline";
import { loadUserPreferences, saveUserPreferences } from "@/lib/tauri-api";
import type { AnkiOptions } from "@/interfaces/anki-options";
import type { ImageOptions } from "@/interfaces/image-options";
import type { MarkdownOptions } from "@/interfaces/markdown-options";
import type { PipelinePreset } from "@/types/pipeline-preset";
import type { ThemeMode } from "@/types/theme-mode";
import type { UiLocale } from "@/types/ui-locale";

export function useUserPreferences() {
  const [prefsLoaded, setPrefsLoaded] = useState(false);
  const [preset, setPreset] = useState<PipelinePreset>(
    DEFAULT_PREFERENCES.lastPreset
  );
  const [themeMode, setThemeMode] = useState<ThemeMode>(
    DEFAULT_PREFERENCES.themeMode
  );
  const [uiLocale, setUiLocale] = useState<UiLocale>(
    DEFAULT_PREFERENCES.uiLocale
  );
  const [markdownOpts, setMarkdownOpts] = useState<MarkdownOptions>(
    DEFAULT_PREFERENCES.markdown
  );
  const [imageOpts, setImageOpts] = useState<ImageOptions>(
    DEFAULT_PREFERENCES.images
  );
  const [ankiOpts, setAnkiOpts] = useState<AnkiOptions>(
    DEFAULT_PREFERENCES.anki
  );
  const [ankiUrl, setAnkiUrl] = useState<string>(
    DEFAULT_PREFERENCES.ankiConnectUrl
  );

  const activeStages = useMemo(
    () => new Set(PRESET_DEFINITIONS[preset].stages),
    [preset]
  );

  const toggleTheme = useCallback(() => {
    setThemeMode((m) => (m === "dark" ? "light" : "dark"));
  }, []);

  const toggleLocale = useCallback(() => {
    setUiLocale((l) => (l === "ar" ? "en" : "ar"));
  }, []);

  // Apply Dark / Light mode class to <html>
  useEffect(() => {
    const root = document.documentElement;
    if (themeMode === "dark") {
      root.classList.add("dark");
    } else {
      root.classList.remove("dark");
    }
  }, [themeMode]);

  // Apply Arabic RTL / English LTR direction to <html>
  useEffect(() => {
    const root = document.documentElement;
    root.dir = uiLocale === "ar" ? "rtl" : "ltr";
    root.lang = uiLocale;
  }, [uiLocale]);

  // Load persisted user preferences on mount
  useEffect(() => {
    loadUserPreferences().then((prefs) => {
      setPreset(prefs.lastPreset);
      setThemeMode(prefs.themeMode);
      setUiLocale(prefs.uiLocale === "ar" ? "ar" : "en");
      setMarkdownOpts({
        ...DEFAULT_PREFERENCES.markdown,
        ...prefs.markdown,
      });
      setImageOpts(prefs.images);
      setAnkiOpts(prefs.anki);
      setAnkiUrl(prefs.ankiConnectUrl);
      setPrefsLoaded(true);
    });
  }, []);

  // Debounced preference save
  useEffect(() => {
    if (!prefsLoaded) return;
    const t = setTimeout(() => {
      saveUserPreferences({
        lastPreset: preset,
        themeMode,
        uiLocale,
        markdown: markdownOpts,
        images: imageOpts,
        anki: ankiOpts,
        ankiConnectUrl: ankiUrl,
      });
    }, 350);
    return () => clearTimeout(t);
  }, [
    prefsLoaded,
    preset,
    themeMode,
    uiLocale,
    markdownOpts,
    imageOpts,
    ankiOpts,
    ankiUrl,
  ]);

  return {
    preset,
    setPreset,
    activeStages,
    themeMode,
    setThemeMode,
    toggleTheme,
    uiLocale,
    setUiLocale,
    toggleLocale,
    markdownOpts,
    setMarkdownOpts,
    imageOpts,
    setImageOpts,
    ankiOpts,
    setAnkiOpts,
    ankiUrl,
    setAnkiUrl,
  };
}
