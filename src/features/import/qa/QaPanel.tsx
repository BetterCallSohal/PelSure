import { useState } from "react";
import { runEndToEndQA } from "./runner";
import { TestTube, Play, CheckCircle, WarningOctagon, SpinnerGap } from "@phosphor-icons/react";

export default function QaPanel() {
  const [loading, setLoading] = useState(false);
  const [result, setResult] = useState<any>(null);

  const runQA = async () => {
    setLoading(true);
    setResult(null);
    try {
      const res = await runEndToEndQA();
      setResult(res);
    } catch (err: any) {
      setResult({ success: false, error: err.message });
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="rounded-2xl border border-border bg-card p-5 shadow-xs">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 pb-3.5 border-b border-border">
        <div className="flex items-center gap-2.5">
          <div className="w-8 h-8 rounded-lg bg-primary/10 text-primary flex items-center justify-center">
            <TestTube size={18} weight="duotone" />
          </div>
          <div>
            <h3 className="text-sm font-bold text-foreground">Diagnostic Tools: Automated E2E QA</h3>
            <p className="text-xs text-muted-foreground">
              Verify detection, column mapping, schema validation, and SQLite integrity across all 5 lanes
            </p>
          </div>
        </div>

        <button 
          onClick={runQA}
          disabled={loading}
          className="inline-flex items-center gap-1.5 h-8.5 px-4 rounded-xl text-xs font-semibold bg-primary text-primary-foreground hover:opacity-90 transition-all cursor-pointer shadow-sm disabled:opacity-50 disabled:cursor-not-allowed border-none shrink-0"
        >
          {loading ? (
            <>
              <SpinnerGap size={14} className="animate-spin" />
              <span>Running Ingestion Suite...</span>
            </>
          ) : (
            <>
              <Play size={13} weight="fill" />
              <span>Run Automated QA</span>
            </>
          )}
        </button>
      </div>

      {result && (
        <div className={`mt-4 p-4 rounded-xl border text-xs ${result.success ? "bg-emerald-500/10 border-emerald-500/30 text-emerald-500" : "bg-destructive/10 border-destructive/30 text-destructive"}`}>
          <div className="flex items-center gap-2 font-bold text-sm">
            {result.success ? (
              <>
                <CheckCircle size={18} weight="fill" className="text-emerald-500" />
                <span className="text-emerald-500">All Pipeline QA Tests Passed</span>
              </>
            ) : (
              <>
                <WarningOctagon size={18} weight="fill" className="text-destructive" />
                <span className="text-destructive">QA Execution Discrepancies Found</span>
              </>
            )}
          </div>
          
          {result.error && (
            <p className="text-destructive mt-2 font-mono text-xs bg-destructive/5 p-2 rounded-lg border border-destructive/20">{result.error}</p>
          )}

          {result.results && result.results.length > 0 && (
            <div className="mt-3 space-y-1.5 border-t border-border/40 pt-3">
              {result.results.map((r: any, idx: number) => (
                <div key={idx} className="flex justify-between items-center py-1 border-b border-border/20 text-xs">
                  <span className="font-semibold text-foreground">{r.entityType} Lane</span>
                  <span className={`inline-flex items-center gap-1 px-2 py-0.5 rounded-md font-bold text-[11px] ${r.status === "PASS" ? "bg-emerald-500/20 text-emerald-600" : "bg-destructive/20 text-destructive"}`}>
                    {r.status === "PASS" ? <CheckCircle size={12} weight="fill" /> : <WarningOctagon size={12} weight="fill" />}
                    {r.status} {r.imported !== undefined ? `(${r.imported} records verified)` : r.message}
                  </span>
                </div>
              ))}
            </div>
          )}
        </div>
      )}
    </div>
  );
}
