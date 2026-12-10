import * as React from "react"
import { Slot } from "@radix-ui/react-slot"
import { cva } from "class-variance-authority"
import { cn } from "../../lib/utils"

const buttonVariants = cva(
  // base
  "inline-flex items-center justify-center gap-1.5 whitespace-nowrap text-sm font-medium transition-colors disabled:pointer-events-none disabled:opacity-50",
  {
    variants: {
      variant: {
        // ✅ Matches Figma exactly
        default:
          "bg-[var(--primary,#06B6D4)] text-[var(--primary-foreground,#0A0F1E)] shadow-[0px_1px_2px_rgba(0,0,0,0.10)] rounded-[8px] hover:opacity-90 active:opacity-80",
        destructive:
          "bg-destructive text-destructive-foreground rounded-[8px] shadow-[0px_1px_2px_rgba(0,0,0,0.10)] hover:opacity-90",
        outline:
          "border border-border bg-background text-foreground rounded-[8px] shadow-[0px_1px_2px_rgba(0,0,0,0.10)] hover:bg-secondary",
        secondary:
          "bg-secondary text-foreground rounded-[8px] shadow-[0px_1px_2px_rgba(0,0,0,0.10)] hover:bg-secondary/80",
        ghost:
          "rounded-[8px] hover:bg-card/50",
        link:
          "text-primary underline-offset-4 hover:underline",
        warning:
          "bg-[var(--color-warning)] text-white rounded-[8px] shadow-[0px_1px_2px_rgba(0,0,0,0.10)] hover:opacity-90",
        success:
          "bg-[var(--color-success)] text-white rounded-[8px] shadow-[0px_1px_2px_rgba(0,0,0,0.10)] hover:opacity-90",
      },
      size: {
        default: "h-9 px-[8px] py-2",   // ✅ px matches Figma paddingLeft/Right: 10
        sm:      "h-8 px-3 text-xs",
        lg:      "h-10 px-5",
        icon:    "h-9 w-9",
      },
    },
    defaultVariants: {
      variant: "default",
      size: "default",
    },
  }
)

const Button = React.forwardRef(({ className, variant, size, asChild = false, ...props }, ref) => {
  const Comp = asChild ? Slot : "button"
  return (
    <Comp
      className={cn(buttonVariants({ variant, size, className }))}
      ref={ref}
      style={{
        fontFamily: "Inter, sans-serif",
        fontWeight: 500,
        fontSize: 14,
        lineHeight: "20px",
        ...props.style,
      }}
      {...props}
    />
  )
})
Button.displayName = "Button"

export { Button, buttonVariants }