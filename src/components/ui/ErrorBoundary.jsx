import React from "react";
import { WarningCircle, ArrowCounterClockwise, House, Copy, Check } from "@phosphor-icons/react";

function safeSerializeError(val) {
  try {
    if (val === null || val === undefined) return String(val);
    if (typeof val === "string") return val;
    if (typeof val !== "object") return String(val);

    const seen = new WeakSet();
    return JSON.stringify(
      val,
      (key, value) => {
        if (typeof value === "object" && value !== null) {
          if (seen.has(value)) return "[Circular]";
          seen.add(value);
        }
        return value;
      },
      2
    );
  } catch {
    try {
      return String(val?.message || val?.name || val);
    } catch {
      return "[Unserializable Error]";
    }
  }
}

export class ErrorBoundary extends React.Component {
  constructor(props) {
    super(props);
    this.state = {
      hasError: false,
      error: null,
      errorInfo: null,
      copied: false,
    };
  }

  static getDerivedStateFromError(error) {
    return { hasError: true, error };
  }

  componentDidCatch(error, errorInfo) {
    this.setState({ errorInfo });
    if (typeof console !== "undefined" && console.error) {
      try {
        const errProps = safeSerializeError(error);
        console.error(
          "[ErrorBoundary] Caught unhandled rendering error:",
          error?.name || "Error",
          error?.message || "",
          "\nSerialized Error:",
          errProps,
          "\nStack:",
          error?.stack,
          "\nComponent Stack:",
          errorInfo?.componentStack
        );
      } catch (logErr) {
        console.error("[ErrorBoundary] Caught unhandled rendering error (safe):", error, logErr);
      }
    }
  }

  handleReset = () => {
    this.setState({ hasError: false, error: null, errorInfo: null, copied: false });
    if (this.props.onReset) {
      this.props.onReset();
    }
  };

  handleGoDashboard = () => {
    this.setState({ hasError: false, error: null, errorInfo: null, copied: false });
    if (this.props.onGoDashboard) {
      this.props.onGoDashboard();
    } else if (typeof window !== "undefined") {
      window.location.reload();
    }
  };

  handleCopyError = () => {
    const errorDetails = `[PelSure Error Report]
Timestamp: ${new Date().toISOString()}
Error: ${this.state.error?.name || "Error"}: ${this.state.error?.message || "Unknown error"}
Stack: ${this.state.error?.stack || "N/A"}
Component Stack: ${this.state.errorInfo?.componentStack || "N/A"}`;

    if (navigator?.clipboard?.writeText) {
      navigator.clipboard.writeText(errorDetails).then(() => {
        this.setState({ copied: true });
        setTimeout(() => this.setState({ copied: false }), 2500);
      }).catch(() => {});
    }
  };

  render() {
    if (this.state.hasError) {
      if (this.props.fallback) {
        return this.props.fallback({
          error: this.state.error,
          resetError: this.handleReset,
        });
      }

      return (
        <div className="flex h-full w-full items-center justify-center p-6 bg-background">
          <div className="w-full max-w-xl rounded-2xl border border-destructive/30 bg-card p-6 shadow-2xl backdrop-blur-md">
            <div className="flex items-start gap-4">
              <div className="flex h-12 w-12 shrink-0 items-center justify-center rounded-xl bg-destructive/10 text-destructive border border-destructive/20">
                <WarningCircle size={28} weight="duotone" />
              </div>
              <div className="flex-1 min-w-0">
                <h3 className="text-base font-bold text-foreground">
                  View Recovery Protected
                </h3>
                <p className="mt-1 text-xs text-muted-foreground leading-relaxed">
                  An unexpected UI rendering issue occurred in this section. Your policy records, client files, and data records remain <strong className="text-emerald-500 font-semibold">100% safe & intact</strong>.
                </p>

                {/* Error Summary Banner */}
                <div className="mt-3 rounded-lg border border-border/80 bg-muted/40 p-3 font-mono text-[11px] text-foreground break-words select-all">
                  <div className="font-bold text-destructive">
                    {this.state.error?.name || "Error"}: {this.state.error?.message || safeSerializeError(this.state.error)}
                  </div>
                  {this.state.error?.stack && (
                    <div className="mt-1 text-[10px] text-muted-foreground line-clamp-3 overflow-hidden">
                      {this.state.error.stack.split("\n").slice(1, 4).join("\n")}
                    </div>
                  )}
                </div>

                {/* Action Buttons */}
                <div className="mt-5 flex flex-wrap items-center gap-2.5">
                  <button
                    type="button"
                    onClick={this.handleReset}
                    className="inline-flex items-center gap-1.5 rounded-lg bg-primary px-3.5 py-2 text-xs font-bold text-primary-foreground shadow-sm hover:opacity-90 transition-all cursor-pointer"
                  >
                    <ArrowCounterClockwise size={14} weight="bold" />
                    Reload View
                  </button>

                  <button
                    type="button"
                    onClick={this.handleGoDashboard}
                    className="inline-flex items-center gap-1.5 rounded-lg border border-border bg-background px-3.5 py-2 text-xs font-semibold text-foreground hover:bg-muted transition-all cursor-pointer"
                  >
                    <House size={14} />
                    Go to Dashboard
                  </button>

                  <button
                    type="button"
                    onClick={this.handleCopyError}
                    className="inline-flex items-center gap-1.5 rounded-lg border border-border bg-background px-3 py-2 text-xs font-medium text-muted-foreground hover:text-foreground hover:bg-muted transition-all cursor-pointer ml-auto"
                    title="Copy technical error log to clipboard"
                  >
                    {this.state.copied ? (
                      <>
                        <Check size={13} className="text-emerald-500" />
                        <span className="text-emerald-500 font-medium">Copied!</span>
                      </>
                    ) : (
                      <>
                        <Copy size={13} />
                        <span>Copy Log</span>
                      </>
                    )}
                  </button>
                </div>
              </div>
            </div>
          </div>
        </div>
      );
    }

    return this.props.children;
  }
}

export default ErrorBoundary;
