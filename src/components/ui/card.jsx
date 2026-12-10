import { forwardRef } from "react";

const Card = forwardRef(function Card({ className = "", ...props }, ref) {
  return (
    <div ref={ref}
      className={`rounded-2xl border border-border bg-background text-card-foreground shadow-sm ${className}`}
      {...props} />
  );
});

const CardHeader = forwardRef(function CardHeader({ className = "", ...props }, ref) {
  return <div ref={ref} className={`flex flex-col gap-1.5 p-4 ${className}`} {...props} />;
});

const CardTitle = forwardRef(function CardTitle({ className = "", ...props }, ref) {
  return <div ref={ref} className={`text-base font-semibold tracking-tight text-foreground ${className}`} {...props} />;
});

const CardDescription = forwardRef(function CardDescription({ className = "", ...props }, ref) {
  return <div ref={ref} className={`text-sm text-muted-foreground ${className}`} {...props} />;
});

const CardContent = forwardRef(function CardContent({ className = "", ...props }, ref) {
  return <div ref={ref} className={`p-4 pt-0 ${className}`} {...props} />;
});

const CardFooter = forwardRef(function CardFooter({ className = "", ...props }, ref) {
  return <div ref={ref} className={`flex items-center p-4 pt-0 ${className}`} {...props} />;
});

export { Card, CardHeader, CardTitle, CardDescription, CardContent, CardFooter };