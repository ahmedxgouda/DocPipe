import * as React from "react";
import type { InputProps } from "@/interfaces/props/input-props";
import { cn } from "@/lib/utils";

export type { InputProps };

const Input = React.forwardRef<HTMLInputElement, InputProps>(
  ({ className, type, ...props }, ref) => {
    return (
      <input
        type={type}
        className={cn(
          "flex h-8 w-full rounded-lg border border-border bg-background/70 px-2.5 py-1 text-xs text-foreground shadow-sm transition-colors duration-150 placeholder:text-muted-foreground/70 focus-visible:outline-none focus-visible:ring-1 focus-visible:ring-primary focus-visible:border-primary disabled:cursor-not-allowed disabled:opacity-50",
          className
        )}
        ref={ref}
        {...props}
      />
    );
  }
);
Input.displayName = "Input";

export { Input };
