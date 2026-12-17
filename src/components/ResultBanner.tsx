import { saveAs } from 'file-saver';
import { AlertTriangle, CheckCircle2, Download, RotateCcw } from 'lucide-react';
import { ProcessedOutput } from '../types/pdf';
import { formatBytes } from '../utils/format';

interface ResultBannerProps {
  result: ProcessedOutput;
  onReset: () => void;
  resetLabel?: string;
}

export function ResultBanner({
  result,
  onReset,
  resetLabel = 'Process Another File',
}: ResultBannerProps) {
  const reductionPct =
    result.originalSizeBytes && result.originalSizeBytes > 0
      ? Math.round(
          ((result.originalSizeBytes - result.sizeBytes) /
            result.originalSizeBytes) *
            100
        )
      : null;

  return (
    <div className="rounded-xl border border-emerald-200 dark:border-emerald-800/80 bg-emerald-50/70 dark:bg-emerald-950/30 p-5 sm:p-6 mb-6">
      <div className="flex flex-col md:flex-row md:items-center justify-between gap-4">
        <div className="flex items-start gap-3.5 min-w-0">
          <div className="w-10 h-10 rounded-lg bg-emerald-100 dark:bg-emerald-900/60 text-emerald-700 dark:text-emerald-300 flex items-center justify-center shrink-0">
            <CheckCircle2 className="w-5 h-5" />
          </div>
          <div className="min-w-0">
            <p className="text-sm font-semibold text-slate-900 dark:text-white truncate">
              {result.fileName}
            </p>
            <div className="flex flex-wrap items-center gap-2 text-xs text-slate-600 dark:text-slate-300 mt-0.5 tabular-nums">
              <span className="font-mono font-medium">
                {formatBytes(result.sizeBytes)}
              </span>
              {reductionPct !== null && reductionPct > 0 && (
                <>
                  <span aria-hidden="true">·</span>
                  <span className="font-semibold text-emerald-700 dark:text-emerald-400">
                    {reductionPct}% smaller
                  </span>
                </>
              )}
              {result.summaryNote && (
                <>
                  <span aria-hidden="true">·</span>
                  <span>{result.summaryNote}</span>
                </>
              )}
            </div>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-2.5 shrink-0">
          <button
            type="button"
            onClick={() => saveAs(result.blob, result.fileName)}
            className="inline-flex items-center gap-2 px-4 py-2.5 rounded-lg bg-indigo-600 hover:bg-indigo-700 text-white text-sm font-semibold transition-colors whitespace-nowrap shrink-0 cursor-pointer"
          >
            <Download className="w-4 h-4" />
            <span>Download</span>
          </button>
          <button
            type="button"
            onClick={onReset}
            className="inline-flex items-center gap-2 px-4 py-2.5 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-800 text-sm font-medium transition-colors whitespace-nowrap shrink-0 cursor-pointer"
          >
            <RotateCcw className="w-4 h-4" />
            <span>{resetLabel}</span>
          </button>
        </div>
      </div>

      {result.warning && (
        <div className="mt-4 pt-3 border-t border-emerald-200/70 dark:border-emerald-800/60 flex items-start gap-2 text-xs text-amber-800 dark:text-amber-300">
          <AlertTriangle className="w-4 h-4 shrink-0 mt-0.5" />
          <span>{result.warning}</span>
        </div>
      )}
    </div>
  );
}
