import React from "react";
import type { ResizeHandleProps } from "@/interfaces/props/resize-handle-props";
import { cn } from "@/lib/utils";

export const ResizeHandle: React.FC<ResizeHandleProps> = ({
  orientation,
  label,
  resetHint,
  isActive = false,
  onResizeStart,
  onReset,
  onStep,
  className,
}) => {
  const isHorizontal = orientation === "horizontal";

  const handleKeyDown = (e: React.KeyboardEvent<HTMLDivElement>) => {
    if (e.key === "Home") {
      e.preventDefault();
      onReset();
      return;
    }
    if (!onStep) return;
    if (isHorizontal) {
      if (e.key === "ArrowLeft") {
        e.preventDefault();
        onStep(-1);
      } else if (e.key === "ArrowRight") {
        e.preventDefault();
        onStep(1);
      }
    } else {
      if (e.key === "ArrowUp") {
        e.preventDefault();
        onStep(-1);
      } else if (e.key === "ArrowDown") {
        e.preventDefault();
        onStep(1);
      }
    }
  };

  return (
    <div
      role="separator"
      aria-orientation={isHorizontal ? "vertical" : "horizontal"}
      aria-label={label}
      tabIndex={0}
      title={resetHint ?? label}
      onPointerDown={onResizeStart}
      onDoubleClick={onReset}
      onKeyDown={handleKeyDown}
      className={cn(
        "group relative z-20 flex shrink-0 touch-none select-none items-center justify-center bg-transparent transition-colors focus-visible:outline-none",
        isHorizontal
          ? "w-1.5 cursor-col-resize"
          : "h-1.5 w-full cursor-row-resize",
        className
      )}
    >
      {/* Crisp 1px base hairline that highlights on hover/active */}
      <span
        className={cn(
          "pointer-events-none transition-colors duration-150",
          isHorizontal ? "h-full w-px" : "h-px w-full",
          isActive
            ? "bg-primary"
            : "bg-border group-hover:bg-primary/60 group-focus-visible:bg-primary"
        )}
      />

      {/* Centered subtle pill grip indicator */}
      <span
        className={cn(
          "pointer-events-none absolute rounded-full transition-all duration-150",
          isHorizontal ? "h-8 w-1" : "h-1 w-8",
          isActive
            ? "bg-primary opacity-100 scale-100"
            : "bg-primary/60 opacity-0 scale-75 group-hover:opacity-100 group-hover:scale-100 group-focus-visible:opacity-100 group-focus-visible:scale-100"
        )}
      />
    </div>
  );
};
