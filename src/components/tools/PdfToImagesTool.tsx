import { useState } from 'react';
import { saveAs } from 'file-saver';
import { Check, FileImage, RotateCcw } from 'lucide-react';
import { ProcessedOutput } from '../../types/pdf';
import { isPdfFile } from '../../utils/format';
import { LoadedPdfSummary, loadPdfSummary, pdfToImages } from '../../utils/pdfEngine';
import { DropZone } from '../DropZone';
import { ProcessingBar } from '../ProcessingBar';
import { ResultBanner } from '../ResultBanner';

interface PdfToImagesToolProps {
  onToast: (t: { type: 'error' | 'success' | 'info'; title: string; description?: string }) => void;
}

export function PdfToImagesTool({ onToast }: PdfToImagesToolProps) {
  const [pdf, setPdf] = useState<LoadedPdfSummary | null>(null);
  const [selected, setSelected] = useState<Set<number>>(new Set());
  const [format, setFormat] = useState<'jpg' | 'png'>('jpg');
  const [dpi, setDpi] = useState<72 | 300>(300);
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
            label: `Rendering page previews (${done}/${total})...`,
            progress: Math.round((done / total) * 100),
          });
        },
      });
      setPdf(summary);
      setSelected(new Set(Array.from({ length: summary.pageCount }, (_, i) => i)));
    } catch (err) {
      onToast({
        type: 'error',
        title: 'Could not open PDF',
        description: err instanceof Error ? err.message : 'Unable to read PDF.',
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

  const handleExport = async () => {
    if (!pdf || selected.size === 0) return;
    const sorted = Array.from(selected).sort((a, b) => a - b);
    setLoadingState({
      label: `Exporting ${sorted.length} ${sorted.length === 1 ? 'page' : 'pages'} at ${dpi} DPI...`,
      progress: 5,
    });

    try {
      const { blob, fileName } = await pdfToImages(
        pdf.bytes,
        sorted,
        format,
        dpi,
        pdf.file.name,
        (done, total) => {
          setLoadingState({
            label: `Rendering ${format.toUpperCase()} (${done}/${total})...`,
            progress: Math.round((done / total) * 100),
          });
        }
      );

      saveAs(blob, fileName);
      setResult({
        blob,
        fileName,
        sizeBytes: blob.size,
        summaryNote: `${sorted.length} ${sorted.length === 1 ? 'image' : 'images'} · ${format.toUpperCase()} · ${dpi} DPI`,
      });
    } catch (err) {
      onToast({
        type: 'error',
        title: 'Export failed',
        description: err instanceof Error ? err.message : 'Could not render images.',
      });
    } finally {
      setLoadingState(null);
    }
  };

  const handleReset = () => {
    setPdf(null);
    setSelected(new Set());
    setResult(null);
  };

  if (!pdf && !loadingState) {
    return (
      <DropZone
        accept="application/pdf,.pdf"
        acceptLabel="Single PDF file (.pdf)"
        title="Drop a PDF to convert pages to images"
        subtitle="Export individual pages as JPG or PNG at Standard (72 DPI) or High Quality (300 DPI)."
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
            <div className="flex items-center justify-between mb-3">
              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={() =>
                    setSelected(new Set(Array.from({ length: pdf.pageCount }, (_, i) => i)))
                  }
                  className="px-3 py-1.5 rounded-lg text-xs font-semibold bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-800 cursor-pointer"
                >
                  Select All
                </button>
                <button
                  type="button"
                  onClick={() => setSelected(new Set())}
                  className="px-3 py-1.5 rounded-lg text-xs font-semibold bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-800 cursor-pointer"
                >
                  Deselect All
                </button>
              </div>
              <span className="text-xs font-mono text-slate-500 dark:text-slate-400 tabular-nums">
                {selected.size} / {pdf.pageCount} selected
              </span>
            </div>

            <div className="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-4 gap-3.5">
              {pdf.thumbnails.map((thumb, idx) => {
                const isSelected = selected.has(idx);
                return (
                  <button
                    key={idx}
                    type="button"
                    onClick={() => togglePage(idx)}
                    className={`relative text-left rounded-xl p-2.5 bg-white dark:bg-slate-900 transition-all cursor-pointer ${
                      isSelected
                        ? 'border-2 border-indigo-600 ring-2 ring-indigo-500/20'
                        : 'border border-slate-200 dark:border-slate-800 opacity-70 hover:opacity-100'
                    }`}
                  >
                    <span
                      className={`absolute top-4 right-4 z-10 w-6 h-6 rounded-md flex items-center justify-center transition-colors ${
                        isSelected
                          ? 'bg-indigo-600 text-white'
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

          {/* Right Sidebar (~30%) */}
          <aside className="lg:col-span-4 rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-5 lg:sticky lg:top-24 space-y-5">
            <div>
              <h3 className="text-xs font-semibold text-slate-700 dark:text-slate-300 mb-2">
                Image Format
              </h3>
              <div className="grid grid-cols-2 gap-2 p-1 rounded-lg bg-slate-100 dark:bg-slate-800">
                <button
                  type="button"
                  onClick={() => setFormat('jpg')}
                  className={`py-2 px-3 rounded-md text-xs font-semibold transition-colors cursor-pointer ${
                    format === 'jpg'
                      ? 'bg-white dark:bg-slate-900 text-slate-900 dark:text-white shadow-xs'
                      : 'text-slate-600 dark:text-slate-400'
                  }`}
                >
                  JPG (Smaller)
                </button>
                <button
                  type="button"
                  onClick={() => setFormat('png')}
                  className={`py-2 px-3 rounded-md text-xs font-semibold transition-colors cursor-pointer ${
                    format === 'png'
                      ? 'bg-white dark:bg-slate-900 text-slate-900 dark:text-white shadow-xs'
                      : 'text-slate-600 dark:text-slate-400'
                  }`}
                >
                  PNG (Lossless)
                </button>
              </div>
            </div>

            <div>
              <h3 className="text-xs font-semibold text-slate-700 dark:text-slate-300 mb-2">
                Resolution (DPI)
              </h3>
              <div className="space-y-2">
                <button
                  type="button"
                  onClick={() => setDpi(72)}
                  className={`w-full text-left p-3 rounded-lg border transition-colors cursor-pointer ${
                    dpi === 72
                      ? 'border-indigo-600 bg-indigo-50/70 dark:bg-indigo-950/40'
                      : 'border-slate-200 dark:border-slate-800 hover:bg-slate-50 dark:hover:bg-slate-800/60'
                  }`}
                >
                  <div className="flex items-center justify-between">
                    <span className="text-xs font-semibold text-slate-900 dark:text-white">
                      Standard (72 DPI)
                    </span>
                    <span className="text-[11px] font-mono text-slate-500">1x</span>
                  </div>
                  <p className="text-[11px] text-slate-500 dark:text-slate-400 mt-0.5">
                    Best for web & email sharing
                  </p>
                </button>

                <button
                  type="button"
                  onClick={() => setDpi(300)}
                  className={`w-full text-left p-3 rounded-lg border transition-colors cursor-pointer ${
                    dpi === 300
                      ? 'border-indigo-600 bg-indigo-50/70 dark:bg-indigo-950/40'
                      : 'border-slate-200 dark:border-slate-800 hover:bg-slate-50 dark:hover:bg-slate-800/60'
                  }`}
                >
                  <div className="flex items-center justify-between">
                    <span className="text-xs font-semibold text-slate-900 dark:text-white">
                      High Quality (300 DPI)
                    </span>
                    <span className="text-[11px] font-mono text-indigo-600 dark:text-indigo-400">
                      4.2x
                    </span>
                  </div>
                  <p className="text-[11px] text-slate-500 dark:text-slate-400 mt-0.5">
                    Best for print, slides & zoom
                  </p>
                </button>
              </div>
            </div>

            <div className="pt-3 border-t border-slate-100 dark:border-slate-800 space-y-2.5">
              <button
                type="button"
                disabled={selected.size === 0 || !!loadingState}
                onClick={handleExport}
                className="w-full flex items-center justify-center gap-2 px-4 py-2.5 rounded-lg bg-indigo-600 hover:bg-indigo-700 disabled:opacity-50 text-white text-sm font-semibold transition-colors cursor-pointer"
              >
                <FileImage className="w-4 h-4" />
                <span>
                  {selected.size === 1
                    ? `Download ${format.toUpperCase()} Image`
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
