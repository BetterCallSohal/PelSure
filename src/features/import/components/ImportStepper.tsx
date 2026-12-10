import { Check } from "@phosphor-icons/react";
import { useImportStore } from "../hooks/useImportStore";

interface ImportStepperProps {
  steps: string[];
  currentStep: number;
  onStepClick?: (stepIndex: number) => void;
  canGoToStepFn?: (stepIndex: number) => boolean;
}

export default function ImportStepper({ steps, currentStep, onStepClick, canGoToStepFn }: ImportStepperProps) {
  const importStore = useImportStore();
  
  const handleStepClick = (stepIndex: number) => {
    if (canGoToStepFn) {
      if (canGoToStepFn(stepIndex)) {
        onStepClick && onStepClick(stepIndex);
      }
    } else {
      if (importStore.canGoToStep(stepIndex)) {
        importStore.setCurrentStep(stepIndex);
      }
    }
  };

  const isClickable = (index: number) => {
    if (canGoToStepFn) return canGoToStepFn(index);
    return importStore.canGoToStep(index);
  };

  return (
    <div className="flex items-center gap-1.5 overflow-x-auto no-scrollbar pb-1 max-w-full flex-nowrap shrink-0">
      {steps.map((label, index) => {
        const isCompleted = index < currentStep;
        const isActive = index === currentStep;
        const clickable = isClickable(index);

        return (
          <button
            key={label}
            type="button"
            onClick={() => handleStepClick(index)}
            disabled={!clickable}
            className={`group relative flex items-center gap-1.5 sm:gap-2 px-2.5 sm:px-3.5 py-1.5 sm:py-2 rounded-full transition-all duration-200 whitespace-nowrap shrink-0 ${
              isActive
                ? "bg-primary text-primary-foreground shadow-sm ring-2 ring-primary/20"
                : clickable
                ? "text-foreground hover:bg-muted/60 cursor-pointer border border-transparent hover:border-border"
                : "text-muted-foreground opacity-50 cursor-not-allowed"
            }`}
            style={isActive ? { background: "hsl(var(--primary))", color: "var(--primary-foreground, #fff)" } : {}}
          >
            <span className="flex items-center justify-center text-[11px] sm:text-xs font-semibold shrink-0">
              {isCompleted ? <Check size={13} weight="bold" /> : `${index + 1}.`}
            </span>
            <span className={`text-xs sm:text-sm whitespace-nowrap ${isActive ? "font-bold" : "font-medium"}`}>
              {label}
            </span>
          </button>
        );
      })}
    </div>
  );
}
