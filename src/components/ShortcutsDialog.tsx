import React from "react";
import { Keyboard } from "lucide-react";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { TRANSLATIONS } from "@/lib/i18n";
import type { UiLocale } from "@/types/ui-locale";

interface ShortcutsDialogProps {
  open: boolean;
  uiLocale: UiLocale;
  onOpenChange: (open: boolean) => void;
}

export const ShortcutsDialog: React.FC<ShortcutsDialogProps> = ({
  open,
  uiLocale,
  onOpenChange,
}) => {
  const t = TRANSLATIONS[uiLocale];
  const shortcuts =
    uiLocale === "ar"
      ? [
          { keys: ["Ctrl", "Enter"], desc: "تشغيل المسار النشط" },
          { keys: ["Esc"], desc: "إلغاء المسار قيد التشغيل" },
          { keys: ["Space"], desc: "تحديد أو إلغاء تحديد الصفحة المركّز عليها" },
          { keys: ["←", "→", "↑", "↓"], desc: "التنقّل بين مصغرات الصفحات" },
          { keys: ["Alt", "1–4"], desc: "التبديل بين المسارات السريعة" },
          { keys: ["?"], desc: "عرض أو إخفاء نافذة الاختصارات" },
        ]
      : [
          { keys: ["Ctrl", "Enter"], desc: "Run active pipeline / primary CTA" },
          { keys: ["Esc"], desc: "Cancel running pipeline" },
          { keys: ["Space"], desc: "Toggle selection on focused page thumbnail" },
          { keys: ["←", "→", "↑", "↓"], desc: "Navigate page thumbnails in grid" },
          { keys: ["Alt", "1–4"], desc: "Switch quick pipeline presets" },
          { keys: ["?"], desc: "Open or close keyboard shortcuts" },
        ];

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-w-md">
        <DialogHeader>
          <DialogTitle className="flex items-center gap-2">
            <Keyboard className="h-4 w-4 text-primary" />
            {t.shortcutsTitle}
          </DialogTitle>
          <DialogDescription>{t.shortcutsDesc}</DialogDescription>
        </DialogHeader>

        <div className="divide-y divide-border/80 rounded-xl border border-border bg-background/60">
          {shortcuts.map((item) => (
            <div
              key={item.desc}
              className="flex items-center justify-between gap-4 px-3.5 py-2.5"
            >
              <span className="text-xs text-foreground">{item.desc}</span>
              <div className="flex items-center gap-1 shrink-0" dir="ltr">
                {item.keys.map((k) => (
                  <kbd
                    key={k}
                    className="rounded-md border border-border bg-elevated px-1.5 py-0.5 font-mono text-[10.5px] font-medium text-foreground"
                  >
                    {k}
                  </kbd>
                ))}
              </div>
            </div>
          ))}
        </div>
      </DialogContent>
    </Dialog>
  );
};
