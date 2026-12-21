import React, { useState } from "react";
import { CanvasGridActionBar } from "@/components/canvas/CanvasGridActionBar";
import { CanvasPageCard } from "@/components/canvas/CanvasPageCard";
import { Badge } from "@/components/ui/badge";
import type { PagesGridViewProps } from "@/interfaces/props/pages-grid-view-props";
import { TRANSLATIONS } from "@/lib/i18n";

export const PagesGridView: React.FC<PagesGridViewProps> = ({
  uiLocale,
  pdfMeta,
  lastPdfResult,
  items,
  selectedCount,
  pendingSkeletonCount,
  focusedIndex,
  onFocusIndex,
  onOpenLightbox,
  onToggleSelect,
  onSelectAll,
  onInvertSelection,
  onRemoveItem,
  onClearItems,
  onTransformItem,
  onTransformSelected,
  isRunning,
}) => {
  const t = TRANSLATIONS[uiLocale];
  const [gridCols, setGridCols] = useState<number>(3);
  const excludedFrontMatter =
    lastPdfResult?.frontMatterPages ?? pdfMeta?.frontMatterPages ?? 0;

  return (
    <div className="relative flex flex-1 flex-col overflow-hidden">
      <div className="flex-1 overflow-y-auto p-4 pb-24">
        <div className="mb-3 flex items-center justify-between">
          <div className="flex items-center gap-2">
            <h2 className="text-xs font-semibold uppercase tracking-wider text-muted-foreground">
              {pdfMeta ? pdfMeta.fileName : t.importedImagesTitle}
            </h2>
            <Badge variant="default" className="font-mono">
              {selectedCount} / {items.length} {t.selectedCount}
            </Badge>
            {excludedFrontMatter > 0 && (
              <Badge variant="warning" className="font-mono text-[10px]">
                -{excludedFrontMatter} Cover/Index
              </Badge>
            )}
          </div>
          <span className="font-mono text-[10.5px] text-muted-foreground">
            {t.gridKeyHint}
          </span>
        </div>

        <div
          className="grid gap-3.5"
          style={{
            gridTemplateColumns: `repeat(${gridCols}, minmax(0, 1fr))`,
          }}
        >
          {items.map((item, idx) => (
            <CanvasPageCard
              key={item.id}
              item={item}
              uiLocale={uiLocale}
              isFocused={idx === focusedIndex}
              onFocus={() => onFocusIndex(idx)}
              onOpenLightbox={() => onOpenLightbox(item.id)}
              onToggleSelect={onToggleSelect}
              onTransformItem={onTransformItem}
              onRemoveItem={onRemoveItem}
            />
          ))}

          {Array.from({ length: pendingSkeletonCount }).map((_, i) => (
            <div
              key={`skeleton-${i}`}
              className="flex flex-col overflow-hidden rounded-xl border border-border bg-panel"
            >
              <div className="skeleton-shimmer aspect-[3/4] w-full" />
              <div className="flex items-center justify-between border-t border-border/80 px-2.5 py-2">
                <div className="skeleton-shimmer h-3 w-20 rounded" />
                <div className="skeleton-shimmer h-3 w-12 rounded" />
              </div>
            </div>
          ))}
        </div>
      </div>

      {items.length > 0 && (
        <CanvasGridActionBar
          uiLocale={uiLocale}
          selectedCount={selectedCount}
          isRunning={isRunning}
          gridCols={gridCols}
          onGridColsChange={setGridCols}
          onSelectAll={onSelectAll}
          onInvertSelection={onInvertSelection}
          onTransformSelected={onTransformSelected}
          onClearItems={onClearItems}
        />
      )}
    </div>
  );
};
