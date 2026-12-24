import type React from "react";
import type { ResizeOrientation } from "@/types/resize-orientation";

export interface ResizeHandleProps {
  orientation: ResizeOrientation;
  label: string;
  resetHint?: string;
  isActive?: boolean;
  onResizeStart: (e: React.PointerEvent<HTMLDivElement>) => void;
  onReset: () => void;
  onStep?: (deltaSign: -1 | 1) => void;
  className?: string;
}
