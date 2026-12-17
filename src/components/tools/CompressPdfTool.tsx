import { useState } from 'react';
import { saveAs } from 'file-saver';
import { AlertTriangle, Minimize2, RotateCcw } from 'lucide-react';
import { ProcessedOutput } from '../../types/pdf';
import { formatBytes, isPdfFile, stripExtension } from '../../utils/format';
import {
  compressPdfToTargetKB,
  CompressionResult,
  LoadedPdfSummary,
  loadPdfSummary,
  uint8ToPdfBlob,
} from '../../utils/pdfEngine';
import { DropZone } from '../DropZone';
import { ProcessingBar } from '../ProcessingBar';
import { ResultBanner } from '../ResultBanner';

const TARGET_PRESETS_KB = [100, 200, 500, 2048] as const;

function formatPresetLabel(kb: number): string {
  if (kb >= 1024) return `Under ${kb / 1024} MB`;
  return `Under ${kb} KB`;
}

interface CompressPdfToolProps {
  onToast: (t: { type: 'error' | 'success' | 'info'; title: string; description?: string }) => void;
}

export function CompressPdfTool({ onToast }: CompressPdfToolProps) {
  const [pdf, setPdf] = useState<LoadedPdfSummary | null>(null);
  const [targetKB, setTargetKB] = useState<number>(200);
  const [loadingState, setLoadingState] = useState<{ label: string; progress?: number } | null>(null);
  const [compressionStats, setCompressionStats] = useState<CompressionResult | null>(null);
  const [result, setResult] = useState<ProcessedOutput | null>(null);

  const handleFile = async (files: File[]) => {
    const file = files[0];
    if (!file || !isPdfFile(file)) {
      onToast({
        type: 'error',
        title: 'Invalid file type',
        description: 'Please select a valid PDF (.pdf) document.',
      });
      return;
    }

    setResult(null);
    setCompressionStats(null);
    setLoadingState({ label: `Inspecting ${file.name}...`, progress: 20 });

    try {
      const summary = await loadPdfSummary(file, {
        onProgress: (done, total) => {
          // Only need page 1 preview rapidly, but loadPdfSummary renders thumbnails cleanly
          setLoadingState({
            label: `Loading preview (${done}/${total})...`,
            progress: Math.round((done / total) * 100),
          });
        },
      });
      setPdf(summary);

      // Default preset intelligently below original size if smaller
      const origKB = file.size / 1024;
      if (origKB <= 250) setTargetKB(100);
      else if (origKB <= 600) setTargetKB(200);
      else if (origKB <= 2200) setTargetKB(500);
      else setTargetKB(2048);
    } catch (err) {
      onToast({
        type: 'error',
        title: 'Could not open PDF',
        description: err instanceof Error ? err.message : 'Unable to read this file.',
      });
    } finally {
      setLoadingState(null);
    }
  };

  const runCompression = async (presetKB: number) => {
    if (!pdf) return;
    setTargetKB(presetKB);
    setLoadingState({ label: `Compressing to fit under ${formatPresetLabel(presetKB).replace('Under ', '')}...`, progress: 5 });

    try {
      const comp = await compressPdfToTargetKB(pdf.bytes, presetKB, (pct, status) => {
        setLoadingState({ label: status, progress: pct });
      });

      setCompressionStats(comp);
      const blob = uint8ToPdfBlob(comp.bytes);
      const fileName = `${stripExtension(pdf.file.name)}-compressed.pdf`;

      let warning: string | undefined;
      if (!comp.hitTarget) {
        warning = `Minimum readable compression reached ${formatBytes(comp.sizeBytes)}, which exceeds the ${formatPresetLabel(presetKB).replace('Under ', '')} target due to ${pdf.pageCount} pages.`;
      } else if (comp.lowSharpnessWarning) {
        warning = `Target size reached using ${Math.round(comp.scaleUsed * 72)} DPI and ${Math.round(comp.qualityUsed * 100)}% JPEG quality. Inspect text sharpness before submitting.`;
      }

      setResult({
        blob,
        fileName,
        sizeBytes: comp.sizeBytes,
        originalSizeBytes: pdf.file.size,
        warning,
        summaryNote: `${Math.round(comp.qualityUsed * 100)}% JPEG · ${Math.round(comp.scaleUsed * 72)} DPI`,
      });
    } catch (err) {
      onToast({
        type: 'error',
        title: 'Compression failed',
        description: err instanceof Error ? err.message : 'Error compressing PDF.',
      });
    } finally {
      setLoadingState(null);
    }
  };

  const handleReset = () => {
    setPdf(null);
    setResult(null);
    setCompressionStats(null);
  };

  if (!pdf && !loadingState) {
    return (
      <DropZone
        accept="application/pdf,.pdf"
        acceptLabel="Single PDF file (.pdf)"
        title="Drop a PDF to compress"
        subtitle="Shrink large PDFs to exact KB targets for visas, job portals, and email attachments."
        onFilesSelected={handleFile}
      />
    );
  }

  const originalSize = pdf?.file.size ?? 0;
  const targetBytes = targetKB * 1024;
  const effectiveAfterSize = compressionStats
    ? compressionStats.sizeBytes
    : Math.min(originalSize, targetBytes * 0.92);
  const reductionPct =
    originalSize > 0
      ? Math.max(0, Math.round(((originalSize - effectiveAfterSize) / originalSize) * 100))
      : 0;
  const afterBarPct =
    originalSize > 0
      ? Math.min(100, Math.max(6, Math.round((effectiveAfterSize / originalSize) * 100)))
      : 50;

  return (
    <div>
      {loadingState && <ProcessingBar label={loadingState.label} progress={loadingState.progress} />}
      {result && <ResultBanner result={result} onReset={handleReset} />}

      {pdf && (
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
          {/* Main Canvas (~70%): Page 1 Preview + Visual Before vs. After Size Comparison Bar */}
          <div className="lg:col-span-8 space-y-5">
            {/* Before vs After Size Comparison Bar */}
            <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-5">
              <div className="flex flex-wrap items-center justify-between gap-2 mb-4">
                <div>
                  <h3 className="text-sm font-semibold text-slate-900 dark:text-white">
                    Before vs. After Size Comparison
                  </h3>
                  <p className="text-xs text-slate-500 dark:text-slate-400">
                    {compressionStats ? 'Actual compressed output' : 'Estimated size based on selected target'}
                  </p>
                </div>
                <span className="text-sm font-mono font-bold text-emerald-600 dark:text-emerald-400 tabular-nums">
                  {reductionPct}% reduction
                </span>
              </div>

              <div className="space-y-3">
                <div>
                  <div className="flex items-center justify-between text-xs mb-1">
                    <span className="font-medium text-slate-600 dark:text-slate-300">
                      Original ({pdf.pageCount} {pdf.pageCount === 1 ? 'page' : 'pages'})
                    </span>
                    <span className="font-mono font-semibold text-slate-900 dark:text-white tabular-nums">
                      {formatBytes(originalSize)}
                    </span>
                  </div>
                  <div className="w-full h-3 rounded-full bg-slate-200 dark:bg-slate-800 overflow-hidden">
                    <div className="h-full w-full bg-slate-400 dark:bg-slate-600 rounded-full" />
                  </div>
                </div>

                <div>
                  <div className="flex items-center justify-between text-xs mb-1">
                    <span className="font-medium text-indigo-700 dark:text-indigo-300">
                      {compressionStats ? 'Compressed PDF' : `Estimated (${formatPresetLabel(targetKB)})`}
                    </span>
                    <span className="font-mono font-semibold text-indigo-700 dark:text-indigo-300 tabular-nums">
                      {compressionStats ? '' : '~'}
                      {formatBytes(effectiveAfterSize)}
                    </span>
                  </div>
                  <div className="w-full h-3 rounded-full bg-slate-100 dark:bg-slate-800 overflow-hidden">
                    <div
                      className="h-full bg-indigo-600 dark:bg-indigo-500 rounded-full transition-all duration-300"
                      style={{ width: `${afterBarPct}%` }}
                    />
                  </div>
                </div>
              </div>

              {compressionStats?.lowSharpnessWarning && (
                <div className="mt-4 p-3 rounded-lg bg-amber-50 dark:bg-amber-950/40 border border-amber-200 dark:border-amber-800/70 flex items-start gap-2 text-xs text-amber-800 dark:text-amber-300">
                  <AlertTriangle className="w-4 h-4 shrink-0 mt-0.5" />
                  <span>
                    Target size required stronger image compression ({Math.round(compressionStats.qualityUsed * 100)}% quality at {Math.round(compressionStats.scaleUsed * 72)} DPI), which may soften small text.
                  </span>
                </div>
              )}
            </div>

            {/* Live Preview of Page 1 */}
            <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-5">
              <div className="flex items-center justify-between mb-3">
                <span className="text-xs font-semibold text-slate-600 dark:text-slate-300">
                  Page 1 Preview · {pdf.file.name}
                </span>
                <span className="text-xs font-mono text-slate-500 dark:text-slate-400 tabular-nums">
                  1 of {pdf.pageCount}
                </span>
              </div>
              <div className="rounded-lg bg-slate-100 dark:bg-slate-800/80 border border-slate-200/70 dark:border-slate-700/70 p-4 flex items-center justify-center max-h-[480px] overflow-hidden">
                <img
                  src={pdf.thumbnails[0]}
                  alt="Page 1 preview"
                  className="max-h-[430px] w-auto object-contain rounded shadow-sm bg-white"
                />
              </div>
            </div>
          </div>

          {/* Action Sidebar (~30%) */}
          <aside className="lg:col-span-4 rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-5 lg:sticky lg:top-24">
            <h3 className="text-sm font-semibold text-slate-900 dark:text-white mb-1">
              Target Size Preset
            </h3>
            <p className="text-xs text-slate-500 dark:text-slate-400 mb-4">
              Choose a maximum file size. Binary search automatically tunes JPEG quality to fit cleanly under your limit.
            </p>

            <div className="grid grid-cols-2 gap-2.5 mb-5">
              {TARGET_PRESETS_KB.map((preset) => {
                const active = targetKB === preset;
                return (
                  <button
                    key={preset}
                    type="button"
                    disabled={!!loadingState}
                    onClick={() => runCompression(preset)}
                    className={`px-3 py-2.5 rounded-lg text-xs font-semibold border transition-colors cursor-pointer ${
                      active
                        ? 'bg-indigo-600 border-indigo-600 text-white'
                        : 'bg-slate-50 dark:bg-slate-800/70 border-slate-200 dark:border-slate-700 text-slate-700 dark:text-slate-200 hover:border-indigo-400'
                    }`}
                  >
                    {formatPresetLabel(preset)}
                  </button>
                );
              })}
            </div>

            <div className="pt-4 border-t border-slate-100 dark:border-slate-800 space-y-2.5">
              {result ? (
                <button
                  type="button"
                  onClick={() => saveAs(result.blob, result.fileName)}
                  className="w-full flex items-center justify-center gap-2 px-4 py-2.5 rounded-lg bg-indigo-600 hover:bg-indigo-700 text-white text-sm font-semibold transition-colors cursor-pointer"
                >
                  <Minimize2 className="w-4 h-4" />
                  <span>Download Compressed PDF</span>
                </button>
              ) : (
                <button
                  type="button"
                  disabled={!!loadingState}
                  onClick={() => runCompression(targetKB)}
                  className="w-full flex items-center justify-center gap-2 px-4 py-2.5 rounded-lg bg-indigo-600 hover:bg-indigo-700 disabled:opacity-50 text-white text-sm font-semibold transition-colors cursor-pointer"
                >
                  <Minimize2 className="w-4 h-4" />
                  <span>Compress & Download PDF</span>
                </button>
              )}

              <button
                type="button"
                onClick={handleReset}
                className="w-full flex items-center justify-center gap-2 px-4 py-2 rounded-lg border border-slate-200 dark:border-slate-700 text-slate-600 dark:text-slate-300 hover:bg-slate-50 dark:hover:bg-slate-800 text-xs font-medium transition-colors cursor-pointer"
              >
                <RotateCcw className="w-3.5 h-3.5" />
                <span>Clear / Start Over</span>
              </button>
            </div>
          </aside>
        </div>
      )}
    </div>
  );
}
