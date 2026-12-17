import { useState } from 'react';
import { createWorker } from 'tesseract.js';
import { saveAs } from 'file-saver';
import {
  Check,
  Copy,
  Download,
  RotateCcw,
  ScanText,
} from 'lucide-react';
import {
  isPdfFile,
  isSupportedImageFile,
  stripExtension,
} from '../../utils/format';
import {
  LoadedPdfSummary,
  loadPdfSummary,
  renderSinglePdfPage,
} from '../../utils/pdfEngine';
import { DropZone } from '../DropZone';
import { ProcessingBar } from '../ProcessingBar';

const OCR_LANGUAGES = [
  { code: 'eng', label: 'English' },
  { code: 'spa', label: 'Spanish' },
  { code: 'fra', label: 'French' },
  { code: 'deu', label: 'German' },
  { code: 'ita', label: 'Italian' },
  { code: 'por', label: 'Portuguese' },
  { code: 'nld', label: 'Dutch' },
  { code: 'hin', label: 'Hindi' },
  { code: 'jpn', label: 'Japanese' },
  { code: 'chi_sim', label: 'Chinese (Simplified)' },
];

interface OcrSource {
  kind: 'pdf' | 'image';
  fileName: string;
  pdfSummary?: LoadedPdfSummary;
  imageUrl?: string;
}

interface OcrExtractToolProps {
  onToast: (t: { type: 'error' | 'success' | 'info'; title: string; description?: string }) => void;
}

export function OcrExtractTool({ onToast }: OcrExtractToolProps) {
  const [source, setSource] = useState<OcrSource | null>(null);
  const [selectedPages, setSelectedPages] = useState<Set<number>>(new Set());
  const [language, setLanguage] = useState<string>('eng');
  const [extractedText, setExtractedText] = useState<string>('');
  const [hasRun, setHasRun] = useState(false);
  const [copied, setCopied] = useState(false);
  const [loadingState, setLoadingState] = useState<{ label: string; progress?: number } | null>(null);

  const handleFiles = async (files: File[]) => {
    const file = files[0];
    if (!file) return;

    if (!isPdfFile(file) && !isSupportedImageFile(file)) {
      onToast({
        type: 'error',
        title: 'Unsupported file type',
        description: 'Please upload a PDF (.pdf) or an image (.jpg, .png, .webp).',
      });
      return;
    }

    setExtractedText('');
    setHasRun(false);

    if (isPdfFile(file)) {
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
        setSource({ kind: 'pdf', fileName: file.name, pdfSummary: summary });
        setSelectedPages(new Set(Array.from({ length: summary.pageCount }, (_, i) => i)));
      } catch (err) {
        onToast({
          type: 'error',
          title: 'Could not open PDF',
          description: err instanceof Error ? err.message : 'Unable to read PDF.',
        });
      } finally {
        setLoadingState(null);
      }
    } else {
      const url = URL.createObjectURL(file);
      setSource({ kind: 'image', fileName: file.name, imageUrl: url });
      setSelectedPages(new Set([0]));
    }
  };

  const togglePage = (idx: number) => {
    setSelectedPages((prev) => {
      const next = new Set(prev);
      if (next.has(idx)) next.delete(idx);
      else next.add(idx);
      return next;
    });
  };

  const runOcr = async () => {
    if (!source) return;
    if (source.kind === 'pdf' && selectedPages.size === 0) {
      onToast({
        type: 'error',
        title: 'No pages selected',
        description: 'Select at least one page to scan with OCR.',
      });
      return;
    }

    setLoadingState({ label: 'Initializing Tesseract OCR engine...', progress: 5 });
    let activePageLabel = '';

    const worker = await createWorker(language, 1, {
      logger: (m) => {
        if (m.status === 'recognizing text') {
          const pct = Math.round((m.progress || 0) * 100);
          setLoadingState({
            label: activePageLabel
              ? `${activePageLabel} · Recognizing text...`
              : 'Recognizing text...',
            progress: Math.max(10, pct),
          });
        } else if (m.status) {
          setLoadingState({
            label: `Loading OCR model (${m.status})...`,
            progress: Math.round((m.progress || 0.15) * 100),
          });
        }
      },
    });

    try {
      if (source.kind === 'image' && source.imageUrl) {
        activePageLabel = source.fileName;
        const res = await worker.recognize(source.imageUrl);
        setExtractedText(res.data.text.trim());
        setHasRun(true);
      } else if (source.kind === 'pdf' && source.pdfSummary) {
        const sortedPages = Array.from(selectedPages).sort((a, b) => a - b);
        const chunks: string[] = [];

        for (let i = 0; i < sortedPages.length; i++) {
          const pageIdx = sortedPages[i];
          activePageLabel = `Scanning page ${pageIdx + 1} (${i + 1}/${sortedPages.length})`;
          setLoadingState({
            label: `${activePageLabel}...`,
            progress: Math.round((i / sortedPages.length) * 100),
          });

          const rendered = await renderSinglePdfPage(
            source.pdfSummary.bytes,
            pageIdx,
            2.2
          );
          const res = await worker.recognize(rendered.dataUrl);
          const pageText = res.data.text.trim();
          chunks.push(
            sortedPages.length > 1
              ? `--- Page ${pageIdx + 1} ---\n${pageText || '(No text detected)'}`
              : pageText
          );
        }

        setExtractedText(chunks.join('\n\n'));
        setHasRun(true);
      }
    } catch (err) {
      onToast({
        type: 'error',
        title: 'OCR extraction failed',
        description: err instanceof Error ? err.message : 'Unable to run OCR on this file.',
      });
    } finally {
      await worker.terminate().catch(() => {});
      setLoadingState(null);
    }
  };

  const handleCopy = async () => {
    if (!extractedText) return;
    try {
      await navigator.clipboard.writeText(extractedText);
      setCopied(true);
      setTimeout(() => setCopied(false), 2000);
    } catch {
      onToast({
        type: 'error',
        title: 'Copy failed',
        description: 'Browser clipboard access was blocked.',
      });
    }
  };

  const handleDownloadTxt = () => {
    if (!source || !extractedText) return;
    const blob = new Blob([extractedText], { type: 'text/plain;charset=utf-8' });
    const fileName = `${stripExtension(source.fileName) || 'extracted'}-ocr.txt`;
    saveAs(blob, fileName);
  };

  const handleReset = () => {
    if (source?.imageUrl) URL.revokeObjectURL(source.imageUrl);
    setSource(null);
    setSelectedPages(new Set());
    setExtractedText('');
    setHasRun(false);
    setCopied(false);
  };

  if (!source && !loadingState) {
    return (
      <DropZone
        accept="application/pdf,.pdf,image/jpeg,image/jpg,image/png,image/webp,.jpg,.jpeg,.png,.webp"
        acceptLabel="PDF or Image (.pdf, .jpg, .png, .webp)"
        title="Drop a scanned PDF or image to extract text"
        subtitle="Runs Tesseract.js OCR 100% locally in your browser with copy and .txt export."
        onFilesSelected={handleFiles}
      />
    );
  }

  const wordCount = extractedText.trim()
    ? extractedText.trim().split(/\s+/).length
    : 0;

  return (
    <div>
      {loadingState && (
        <ProcessingBar label={loadingState.label} progress={loadingState.progress} />
      )}

      {source && (
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
          {/* Main Canvas (~70%): Extracted Text Panel + Page/Image Preview */}
          <div className="lg:col-span-8 space-y-5">
            {/* Extracted Text Output Area */}
            {hasRun && (
              <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-5">
                <div className="flex flex-wrap items-center justify-between gap-3 mb-3">
                  <div>
                    <h3 className="text-sm font-semibold text-slate-900 dark:text-white">
                      Extracted Text
                    </h3>
                    <p className="text-xs text-slate-500 dark:text-slate-400 font-mono tabular-nums">
                      {wordCount.toLocaleString()} words ·{' '}
                      {extractedText.length.toLocaleString()} characters
                    </p>
                  </div>

                  <div className="flex items-center gap-2">
                    <button
                      type="button"
                      onClick={handleCopy}
                      className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 hover:bg-slate-100 dark:hover:bg-slate-700 text-xs font-semibold text-slate-700 dark:text-slate-200 cursor-pointer"
                    >
                      {copied ? (
                        <>
                          <Check className="w-3.5 h-3.5 text-emerald-600" />
                          <span>Copied</span>
                        </>
                      ) : (
                        <>
                          <Copy className="w-3.5 h-3.5" />
                          <span>Copy Text</span>
                        </>
                      )}
                    </button>
                    <button
                      type="button"
                      onClick={handleDownloadTxt}
                      className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-indigo-600 hover:bg-indigo-700 text-white text-xs font-semibold cursor-pointer"
                    >
                      <Download className="w-3.5 h-3.5" />
                      <span>Download .txt</span>
                    </button>
                  </div>
                </div>

                <textarea
                  value={extractedText}
                  onChange={(e) => setExtractedText(e.target.value)}
                  rows={14}
                  placeholder="No visible text was detected."
                  className="w-full rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 p-3.5 text-sm font-mono text-slate-800 dark:text-slate-200 focus:outline-none focus:ring-2 focus:ring-indigo-500/30 focus:border-indigo-500 leading-relaxed"
                />
              </div>
            )}

            {/* Source Preview */}
            {source.kind === 'image' && source.imageUrl && (
              <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-5">
                <p className="text-xs font-semibold text-slate-600 dark:text-slate-300 mb-3">
                  Image Preview · {source.fileName}
                </p>
                <div className="rounded-lg bg-slate-100 dark:bg-slate-800/80 p-4 flex items-center justify-center max-h-[460px] overflow-hidden">
                  <img
                    src={source.imageUrl}
                    alt={source.fileName}
                    className="max-h-[420px] w-auto object-contain rounded"
                  />
                </div>
              </div>
            )}

            {source.kind === 'pdf' && source.pdfSummary && (
              <div>
                <div className="flex items-center justify-between mb-3">
                  <div className="flex items-center gap-2">
                    <button
                      type="button"
                      onClick={() =>
                        setSelectedPages(
                          new Set(
                            Array.from(
                              { length: source.pdfSummary!.pageCount },
                              (_, i) => i
                            )
                          )
                        )
                      }
                      className="px-3 py-1.5 rounded-lg text-xs font-semibold bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 text-slate-700 dark:text-slate-200 cursor-pointer"
                    >
                      Select All Pages
                    </button>
                    <button
                      type="button"
                      onClick={() => setSelectedPages(new Set())}
                      className="px-3 py-1.5 rounded-lg text-xs font-semibold bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 text-slate-700 dark:text-slate-200 cursor-pointer"
                    >
                      Deselect All
                    </button>
                  </div>
                  <span className="text-xs font-mono text-slate-500 dark:text-slate-400 tabular-nums">
                    {selectedPages.size} / {source.pdfSummary.pageCount} pages selected
                  </span>
                </div>

                <div className="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-4 gap-3.5">
                  {source.pdfSummary.thumbnails.map((thumb, idx) => {
                    const isSelected = selectedPages.has(idx);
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
                          className={`absolute top-4 right-4 z-10 w-6 h-6 rounded-md flex items-center justify-center ${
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
            )}
          </div>

          {/* Right Sidebar (~30%) */}
          <aside className="lg:col-span-4 rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-5 lg:sticky lg:top-24 space-y-4">
            <div>
              <h3 className="text-sm font-semibold text-slate-900 dark:text-white mb-1">
                OCR Settings
              </h3>
              <p className="text-xs text-slate-500 dark:text-slate-400">
                Tesseract.js scans page images locally inside your browser.
              </p>
            </div>

            <div>
              <label
                htmlFor="ocr-language"
                className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1.5"
              >
                Document Language
              </label>
              <select
                id="ocr-language"
                value={language}
                onChange={(e) => setLanguage(e.target.value)}
                disabled={!!loadingState}
                className="w-full px-3 py-2 rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 text-sm text-slate-900 dark:text-white focus:outline-none focus:ring-2 focus:ring-indigo-500/30 focus:border-indigo-500"
              >
                {OCR_LANGUAGES.map((lang) => (
                  <option key={lang.code} value={lang.code}>
                    {lang.label}
                  </option>
                ))}
              </select>
            </div>

            <div className="pt-3 border-t border-slate-100 dark:border-slate-800 space-y-2.5">
              <button
                type="button"
                disabled={
                  !!loadingState ||
                  (source.kind === 'pdf' && selectedPages.size === 0)
                }
                onClick={runOcr}
                className="w-full flex items-center justify-center gap-2 px-4 py-2.5 rounded-lg bg-indigo-600 hover:bg-indigo-700 disabled:opacity-50 text-white text-sm font-semibold transition-colors cursor-pointer"
              >
                <ScanText className="w-4 h-4" />
                <span>
                  {hasRun ? 'Re-scan with OCR' : 'Extract Text (OCR)'}
                </span>
              </button>

              {hasRun && extractedText && (
                <button
                  type="button"
                  onClick={handleDownloadTxt}
                  className="w-full flex items-center justify-center gap-2 px-4 py-2 rounded-lg border border-indigo-200 dark:border-indigo-800 bg-indigo-50 dark:bg-indigo-950/40 text-indigo-700 dark:text-indigo-300 text-xs font-semibold cursor-pointer"
                >
                  <Download className="w-3.5 h-3.5" />
                  <span>Download .txt File</span>
                </button>
              )}

              <button
                type="button"
                disabled={!!loadingState}
                onClick={handleReset}
                className="w-full flex items-center justify-center gap-2 px-4 py-2 rounded-lg border border-slate-200 dark:border-slate-700 text-slate-600 dark:text-slate-300 hover:bg-slate-50 dark:hover:bg-slate-800 disabled:opacity-40 text-xs font-medium transition-colors cursor-pointer"
              >
                <RotateCcw className="w-3.5 h-3.5" />
                <span>Process Another File</span>
              </button>
            </div>
          </aside>
        </div>
      )}
    </div>
  );
}
