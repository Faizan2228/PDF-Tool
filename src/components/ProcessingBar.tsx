import { Loader2 } from 'lucide-react';

interface ProcessingBarProps {
  label: string;
  progress?: number; // 0..100
}

export function ProcessingBar({ label, progress }: ProcessingBarProps) {
  return (
    <div className="rounded-xl border border-indigo-200 dark:border-indigo-800/70 bg-indigo-50/70 dark:bg-indigo-950/30 p-4 mb-6">
      <div className="flex items-center justify-between gap-3 mb-2">
        <div className="flex items-center gap-2.5 text-sm font-medium text-indigo-900 dark:text-indigo-200">
          <Loader2 className="w-4 h-4 animate-spin text-indigo-600 dark:text-indigo-400 shrink-0" />
          <span>{label}</span>
        </div>
        {typeof progress === 'number' && (
          <span className="text-xs font-mono font-semibold text-indigo-700 dark:text-indigo-300 tabular-nums">
            {Math.min(100, Math.max(0, Math.round(progress)))}%
          </span>
        )}
      </div>
      {typeof progress === 'number' && (
        <div className="w-full h-1.5 rounded-full bg-indigo-200/70 dark:bg-indigo-900/60 overflow-hidden">
          <div
            className="h-full bg-indigo-600 dark:bg-indigo-400 transition-all duration-150"
            style={{ width: `${Math.min(100, Math.max(4, progress))}%` }}
          />
        </div>
      )}
    </div>
  );
}
