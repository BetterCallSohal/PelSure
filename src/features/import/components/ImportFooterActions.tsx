import { CaretLeft, CaretRight } from "@phosphor-icons/react";

interface ImportFooterActionsProps {
  onBack?: () => void;
  onNext?: () => void;
  backLabel?: string;
  nextLabel?: string;
  nextDisabled?: boolean;
  nextLoading?: boolean;
  nextVariant?: "primary" | "success" | "danger";
  noBorder?: boolean;
  className?: string;
}

export default function ImportFooterActions({
  onBack,
  onNext,
  backLabel = "Back",
  nextLabel = "Next",
  nextDisabled = false,
  nextLoading = false,
  nextVariant = "primary",
  noBorder = false,
  className = "",
}: ImportFooterActionsProps) {
  let bgClass = "bg-primary";
  let style = { background: "hsl(var(--primary))", color: "var(--primary-foreground, #fff)" };
  
  if (nextVariant === "success") {
    bgClass = "bg-green-600";
    style = { background: "#22c55e", color: "#fff" };
  } else if (nextVariant === "danger") {
    bgClass = "bg-red-600";
    style = { background: "#ef4444", color: "#fff" };
  }

  return (
    <div className={`mt-auto flex items-center justify-between pt-3.5 ${noBorder ? "" : "border-t border-border"} ${className}`}>
      <div>
        {onBack && (
          <button
            onClick={onBack}
            className="flex items-center gap-1.5 rounded-md border border-border bg-background px-4 py-2 text-sm font-medium text-foreground hover:bg-muted transition-colors"
          >
            <CaretLeft size={16} />
            {backLabel}
          </button>
        )}
      </div>

      <div>
        {onNext && (
          <button
            onClick={onNext}
            disabled={nextDisabled || nextLoading}
            className={`flex items-center gap-1.5 rounded-md px-5 py-2 text-sm font-medium transition-colors ${
              nextDisabled || nextLoading ? "opacity-50 cursor-not-allowed" : "hover:opacity-90"
            }`}
            style={nextDisabled || nextLoading ? { ...style, opacity: 0.5 } : style}
          >
            {nextLoading ? "Processing..." : nextLabel}
            {!nextLoading && nextVariant === "primary" && <CaretRight size={16} />}
          </button>
        )}
      </div>
    </div>
  );
}
