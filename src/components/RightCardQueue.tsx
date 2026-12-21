import React from "react";
import { Layers, ShieldCheck, X } from "lucide-react";
import { Badge } from "@/components/ui/badge";
import { Input } from "@/components/ui/input";
import { TRANSLATIONS } from "@/lib/i18n";
import { cn } from "@/lib/utils";
import type { AnkiOptions } from "@/types/anki-options";
import type { CanvasItem } from "@/types/canvas-item";
import type { UiLocale } from "@/types/ui-locale";

interface RightCardQueueProps {
  visible: boolean;
  uiLocale: UiLocale;
  items: CanvasItem[];
  ankiOpts: AnkiOptions;
  excludedFrontMatterPages: number;
  focusedIndex: number;
  onFocusItem: (id: string) => void;
  onExcludeItem: (id: string) => void;
  onUpdateCardText: (
    id: string,
    field: "frontText" | "backText",
    value: string
  ) => void;
}

export const RightCardQueue: React.FC<RightCardQueueProps> = ({
  visible,
  uiLocale,
  items,
  ankiOpts,
  excludedFrontMatterPages,
  focusedIndex,
  onFocusItem,
  onExcludeItem,
  onUpdateCardText,
}) => {
  if (!visible) return null;

  const t = TRANSLATIONS[uiLocale];
  const queued = items.filter((i) => i.selected);
  const focusedItemId = items[focusedIndex]?.id;

  return (
    <aside className="flex w-[265px] xl:w-[300px] shrink-0 flex-col border-s border-border bg-panel overflow-hidden">
      {/* Rail Header */}
      <div className="border-b border-border/80 p-3.5 space-y-2">
        <div className="flex items-center justify-between">
          <div className="flex items-center gap-2">
            <div className="flex h-6 w-6 items-center justify-center rounded-md bg-primary/12 text-primary">
              <Layers className="h-3.5 w-3.5" />
            </div>
            <h3 className="text-xs font-semibold uppercase tracking-wider text-foreground">
              {t.cardQueue}
            </h3>
          </div>
          <Badge variant="default" className="font-mono">
            {queued.length} {t.cardsUnit}
          </Badge>
        </div>

        <div className="rounded-lg border border-border/80 bg-background/60 px-2.5 py-1.5 space-y-1">
          <div className="flex items-center justify-between gap-2 text-[11px]">
            <span className="text-muted-foreground">{t.deckLabel}</span>
            <span className="truncate font-mono text-foreground">
              {ankiOpts.deckName}
            </span>
          </div>
          <div className="flex items-center justify-between gap-2 text-[11px]">
            <span className="text-muted-foreground">{t.modelLabel}</span>
            <span className="truncate font-mono text-primary">
              {ankiOpts.modelName}
            </span>
          </div>
        </div>

        {excludedFrontMatterPages > 0 && (
          <div className="flex items-center gap-1.5 rounded-lg border border-[#10B981]/30 bg-[#10B981]/10 px-2.5 py-1.5 text-[10.5px] text-[#10B981]">
            <ShieldCheck className="h-3.5 w-3.5 shrink-0" />
            <span>
              {uiLocale === "ar"
                ? `تم استبعاد الغلاف والفهرس (${excludedFrontMatterPages} ص)`
                : `Index & Cover (${excludedFrontMatterPages} pg) auto-excluded`}
            </span>
          </div>
        )}
      </div>

      {/* Card List */}
      <div className="flex-1 overflow-y-auto p-2.5 space-y-2">
        {queued.length === 0 ? (
          <div className="flex h-44 flex-col items-center justify-center rounded-xl border border-dashed border-border/80 p-4 text-center">
            <Layers className="h-5 w-5 text-muted-foreground/50 mb-2" />
            <p className="text-xs font-medium text-muted-foreground">
              {t.noCardsQueued}
            </p>
            <p className="mt-1 text-[11px] text-muted-foreground/70">
              {t.noCardsSub}
            </p>
          </div>
        ) : (
          queued.map((card, i) => {
            const isFocused = card.id === focusedItemId;
            return (
              <div
                key={card.id}
                onClick={() => onFocusItem(card.id)}
                className={cn(
                  "rounded-xl border bg-background/70 p-2.5 transition-all duration-150 space-y-2",
                  isFocused
                    ? "border-primary/70 bg-primary/[0.04]"
                    : "border-border/80 hover:border-border"
                )}
              >
                <div className="flex items-start gap-2">
                  <img
                    src={card.thumbnailDataUrl}
                    alt={card.name}
                    className="h-12 w-10 shrink-0 rounded-md border border-border object-cover bg-panel"
                  />
                  <div className="min-w-0 flex-1">
                    <div className="flex items-center justify-between gap-1">
                      <span className="font-mono text-[10.5px] font-semibold text-primary">
                        #{i + 1} · P.{String(card.pageNumber).padStart(2, "0")}
                      </span>
                      <button
                        type="button"
                        onClick={(e) => {
                          e.stopPropagation();
                          onExcludeItem(card.id);
                        }}
                        className="rounded p-0.5 text-muted-foreground hover:bg-elevated hover:text-destructive"
                        title={t.removeBtn}
                      >
                        <X className="h-3 w-3" />
                      </button>
                    </div>
                    <div className="truncate font-mono text-[10px] text-muted-foreground">
                      {card.name}
                    </div>
                    <div className="mt-0.5 font-mono text-[9.5px] text-muted-foreground/80">
                      IMG → {ankiOpts.fieldMapping.imageField}
                    </div>
                  </div>
                </div>

                {/* Quick Front / Back Inline Editors */}
                <div className="space-y-1.5">
                  <Input
                    dir="auto"
                    className="h-7 text-[11px] bg-panel/70"
                    value={card.frontText}
                    onChange={(e) =>
                      onUpdateCardText(card.id, "frontText", e.target.value)
                    }
                    placeholder={`${ankiOpts.fieldMapping.imageField} · ${t.frontCaptionPlaceholder}`}
                  />
                  <Input
                    dir="auto"
                    className="h-7 text-[11px] bg-panel/70"
                    value={card.backText}
                    onChange={(e) =>
                      onUpdateCardText(card.id, "backText", e.target.value)
                    }
                    placeholder={`${ankiOpts.fieldMapping.promptField} · ${t.backNotePlaceholder}`}
                  />
                </div>
              </div>
            );
          })
        )}
      </div>
    </aside>
  );
};
