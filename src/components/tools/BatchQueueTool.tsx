import { useRef, useState } from 'react';
import JSZip from 'jszip';
import { saveAs } from 'file-saver';
import { PDFDocument } from 'pdf-lib';
import {
  AlertCircle,
  CheckCircle2,
  Eye,
  EyeOff,
  FilePlus2,
  FolderKanban,
  Loader2,
  Play,
  RotateCcw,
  Trash2,
} from 'lucide-react';
import { ProcessedOutput } from '../../types/pdf';
import { formatBytes, isPdfFile, stripExtension } from '../../utils/format';
import {
  compressPdfToTargetKB,
  pdfToImages,
  protectPdfWithPassword,
  rotateAndReorderPdf,
  splitExtractPdf,
} from '../../utils/pdfEngine';
import { DropZone } from '../DropZone';
import { ResultBanner } from '../ResultBanner';

type BatchOperation =
  | 'compress'
  | 'rotate'
  | 'pdf-to-images'
  | 'protect'
  | 'split';

interface BatchQueueItem {
  id: string;
  file: File;
  bytes: Uint8Array;
  pageCount: number | null;
  status: 'pending' | 'processing' | 'done' | 'error';
  progress: number;
  statusText: string;
  outputSizeBytes?: number;
  error?: string;
}

interface BatchQueueToolProps {
  onToast: (t: { type: 'error' | 'success' | 'info'; title: string; description?: string }) => void;
}

export function BatchQueueTool({ onToast }: BatchQueueToolProps) {
  const [queue, setQueue] = useState<BatchQueueItem[]>([]);
  const [operation, setOperation] = useState<BatchOperation>('compress');

  // Tool configuration options
  const [targetKB, setTargetKB] = useState<number>(200);
  const [rotateAngle, setRotateAngle] = useState<number>(90);
  const [imageFormat, setImageFormat] = useState<'jpg' | 'png'>('jpg');
  const [imageDpi, setImageDpi] = useState<72 | 300>(300);
  const [batchPassword, setBatchPassword] = useState<string>('');
  const [showPassword, setShowPassword] = useState<boolean>(false);

  const [isRunning, setIsRunning] = useState(false);
  const [result, setResult] = useState<ProcessedOutput | null>(null);
  const addMoreRef = useRef<HTMLInputElement>(null);

  const ingestFiles = async (files: File[]) => {
    const valid = files.filter(isPdfFile);
    const skipped = files.length - valid.length;
    if (skipped > 0) {
      onToast({
        type: 'error',
        title: 'Unsupported file skipped',
        description: `${skipped} file(s) were not valid PDF documents.`,
      });
    }
    if (valid.length === 0) return;

    setResult(null);
    const newItems: BatchQueueItem[] = [];
    for (const file of valid) {
      try {
        const bytes = new Uint8Array(await file.arrayBuffer());
        let pageCount: number | null = null;
        try {
          const doc = await PDFDocument.load(bytes, { ignoreEncryption: true });
          pageCount = doc.getPageCount();
        } catch {
          pageCount = null;
        }
        newItems.push({
          id: `bq-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`,
          file,
          bytes,
          pageCount,
          status: 'pending',
          progress: 0,
          statusText: 'Ready',
        });
      } catch {
        onToast({
          type: 'error',
          title: `Could not read ${file.name}`,
        });
      }
    }

    setQueue((prev) => [...prev, ...newItems]);
  };

  const updateItem = (id: string, patch: Partial<BatchQueueItem>) => {
    setQueue((prev) =>
      prev.map((item) => (item.id === id ? { ...item, ...patch } : item))
    );
  };

  const removeItem = (id: string) => {
    if (isRunning) return;
    setQueue((prev) => prev.filter((item) => item.id !== id));
    setResult(null);
  };

  const handleRunBatch = async () => {
    if (queue.length === 0 || isRunning) return;

    if (operation === 'protect' && !batchPassword) {
      onToast({
        type: 'error',
        title: 'Password required',
        description: 'Enter a password to lock all PDFs in the queue.',
      });
      return;
    }

    setIsRunning(true);
    setResult(null);

    // Reset all items to pending
    setQueue((prev) =>
      prev.map((item) => ({
        ...item,
        status: 'pending',
        progress: 0,
        statusText: 'Queued',
        outputSizeBytes: undefined,
        error: undefined,
      }))
    );

    const zip = new JSZip();
    const usedNames = new Map<string, number>();
    let successCount = 0;

    const getUniqueBaseName = (fileName: string) => {
      const rawBase = stripExtension(fileName) || 'document';
      const count = (usedNames.get(rawBase) ?? 0) + 1;
      usedNames.set(rawBase, count);
      return count === 1 ? rawBase : `${rawBase}-${count}`;
    };

    try {
      for (const item of queue) {
        const baseName = getUniqueBaseName(item.file.name);
        updateItem(item.id, {
          status: 'processing',
          progress: 10,
          statusText: 'Starting...',
        });

        try {
          if (operation === 'compress') {
            const comp = await compressPdfToTargetKB(
              item.bytes,
              targetKB,
              (pct, status) => {
                updateItem(item.id, { progress: pct, statusText: status });
              }
            );
            zip.file(`${baseName}-compressed.pdf`, comp.bytes);
            updateItem(item.id, {
              status: 'done',
              progress: 100,
              statusText: `Compressed (${formatBytes(comp.sizeBytes)})`,
              outputSizeBytes: comp.sizeBytes,
            });
            successCount += 1;
          } else if (operation === 'rotate') {
            updateItem(item.id, {
              progress: 45,
              statusText: `Rotating pages (${rotateAngle > 0 ? '+' : ''}${rotateAngle}°)...`,
            });
            const doc = await PDFDocument.load(item.bytes);
            const ops = Array.from({ length: doc.getPageCount() }, (_, idx) => ({
              originalIndex: idx,
              rotationDelta: rotateAngle,
            }));
            const outBytes = await rotateAndReorderPdf(item.bytes, ops);
            zip.file(`${baseName}-rotated.pdf`, outBytes);
            updateItem(item.id, {
              status: 'done',
              progress: 100,
              statusText: `Rotated (${formatBytes(outBytes.byteLength)})`,
              outputSizeBytes: outBytes.byteLength,
            });
            successCount += 1;
          } else if (operation === 'pdf-to-images') {
            const doc = await PDFDocument.load(item.bytes);
            const totalPages = doc.getPageCount();
            const indices = Array.from({ length: totalPages }, (_, i) => i);
            const effectiveDpi = imageDpi === 300 ? 300 : 72;
            const exportRes = await pdfToImages(
              item.bytes,
              indices,
              imageFormat,
              effectiveDpi,
              baseName,
              (done, total) => {
                updateItem(item.id, {
                  progress: Math.round((done / total) * 90),
                  statusText: `Rendering page ${done}/${total}...`,
                });
              }
            );

            if (totalPages === 1) {
              zip.file(`${baseName}.${imageFormat}`, exportRes.blob);
            } else {
              // Unpack per-PDF zip into a clean subfolder in combined ZIP
              const subZip = await JSZip.loadAsync(exportRes.blob);
              const folder = zip.folder(baseName);
              for (const [entryName, entry] of Object.entries(subZip.files)) {
                if (!entry.dir && folder) {
                  folder.file(entryName, await entry.async('uint8array'));
                }
              }
            }

            updateItem(item.id, {
              status: 'done',
              progress: 100,
              statusText: `${totalPages} ${imageFormat.toUpperCase()} ${
                totalPages === 1 ? 'image' : 'images'
              }`,
              outputSizeBytes: exportRes.blob.size,
            });
            successCount += 1;
          } else if (operation === 'protect') {
            updateItem(item.id, {
              progress: 50,
              statusText: 'Encrypting locally...',
            });
            const encrypted = await protectPdfWithPassword(
              item.bytes,
              batchPassword
            );
            zip.file(`${baseName}-protected.pdf`, encrypted);
            updateItem(item.id, {
              status: 'done',
              progress: 100,
              statusText: `Protected (${formatBytes(encrypted.byteLength)})`,
              outputSizeBytes: encrypted.byteLength,
            });
            successCount += 1;
          } else if (operation === 'split') {
            updateItem(item.id, {
              progress: 40,
              statusText: 'Splitting pages...',
            });
            const doc = await PDFDocument.load(item.bytes);
            const count = doc.getPageCount();
            const indices = Array.from({ length: count }, (_, i) => i);
            const splitRes = await splitExtractPdf(
              item.bytes,
              indices,
              'zip',
              baseName
            );
            const subZip = await JSZip.loadAsync(splitRes.blob);
            const folder = zip.folder(baseName);
            for (const [entryName, entry] of Object.entries(subZip.files)) {
              if (!entry.dir && folder) {
                folder.file(entryName, await entry.async('uint8array'));
              }
            }
            updateItem(item.id, {
              status: 'done',
              progress: 100,
              statusText: `Split into ${count} PDFs`,
              outputSizeBytes: splitRes.blob.size,
            });
            successCount += 1;
          }
        } catch (err) {
          const msg =
            err instanceof Error ? err.message : 'Failed to process file.';
          updateItem(item.id, {
            status: 'error',
            progress: 100,
            statusText: 'Failed',
            error: msg,
          });
        }
      }

      if (successCount === 0) {
        onToast({
          type: 'error',
          title: 'Batch queue finished with errors',
          description: 'No files completed successfully.',
        });
        return;
      }

      const zipBlob = await zip.generateAsync({ type: 'blob' });
      const zipName = `localpdf-batch-${operation}.zip`;
      saveAs(zipBlob, zipName);

      setResult({
        blob: zipBlob,
        fileName: zipName,
        sizeBytes: zipBlob.size,
        summaryNote: `${successCount} of ${queue.length} files packaged in ZIP`,
        warning:
          successCount < queue.length
            ? `${queue.length - successCount} file(s) failed and were excluded from the ZIP archive.`
            : undefined,
      });
    } finally {
      setIsRunning(false);
    }
  };

  const handleReset = () => {
    if (isRunning) return;
    setQueue([]);
    setResult(null);
  };

  const overallProgress =
    queue.length === 0
      ? 0
      : Math.round(
          queue.reduce((acc, item) => acc + item.progress, 0) / queue.length
        );

  if (queue.length === 0) {
    return (
      <DropZone
        accept="application/pdf,.pdf"
        acceptLabel="Multiple PDF files (.pdf)"
        multiple
        title="Drop multiple PDFs for batch processing"
        subtitle="Apply one configuration across all files and download a single combined ZIP archive."
        onFilesSelected={ingestFiles}
      />
    );
  }

  return (
    <div>
      {result && (
        <ResultBanner
          result={result}
          onReset={handleReset}
          resetLabel="Clear Queue"
        />
      )}

      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
        {/* Main Queue Canvas (~70%) */}
        <div className="lg:col-span-8 space-y-4">
          <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4 flex flex-wrap items-center justify-between gap-3">
            <div>
              <h3 className="text-sm font-semibold text-slate-900 dark:text-white">
                Batch Queue ({queue.length} {queue.length === 1 ? 'file' : 'files'})
              </h3>
              <p className="text-xs text-slate-500 dark:text-slate-400">
                Files process sequentially in your browser and combine into one ZIP.
              </p>
            </div>

            <div className="flex items-center gap-2">
              <button
                type="button"
                disabled={isRunning}
                onClick={() => addMoreRef.current?.click()}
                className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 hover:bg-slate-100 dark:hover:bg-slate-700 disabled:opacity-50 text-xs font-semibold text-slate-700 dark:text-slate-200 cursor-pointer"
              >
                <FilePlus2 className="w-3.5 h-3.5" />
                <span>Add PDFs</span>
              </button>
              <input
                ref={addMoreRef}
                type="file"
                accept="application/pdf,.pdf"
                multiple
                className="hidden"
                onChange={(e) => {
                  if (e.target.files) ingestFiles(Array.from(e.target.files));
                  e.target.value = '';
                }}
              />
            </div>
          </div>

          {/* Overall batch progress bar while running or done */}
          {(isRunning || overallProgress > 0) && (
            <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4">
              <div className="flex items-center justify-between text-xs font-medium mb-2">
                <span className="text-slate-700 dark:text-slate-300">
                  {isRunning ? 'Batch Progress' : 'Batch Completed'}
                </span>
                <span className="font-mono font-semibold text-indigo-600 dark:text-indigo-400 tabular-nums">
                  {overallProgress}%
                </span>
              </div>
              <div className="w-full h-2 rounded-full bg-slate-100 dark:bg-slate-800 overflow-hidden">
                <div
                  className="h-full bg-indigo-600 dark:bg-indigo-500 transition-all duration-150"
                  style={{ width: `${overallProgress}%` }}
                />
              </div>
            </div>
          )}

          {/* Per-file progress list */}
          <div className="space-y-2.5">
            {queue.map((item, idx) => (
              <div
                key={item.id}
                className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4"
              >
                <div className="flex items-start justify-between gap-3">
                  <div className="flex items-start gap-3 min-w-0 flex-1">
                    <span className="w-6 h-6 rounded-md bg-slate-100 dark:bg-slate-800 text-xs font-mono font-semibold text-slate-600 dark:text-slate-300 flex items-center justify-center shrink-0 tabular-nums">
                      {idx + 1}
                    </span>
                    <div className="min-w-0 flex-1">
                      <p className="text-sm font-medium text-slate-900 dark:text-white truncate">
                        {item.file.name}
                      </p>
                      <div className="flex flex-wrap items-center gap-2 text-xs text-slate-500 dark:text-slate-400 mt-0.5 tabular-nums">
                        <span className="font-mono">
                          {formatBytes(item.file.size)}
                        </span>
                        {item.pageCount !== null && (
                          <>
                            <span aria-hidden="true">·</span>
                            <span className="font-mono">
                              {item.pageCount}{' '}
                              {item.pageCount === 1 ? 'page' : 'pages'}
                            </span>
                          </>
                        )}
                        <span aria-hidden="true">·</span>
                        <span
                          className={
                            item.status === 'done'
                              ? 'text-emerald-600 dark:text-emerald-400 font-medium'
                              : item.status === 'error'
                              ? 'text-rose-600 dark:text-rose-400 font-medium'
                              : item.status === 'processing'
                              ? 'text-indigo-600 dark:text-indigo-400 font-medium'
                              : ''
                          }
                        >
                          {item.statusText}
                        </span>
                      </div>
                    </div>
                  </div>

                  <div className="flex items-center gap-2 shrink-0">
                    {item.status === 'processing' && (
                      <Loader2 className="w-4 h-4 animate-spin text-indigo-600 dark:text-indigo-400" />
                    )}
                    {item.status === 'done' && (
                      <CheckCircle2 className="w-4 h-4 text-emerald-600 dark:text-emerald-400" />
                    )}
                    {item.status === 'error' && (
                      <AlertCircle className="w-4 h-4 text-rose-600 dark:text-rose-400" />
                    )}
                    <button
                      type="button"
                      disabled={isRunning}
                      onClick={() => removeItem(item.id)}
                      aria-label={`Remove ${item.file.name}`}
                      className="p-1.5 rounded-md text-slate-400 hover:text-rose-600 hover:bg-rose-50 dark:hover:bg-rose-950/50 disabled:opacity-40 cursor-pointer"
                    >
                      <Trash2 className="w-4 h-4" />
                    </button>
                  </div>
                </div>

                {/* Per-file progress bar */}
                {(item.status === 'processing' || item.status === 'done') && (
                  <div className="mt-3 w-full h-1.5 rounded-full bg-slate-100 dark:bg-slate-800 overflow-hidden">
                    <div
                      className={`h-full transition-all duration-150 ${
                        item.status === 'done'
                          ? 'bg-emerald-500'
                          : 'bg-indigo-600'
                      }`}
                      style={{ width: `${item.progress}%` }}
                    />
                  </div>
                )}

                {item.error && (
                  <p className="mt-2 text-xs text-rose-600 dark:text-rose-400">
                    {item.error}
                  </p>
                )}
              </div>
            ))}
          </div>
        </div>

        {/* Right Sidebar (~30%): Batch Configuration */}
        <aside className="lg:col-span-4 rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-5 lg:sticky lg:top-24 space-y-5">
          <div>
            <h3 className="text-sm font-semibold text-slate-900 dark:text-white mb-2">
              Batch Action
            </h3>
            <div className="space-y-1.5">
              {(
                [
                  {
                    id: 'compress',
                    title: 'Compress PDFs',
                    desc: 'Shrink every PDF under a target KB size',
                  },
                  {
                    id: 'rotate',
                    title: 'Rotate All Pages',
                    desc: 'Rotate every page in every PDF uniformly',
                  },
                  {
                    id: 'pdf-to-images',
                    title: 'Export as Images',
                    desc: 'Render all pages to JPG or PNG folders',
                  },
                  {
                    id: 'protect',
                    title: 'Protect with Password',
                    desc: 'Lock every PDF with a shared password',
                  },
                  {
                    id: 'split',
                    title: 'Split Every Page',
                    desc: 'Burst each PDF into single-page files',
                  },
                ] as const
              ).map((opt) => (
                <button
                  key={opt.id}
                  type="button"
                  disabled={isRunning}
                  onClick={() => {
                    setOperation(opt.id);
                    setResult(null);
                  }}
                  className={`w-full text-left p-2.5 rounded-lg border transition-colors cursor-pointer disabled:opacity-60 ${
                    operation === opt.id
                      ? 'border-indigo-600 bg-indigo-50/70 dark:bg-indigo-950/40'
                      : 'border-slate-200 dark:border-slate-800 hover:bg-slate-50 dark:hover:bg-slate-800/60'
                  }`}
                >
                  <p className="text-xs font-semibold text-slate-900 dark:text-white">
                    {opt.title}
                  </p>
                  <p className="text-[11px] text-slate-500 dark:text-slate-400">
                    {opt.desc}
                  </p>
                </button>
              ))}
            </div>
          </div>

          {/* Operation-Specific Configuration */}
          {operation === 'compress' && (
            <div>
              <h4 className="text-xs font-semibold text-slate-700 dark:text-slate-300 mb-2">
                Target Size Limit
              </h4>
              <div className="grid grid-cols-2 gap-2">
                {[100, 200, 500, 2048].map((kb) => (
                  <button
                    key={kb}
                    type="button"
                    disabled={isRunning}
                    onClick={() => setTargetKB(kb)}
                    className={`py-2 px-2.5 rounded-lg text-xs font-semibold border transition-colors cursor-pointer ${
                      targetKB === kb
                        ? 'bg-indigo-600 border-indigo-600 text-white'
                        : 'bg-slate-50 dark:bg-slate-800 border-slate-200 dark:border-slate-700 text-slate-700 dark:text-slate-200'
                    }`}
                  >
                    {kb >= 1024 ? `Under ${kb / 1024} MB` : `Under ${kb} KB`}
                  </button>
                ))}
              </div>
            </div>
          )}

          {operation === 'rotate' && (
            <div>
              <h4 className="text-xs font-semibold text-slate-700 dark:text-slate-300 mb-2">
                Rotation Angle
              </h4>
              <div className="grid grid-cols-3 gap-1.5 p-1 rounded-lg bg-slate-100 dark:bg-slate-800">
                {[
                  { label: '-90° Left', val: -90 },
                  { label: '+90° Right', val: 90 },
                  { label: '180° Flip', val: 180 },
                ].map((opt) => (
                  <button
                    key={opt.val}
                    type="button"
                    disabled={isRunning}
                    onClick={() => setRotateAngle(opt.val)}
                    className={`py-1.5 px-2 rounded-md text-xs font-medium transition-colors cursor-pointer ${
                      rotateAngle === opt.val
                        ? 'bg-white dark:bg-slate-900 text-slate-900 dark:text-white shadow-xs'
                        : 'text-slate-600 dark:text-slate-400'
                    }`}
                  >
                    {opt.label}
                  </button>
                ))}
              </div>
            </div>
          )}

          {operation === 'pdf-to-images' && (
            <div className="space-y-3">
              <div>
                <h4 className="text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1.5">
                  Format
                </h4>
                <div className="grid grid-cols-2 gap-1.5 p-1 rounded-lg bg-slate-100 dark:bg-slate-800">
                  {(['jpg', 'png'] as const).map((fmt) => (
                    <button
                      key={fmt}
                      type="button"
                      disabled={isRunning}
                      onClick={() => setImageFormat(fmt)}
                      className={`py-1.5 rounded-md text-xs font-semibold uppercase cursor-pointer ${
                        imageFormat === fmt
                          ? 'bg-white dark:bg-slate-900 text-slate-900 dark:text-white shadow-xs'
                          : 'text-slate-600 dark:text-slate-400'
                      }`}
                    >
                      {fmt}
                    </button>
                  ))}
                </div>
              </div>
              <div>
                <h4 className="text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1.5">
                  Quality
                </h4>
                <div className="grid grid-cols-2 gap-1.5 p-1 rounded-lg bg-slate-100 dark:bg-slate-800">
                  {[
                    { label: '72 DPI', val: 72 as const },
                    { label: '300 DPI', val: 300 as const },
                  ].map((d) => (
                    <button
                      key={d.val}
                      type="button"
                      disabled={isRunning}
                      onClick={() => setImageDpi(d.val)}
                      className={`py-1.5 rounded-md text-xs font-semibold cursor-pointer ${
                        imageDpi === d.val
                          ? 'bg-white dark:bg-slate-900 text-slate-900 dark:text-white shadow-xs'
                          : 'text-slate-600 dark:text-slate-400'
                      }`}
                    >
                      {d.label}
                    </button>
                  ))}
                </div>
              </div>
            </div>
          )}

          {operation === 'protect' && (
            <div>
              <label
                htmlFor="batch-password"
                className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1.5"
              >
                Password for All PDFs
              </label>
              <div className="relative">
                <input
                  id="batch-password"
                  type={showPassword ? 'text' : 'password'}
                  value={batchPassword}
                  onChange={(e) => setBatchPassword(e.target.value)}
                  disabled={isRunning}
                  placeholder="Enter password"
                  className="w-full pl-3 pr-10 py-2 rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 text-sm text-slate-900 dark:text-white focus:outline-none focus:ring-2 focus:ring-indigo-500/30 focus:border-indigo-500"
                />
                <button
                  type="button"
                  onClick={() => setShowPassword((s) => !s)}
                  aria-label={showPassword ? 'Hide password' : 'Show password'}
                  className="absolute right-3 top-1/2 -translate-y-1/2 text-slate-400 hover:text-slate-600 cursor-pointer"
                >
                  {showPassword ? (
                    <EyeOff className="w-4 h-4" />
                  ) : (
                    <Eye className="w-4 h-4" />
                  )}
                </button>
              </div>
            </div>
          )}

          <div className="pt-3 border-t border-slate-100 dark:border-slate-800 space-y-2.5">
            <button
              type="button"
              disabled={isRunning || queue.length === 0}
              onClick={handleRunBatch}
              className="w-full flex items-center justify-center gap-2 px-4 py-2.5 rounded-lg bg-indigo-600 hover:bg-indigo-700 disabled:opacity-50 text-white text-sm font-semibold transition-colors cursor-pointer"
            >
              {isRunning ? (
                <>
                  <Loader2 className="w-4 h-4 animate-spin" />
                  <span>Processing Queue...</span>
                </>
              ) : (
                <>
                  <Play className="w-4 h-4" />
                  <span>Run Batch & Download .ZIP</span>
                </>
              )}
            </button>

            {result && (
              <button
                type="button"
                onClick={() => saveAs(result.blob, result.fileName)}
                className="w-full flex items-center justify-center gap-2 px-4 py-2 rounded-lg border border-indigo-200 dark:border-indigo-800 bg-indigo-50 dark:bg-indigo-950/40 text-indigo-700 dark:text-indigo-300 text-xs font-semibold cursor-pointer"
              >
                <FolderKanban className="w-3.5 h-3.5" />
                <span>Download Combined .ZIP</span>
              </button>
            )}

            <button
              type="button"
              disabled={isRunning}
              onClick={handleReset}
              className="w-full flex items-center justify-center gap-2 px-4 py-2 rounded-lg border border-slate-200 dark:border-slate-700 text-slate-600 dark:text-slate-300 hover:bg-slate-50 dark:hover:bg-slate-800 disabled:opacity-40 text-xs font-medium transition-colors cursor-pointer"
            >
              <RotateCcw className="w-3.5 h-3.5" />
              <span>Clear Queue</span>
            </button>
          </div>
        </aside>
      </div>
    </div>
  );
}
