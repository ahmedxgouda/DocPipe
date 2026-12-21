import React, { useRef } from "react";
import { TooltipProvider } from "@/components/ui/tooltip";
import { usePipeline } from "@/context/PipelineContext";
import type { WorkbenchShellProps } from "@/interfaces/props/workbench-shell-props";

export const WorkbenchShell: React.FC<WorkbenchShellProps> = ({ children }) => {
  const { setIsDraggingOver } = usePipeline();
  const dragCounterRef = useRef(0);

  return (
    <TooltipProvider delayDuration={250}>
      <div
        className="flex h-screen w-screen flex-col overflow-hidden bg-background text-foreground"
        onDragEnter={(e) => {
          e.preventDefault();
          dragCounterRef.current += 1;
          setIsDraggingOver(true);
        }}
        onDragLeave={(e) => {
          e.preventDefault();
          dragCounterRef.current -= 1;
          if (dragCounterRef.current <= 0) {
            dragCounterRef.current = 0;
            setIsDraggingOver(false);
          }
        }}
        onDrop={() => {
          dragCounterRef.current = 0;
          setIsDraggingOver(false);
        }}
      >
        {children}
      </div>
    </TooltipProvider>
  );
};
