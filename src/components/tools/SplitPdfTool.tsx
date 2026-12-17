import { useState } from 'react';
import { saveAs } from 'file-saver';
import { Check, RotateCcw, Scissors } from 'lucide-react';
import { ProcessedOutput } from '../../types/pdf';
import { isPdfFile, parsePageRanges } from '../../utils/format';
import { LoadedPdfSummary, loadPdfSummary, splitExtractPdf } from '../../utils/pdfEngine';
import { DropZone } from '../DropZone';
import { ProcessingBar } from '../ProcessingBar';
import { ResultBanner } from '../ResultBanner';

interface SplitPdfToolProps {
  onToast: (t: { type: 'error' | 'success' | 'info'; title: string; description?: string }) => void;
}

export function SplitPdfTool({ onToast }: SplitPdfToolProps) {
  const [pdf, setPdf] = useState<LoadedPdfSummary | null>(null);
  const [selected, setSelected] = useState<Set<number>>(new Set());
  const [rangeText, setRangeText] = useState('');
  const [mode, setMode] = useState<'single' | 'zip'>('single');
  const [loadingState, setLoadingState] = useState<{ label: string; progress?: number } | null>(null);
  const [result, setResult] = useState<ProcessedOutput | null>(null);

  const handleFile = async (files: File[]) => {
    const file = files[0];
    if (!file || !isPdfFile(file)) {
      onToast({
        type: 'error',
        title: 'Invalid file type',
        description: 'Please upload a valid PDF (.pdf) file.',
      });
      return;
    }

    setResult(null);
    setLoadingState({ label: `Loading ${file.name}...`, progress: 15 });
    try {
      const summary = await loadPdfSummary(file, {
        onProgress: (done, total) => {
          setLoadingState({
            label: `Rendering page thumbnails (${done}/${total})...`,
            progress: Math.round((done / total) * 100),
          });
        },
      });
      setPdf(summary);
      setSelected(new Set(Array.from({ length: summary.pageCount }, (_, i) => i)));
      setRangeText(`1-${summary.pageCount}`);
    } catch (err) {
      onToast({
        type: 'error',
        title: 'Could not open PDF',
        description: err instanceof Error ? err.message : 'Unable to read file.',
      });
    } finally {
      setLoadingState(null);
    }
  };

  const togglePage = (idx: number) => {
    setSelected((prev) => {
      const next = new Set(prev);
      if (next.has(idx)) next.delete(idx);
      else next.add(idx);
      return next;
    });
    setResult(null);
  };

  const selectAll = () => {
    if (!pdf) return;
    setSelected(new Set(Array.from({ length: pdf.pageCount }, (_, i) => i)));
    setRangeText(`1-${pdf.pageCount}`);
    setResult(null);
  };

  const deselectAll = () => {
    setSelected(new Set());
    setRangeText('');
    setResult(null);
  };

  const applyRangeInput = (value: string) => {
    setRangeText(value);
    if (!pdf) return;
    if (!value.trim()) {
      setSelected(new Set());
      return;
    }
    const parsed = parsePageRanges(value, pdf.pageCount);
    setSelected(new Set(parsed));
    setResult(null);
  };

  const handleProcess = async () => {
    if (!pdf) return;
    const sorted = Array.from(selected).sort((a, b) => a - b);
    if (mode === 'single' && sorted.length === 0) {
      onToast({
        type: 'error',
        title: 'No pages selected',
        description: 'Select at least one page to extract.',
      });
      return;
    }

    setLoadingState({
      label: mode === 'single' ? 'Extracting selected pages...' : 'Splitting pages into ZIP archive...',
      progress: 50,
    });
    try {
      const indicesToExport =
        sorted.length > 0
          ? sorted
          : Array.from({ length: pdf.pageCount }, (_, i) => i);

      const { blob, fileName } = await splitExtractPdf(
        pdf.bytes,
        indicesToExport,
        mode,
        pdf.file.name
      );

      saveAs(blob, fileName);
      setResult({
        blob,
        fileName,
        sizeBytes: blob.size,
        summaryNote:
          mode === 'single'
            ? `${indicesToExport.length} ${indicesToExport.length === 1 ? 'page' : 'pages'} extracted`
            : `${indicesToExport.length} individual PDFs zipped`,
      });
    } catch (err) {
      onToast({
        type: 'error',
        title: 'Split failed',
        description: err instanceof Error ? err.message : 'Unable to split PDF.',
      });
    } finally {
      setLoadingState(null);
    }
  };

  const handleReset = () => {
    setPdf(null);
    setSelected(new Set());
    setRangeText('');
    setResult(null);
  };

  if (!pdf && !loadingState) {
    return (
      <DropZone
        accept="application/pdf,.pdf"
        acceptLabel="Single PDF file (.pdf)"
        title="Drop a PDF to split or extract pages"
        subtitle="Click individual page thumbnails or type ranges like 1-3, 5, 8."
        onFilesSelected={handleFile}
      />
    );
  }

  return (
    <div>
      {loadingState && <ProcessingBar label={loadingState.label} progress={loadingState.progress} />}
      {result && <ResultBanner result={result} onReset={handleReset} />}

      {pdf && (
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
          {/* Main Canvas (~70%) */}
          <div className="lg:col-span-8">
            {/* Quick Selection Bar */}
            <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-3.5 mb-4 flex flex-wrap items-center justify-between gap-3">
              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={selectAll}
                  className="px-3 py-1.5 rounded-lg text-xs font-semibold bg-slate-100 dark:bg-slate-800 hover:bg-slate-200 dark:hover:bg-slate-700 text-slate-700 dark:text-slate-200 transition-colors cursor-pointer"
                >
                  Select All
                </button>
                <button
                  type="button"
                  onClick={deselectAll}
                  className="px-3 py-1.5 rounded-lg text-xs font-semibold bg-slate-100 dark:bg-slate-800 hover:bg-slate-200 dark:hover:bg-slate-700 text-slate-700 dark:text-slate-200 transition-colors cursor-pointer"
                >
                  Deselect All
                </button>
              </div>

              <div className="flex items-center gap-2 flex-1 min-w-[200px] max-w-xs">
                <label
                  htmlFor="split-range-input"
                  className="text-xs font-medium text-slate-500 dark:text-slate-400 whitespace-nowrap"
                >
                  Range:
                </label>
                <input
                  id="split-range-input"
                  type="text"
                  value={rangeText}
                  onChange={(e) => applyRangeInput(e.target.value)}
                  placeholder="e.g. 1-3, 5, 8"
                  className="w-full px-3 py-1.5 rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 text-xs font-mono text-slate-900 dark:text-white focus:outline-none focus:ring-2 focus:ring-indigo-500/30 focus:border-indigo-500"
                />
              </div>
            </div>

            {/* Thumbnail Grid */}
            <div className="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-4 gap-3.5">
              {pdf.thumbnails.map((thumb, idx) => {
                const isSelected = selected.has(idx);
                return (
                  <button
                    key={idx}
                    type="button"
                    onClick={() => togglePage(idx)}
                    className={`group relative text-left rounded-xl p-2.5 bg-white dark:bg-slate-900 transition-all cursor-pointer ${
                      isSelected
                        ? 'border-2 border-indigo-600 ring-2 ring-indigo-500/20'
                        : 'border border-slate-200 dark:border-slate-800 opacity-75 hover:opacity-100 hover:border-slate-300'
                    }`}
                  >
                    <span
                      className={`absolute top-4 right-4 z-10 w-6 h-6 rounded-full flex items-center justify-center transition-colors ${
                        isSelected
                          ? 'bg-indigo-600 text-white shadow-sm'
                          : 'bg-white/90 dark:bg-slate-800/90 border border-slate-300 dark:border-slate-600 text-transparent'
                      }`}
                    >
                      <Check className="w-3.5 h-3.5" />
                    </span>

                    <div className="aspect-[3/4] w-full rounded-lg bg-slate-100 dark:bg-slate-800 overflow-hidden border border-slate-200/70 dark:border-slate-700/70 flex items-center justify-center">
                      <img
                        src={thumb}
                        alt={`Page ${idx + 1}`}
                        className="w-full h-full object-contain"
                      />
                    </div>
                    <p className="mt-2 text-xs font-mono font-medium text-slate-700 dark:text-slate-300 text-center tabular-nums">
                      Page {idx + 1}
                    </p>
                  </button>
                );
              })}
            </div>
          </div>

          {/* Action Sidebar (~30%) */}
          <aside className="lg:col-span-4 rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-5 lg:sticky lg:top-24">
            <h3 className="text-sm font-semibold text-slate-900 dark:text-white mb-3">
              Output Mode
            </h3>

            <div className="space-y-2 mb-5">
              <button
                type="button"
                onClick={() => setMode('single')}
                className={`w-full text-left p-3 rounded-lg border transition-colors cursor-pointer ${
                  mode === 'single'
                    ? 'border-indigo-600 bg-indigo-50/70 dark:bg-indigo-950/40'
                    : 'border-slate-200 dark:border-slate-800 hover:bg-slate-50 dark:hover:bg-slate-800/60'
                }`}
              >
                <p className="text-xs font-semibold text-slate-900 dark:text-white">
                  Extract Selected to 1 PDF
                </p>
                <p className="text-[11px] text-slate-500 dark:text-slate-400 mt-0.5">
                  Combines only your checked pages into a single new PDF.
                </p>
              </button>

              <button
                type="button"
                onClick={() => setMode('zip')}
                className={`w-full text-left p-3 rounded-lg border transition-colors cursor-pointer ${
                  mode === 'zip'
                    ? 'border-indigo-600 bg-indigo-50/70 dark:bg-indigo-950/40'
                    : 'border-slate-200 dark:border-slate-800 hover:bg-slate-50 dark:hover:bg-slate-800/60'
                }`}
              >
                <p className="text-xs font-semibold text-slate-900 dark:text-white">
                  Split Every Page into .zip
                </p>
                <p className="text-[11px] text-slate-500 dark:text-slate-400 mt-0.5">
                  Saves each selected page as a separate PDF file inside a ZIP archive.
                </p>
              </button>
            </div>

            <div className="pt-4 border-t border-slate-100 dark:border-slate-800 space-y-3">
              <div className="flex items-center justify-between text-xs text-slate-600 dark:text-slate-400">
                <span>Selected Pages</span>
                <span className="font-mono font-semibold text-slate-900 dark:text-white tabular-nums">
                  {selected.size} / {pdf.pageCount}
                </span>
              </div>

              <button
                type="button"
                disabled={!!loadingState || (mode === 'single' && selected.size === 0)}
                onClick={handleProcess}
                className="w-full flex items-center justify-center gap-2 px-4 py-2.5 rounded-lg bg-indigo-600 hover:bg-indigo-700 disabled:opacity-50 text-white text-sm font-semibold transition-colors cursor-pointer"
              >
                <Scissors className="w-4 h-4" />
                <span>
                  {mode === 'single'
                    ? `Extract ${selected.size} ${selected.size === 1 ? 'Page' : 'Pages'}`
                    : 'Download All as .ZIP'}
                </span>
              </button>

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
