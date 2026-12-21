import { cva } from "class-variance-authority";
import type { BadgeProps } from "@/interfaces/props/badge-props";
import { cn } from "@/lib/utils";

export type { BadgeProps };

const badgeVariants = cva(
  "inline-flex items-center gap-1 rounded-md border px-2 py-0.5 text-[11px] font-medium transition-colors duration-150",
  {
    variants: {
      variant: {
        default: "border-primary/30 bg-primary/15 text-primary",
        secondary: "border-border bg-elevated text-muted-foreground",
        success: "border-[#10B981]/30 bg-[#10B981]/15 text-[#10B981]",
        warning: "border-[#F59E0B]/30 bg-[#F59E0B]/15 text-[#F59E0B]",
        outline: "border-border bg-transparent text-foreground",
      },
    },
    defaultVariants: {
      variant: "secondary",
    },
  }
);

function Badge({ className, variant, ...props }: BadgeProps) {
  return (
    <div className={cn(badgeVariants({ variant }), className)} {...props} />
  );
}

export { Badge, badgeVariants };
