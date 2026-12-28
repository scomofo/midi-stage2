import * as React from "react";
import { cva, type VariantProps } from "class-variance-authority";
import { cn } from "@/lib/utils";

const buttonVariants = cva(
  "inline-flex items-center justify-center gap-2 whitespace-nowrap rounded-sm font-semibold outline-offset-3 focus-visible:outline-2 focus-visible:outline-accent disabled:opacity-55 disabled:pointer-events-none motion-safe:transition-[transform,background-color,color,box-shadow] motion-safe:duration-150 motion-safe:ease-out motion-safe:active:not-disabled:translate-y-px [&_svg]:shrink-0",
  {
    variants: {
      variant: {
        primary: "bg-accent text-accent-fg inset-shadow-[0_-3px_0] inset-shadow-accent-fg/20 hover:bg-accent-hover active:inset-shadow-none",
        secondary: "bg-elevated text-fg ring-1 ring-inset ring-border-strong hover:ring-accent hover:text-accent",
        ghost: "bg-transparent text-muted hover:text-fg hover:bg-fg/5 aria-expanded:bg-elevated aria-expanded:text-accent aria-pressed:text-accent",
      },
      size: {
        default: "h-11 px-5 text-sm",
        sm: "h-9 px-3.5 text-meta",
        icon: "size-11",
      },
    },
    defaultVariants: { variant: "primary", size: "default" },
  },
);

export function Button({
  className,
  variant,
  size,
  ...props
}: React.ComponentProps<"button"> & VariantProps<typeof buttonVariants>) {
  return <button className={cn(buttonVariants({ variant, size }), className)} {...props} />;
}
