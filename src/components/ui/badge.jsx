const badgeVariants = {
  default:     "bg-primary/15 text-primary ring-1 ring-inset ring-primary/25",
  secondary:   "bg-secondary text-secondary-foreground ring-1 ring-inset ring-border",
  destructive: "bg-destructive/15 text-destructive ring-1 ring-inset ring-destructive/25",
  outline:     "bg-transparent text-foreground ring-1 ring-inset ring-border",
  success:     "bg-chart-2/15 text-chart-2 ring-1 ring-inset ring-chart-2/25",
  warning:     "bg-chart-3/15 text-chart-3 ring-1 ring-inset ring-chart-3/25",
};

function Badge({ className = "", variant = "default", ...props }) {
  const variantClass = badgeVariants[variant] || badgeVariants.default;
  return (
    <span
      className={`inline-flex items-center rounded-full px-2.5 py-1 text-xs font-semibold leading-none ${variantClass} ${className}`}
      {...props}
    />
  );
}

export { Badge };