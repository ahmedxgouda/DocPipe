import React from "react";
import { RightCardQueue } from "@/components/RightCardQueue";
import { usePipeline } from "@/context/PipelineContext";

export const WorkbenchCardQueue: React.FC = () => {
  const {
    activeStages,
    uiLocale,
    items,
    ankiOpts,
    excludedFrontMatterPages,
    focusedIndex,
    focusItemById,
    excludeItem,
    updateCardText,
  } = usePipeline();

  return (
    <RightCardQueue
      visible={activeStages.has("anki")}
      uiLocale={uiLocale}
      items={items}
      ankiOpts={ankiOpts}
      excludedFrontMatterPages={excludedFrontMatterPages}
      focusedIndex={focusedIndex}
      onFocusItem={focusItemById}
      onExcludeItem={excludeItem}
      onUpdateCardText={updateCardText}
    />
  );
};
