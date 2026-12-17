import { useEffect, useRef, useState } from 'react';
import { saveAs } from 'file-saver';
import {
  ChevronLeft,
  ChevronRight,
  Eraser,
  PenTool,
  Plus,
  RotateCcw,
  Trash2,
  Type,
  Upload,
} from 'lucide-react';
import { ProcessedOutput, SignaturePlacement } from '../../types/pdf';
import { isPdfFile, isSupportedImageFile, stripExtension } from '../../utils/format';
import {
  applySignaturesToPdf,
  LoadedPdfSummary,
  loadPdfSummary,
  renderSinglePdfPage,
  uint8ToPdfBlob,
} from '../../utils/pdfEngine';
import { DropZone } from '../DropZone';
import { ProcessingBar } from '../ProcessingBar';
import { ResultBanner } from '../ResultBanner';

type SignTab = 'draw' | 'type' | 'upload';
type InkColor = '#0F172A' | '#1E3A8A' | '#B91C1C';
type CursiveFont = 'Dancing Script' | 'Great Vibes' | 'Pacifico';

const INK_COLORS: { label: string; value: InkColor }[] = [
  { label: 'Black', value: '#0F172A' },
  { label: 'Navy Blue', value: '#1E3A8A' },
  { label: 'Red', value: '#B91C1C' },
];

const CURSIVE_FONTS: { label: string; family: CursiveFont; className: string }[] = [
  { label: 'Dancing Script', family: 'Dancing Script', className: 'font-sig-dancing' },
  { label: 'Great Vibes', family: 'Great Vibes', className: 'font-sig-vibes' },
  { label: 'Pacifico', family: 'Pacifico', className: 'font-sig-pacifico' },
];

interface SignPdfToolProps {
  onToast: (t: { type: 'error' | 'success' | 'info'; title: string; description?: string }) => void;
}

export function SignPdfTool({ onToast }: SignPdfToolProps) {
  const [pdf, setPdf] = useState<LoadedPdfSummary | null>(null);
  const [currentPage, setCurrentPage] = useState(0);
  const [pagePreview, setPagePreview] = useState<{ dataUrl: string; width: number; height: number } | null>(null);
  const [placements, setPlacements] = useState<SignaturePlacement[]>([]);
  const [selectedSigId, setSelectedSigId] = useState<string | null>(null);

  // Signature creator state
  const [activeTab, setActiveTab] = useState<SignTab>('draw');
  const [inkColor, setInkColor] = useState<InkColor>('#0F172A');
  const [typedName, setTypedName] = useState('');
  const [selectedFont, setSelectedFont] = useState<CursiveFont>('Dancing Script');
  const [hasDrawn, setHasDrawn] = useState(false);

  // Upload signature state
  const [uploadedRawImg, setUploadedRawImg] = useState<HTMLImageElement | null>(null);
  const [uploadThreshold, setUploadThreshold] = useState<number>(200);
  const [uploadedCleanDataUrl, setUploadedCleanDataUrl] = useState<string | null>(null);

  const [loadingState, setLoadingState] = useState<{ label: string; progress?: number } | null>(null);
  const [result, setResult] = useState<ProcessedOutput | null>(null);

  const drawCanvasRef = useRef<HTMLCanvasElement>(null);
  const isDrawingRef = useRef(false);
  const pageContainerRef = useRef<HTMLDivElement>(null);
  const uploadSigRef = useRef<HTMLInputElement>(null);

  // Render crisp single page view whenever PDF or currentPage changes
  useEffect(() => {
    let cancelled = false;
    if (!pdf) return;
    renderSinglePdfPage(pdf.bytes, currentPage, 1.6)
      .then((res) => {
        if (!cancelled) setPagePreview(res);
      })
      .catch(() => {
        if (!cancelled) {
          setPagePreview({
            dataUrl: pdf.thumbnails[currentPage],
            width: pdf.pageDimensions[currentPage]?.width || 600,
            height: pdf.pageDimensions[currentPage]?.height || 800,
          });
        }
      });
    return () => {
      cancelled = true;
    };
  }, [pdf, currentPage]);

  // Process uploaded signature image with white-background transparency threshold
  useEffect(() => {
    if (!uploadedRawImg) {
      setUploadedCleanDataUrl(null);
      return;
    }
    const maxW = 500;
    const scale = Math.min(1, maxW / uploadedRawImg.width);
    const w = Math.max(1, Math.round(uploadedRawImg.width * scale));
    const h = Math.max(1, Math.round(uploadedRawImg.height * scale));
    const canvas = document.createElement('canvas');
    canvas.width = w;
    canvas.height = h;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    ctx.drawImage(uploadedRawImg, 0, 0, w, h);
    const imgData = ctx.getImageData(0, 0, w, h);
    const data = imgData.data;

    for (let i = 0; i < data.length; i += 4) {
      const r = data[i];
      const g = data[i + 1];
      const b = data[i + 2];
      const brightness = 0.299 * r + 0.587 * g + 0.114 * b;
      if (brightness > uploadThreshold) {
        data[i + 3] = 0; // transparent background
      } else {
        // Slightly boost ink darkness for crisp signature contrast
        const factor = Math.max(0, brightness / uploadThreshold);
        data[i] = Math.round(r * factor);
        data[i + 1] = Math.round(g * factor);
        data[i + 2] = Math.round(b * factor);
      }
    }
    ctx.putImageData(imgData, 0, 0);
    setUploadedCleanDataUrl(canvas.toDataURL('image/png'));
  }, [uploadedRawImg, uploadThreshold]);

  const handleFile = async (files: File[]) => {
    const file = files[0];
    if (!file || !isPdfFile(file)) {
      onToast({
        type: 'error',
        title: 'Invalid file type',
        description: 'Please upload a valid PDF (.pdf) document.',
      });
      return;
    }

    setResult(null);
    setPlacements([]);
    setCurrentPage(0);
    setLoadingState({ label: `Loading ${file.name}...`, progress: 20 });
    try {
      const summary = await loadPdfSummary(file, {
        onProgress: (done, total) => {
          setLoadingState({
            label: `Preparing document (${done}/${total} pages)...`,
            progress: Math.round((done / total) * 100),
          });
        },
      });
      setPdf(summary);
    } catch (err) {
      onToast({
        type: 'error',
        title: 'Could not load PDF',
        description: err instanceof Error ? err.message : 'Unable to read PDF.',
      });
    } finally {
      setLoadingState(null);
    }
  };

  // Drawing canvas handlers (Pointer Events for mouse, touch, stylus)
  const getCanvasPoint = (e: React.PointerEvent<HTMLCanvasElement>) => {
    const canvas = drawCanvasRef.current!;
    const rect = canvas.getBoundingClientRect();
    return {
      x: ((e.clientX - rect.left) / rect.width) * canvas.width,
      y: ((e.clientY - rect.top) / rect.height) * canvas.height,
    };
  };

  const handlePointerDown = (e: React.PointerEvent<HTMLCanvasElement>) => {
    const canvas = drawCanvasRef.current;
    if (!canvas) return;
    canvas.setPointerCapture(e.pointerId);
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    const pt = getCanvasPoint(e);
    ctx.strokeStyle = inkColor;
    ctx.lineWidth = 3.5;
    ctx.lineCap = 'round';
    ctx.lineJoin = 'round';
    ctx.beginPath();
    ctx.moveTo(pt.x, pt.y);
    isDrawingRef.current = true;
    setHasDrawn(true);
  };

  const handlePointerMove = (e: React.PointerEvent<HTMLCanvasElement>) => {
    if (!isDrawingRef.current || !drawCanvasRef.current) return;
    const ctx = drawCanvasRef.current.getContext('2d');
    if (!ctx) return;
    const pt = getCanvasPoint(e);
    ctx.lineTo(pt.x, pt.y);
    ctx.stroke();
  };

  const handlePointerUp = () => {
    isDrawingRef.current = false;
  };

  const clearDrawPad = () => {
    const canvas = drawCanvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    ctx?.clearRect(0, 0, canvas.width, canvas.height);
    setHasDrawn(false);
  };

  const generateSignatureDataUrl = (): { dataUrl: string; aspectRatio: number } | null => {
    if (activeTab === 'draw') {
      const canvas = drawCanvasRef.current;
      if (!canvas || !hasDrawn) {
        onToast({
          type: 'error',
          title: 'Draw your signature first',
          description: 'Use your mouse, touch, or stylus on the signature pad.',
        });
        return null;
      }
      return {
        dataUrl: canvas.toDataURL('image/png'),
        aspectRatio: canvas.width / canvas.height,
      };
    }

    if (activeTab === 'type') {
      const text = typedName.trim();
      if (!text) {
        onToast({
          type: 'error',
          title: 'Enter your name',
          description: 'Type your name in the signature box before placing.',
        });
        return null;
      }
      const canvas = document.createElement('canvas');
      canvas.width = 640;
      canvas.height = 180;
      const ctx = canvas.getContext('2d')!;
      ctx.clearRect(0, 0, canvas.width, canvas.height);
      ctx.fillStyle = inkColor;
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.font = `72px "${selectedFont}", cursive`;
      ctx.fillText(text, canvas.width / 2, canvas.height / 2, canvas.width - 40);
      return {
        dataUrl: canvas.toDataURL('image/png'),
        aspectRatio: canvas.width / canvas.height,
      };
    }

    if (!uploadedCleanDataUrl || !uploadedRawImg) {
      onToast({
        type: 'error',
        title: 'Upload a signature image',
        description: 'Choose a photo or scan of your handwritten signature.',
      });
      return null;
    }

    return {
      dataUrl: uploadedCleanDataUrl,
      aspectRatio: uploadedRawImg.width / Math.max(1, uploadedRawImg.height),
    };
  };

  const handlePlaceSignature = () => {
    const generated = generateSignatureDataUrl();
    if (!generated) return;

    const wRatio = 0.28;
    const pageAspect =
      pagePreview && pagePreview.height > 0
        ? pagePreview.width / pagePreview.height
        : 0.75;
    const hRatio = Math.min(0.25, Math.max(0.06, (wRatio * pageAspect) / generated.aspectRatio));

    const newSig: SignaturePlacement = {
      id: `sig-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
      pageIndex: currentPage,
      dataUrl: generated.dataUrl,
      xRatio: 0.36,
      yRatio: 0.72,
      wRatio,
      hRatio,
    };

    setPlacements((prev) => [...prev, newSig]);
    setSelectedSigId(newSig.id);
    setResult(null);
  };

  // Dragging placed signature on page
  const startMoveSignature = (e: React.PointerEvent, sig: SignaturePlacement) => {
    e.stopPropagation();
    setSelectedSigId(sig.id);
    const container = pageContainerRef.current;
    if (!container) return;
    const rect = container.getBoundingClientRect();
    const startX = e.clientX;
    const startY = e.clientY;
    const origX = sig.xRatio;
    const origY = sig.yRatio;

    const onMove = (moveEvt: PointerEvent) => {
      const dxRatio = (moveEvt.clientX - startX) / rect.width;
      const dyRatio = (moveEvt.clientY - startY) / rect.height;
      setPlacements((prev) =>
        prev.map((item) => {
          if (item.id !== sig.id) return item;
          return {
            ...item,
            xRatio: Math.min(1 - item.wRatio, Math.max(0, origX + dxRatio)),
            yRatio: Math.min(1 - item.hRatio, Math.max(0, origY + dyRatio)),
          };
        })
      );
      setResult(null);
    };

    const onUp = () => {
      window.removeEventListener('pointermove', onMove);
      window.removeEventListener('pointerup', onUp);
    };

    window.addEventListener('pointermove', onMove);
    window.addEventListener('pointerup', onUp);
  };

  // Resizing placed signature from bottom-right handle
  const startResizeSignature = (e: React.PointerEvent, sig: SignaturePlacement) => {
    e.stopPropagation();
    const container = pageContainerRef.current;
    if (!container) return;
    const rect = container.getBoundingClientRect();
    const startX = e.clientX;
    const origW = sig.wRatio;
    const origH = sig.hRatio;
    const aspectRatioRatio = origH / Math.max(0.01, origW);

    const onMove = (moveEvt: PointerEvent) => {
      const dxRatio = (moveEvt.clientX - startX) / rect.width;
      const nextW = Math.min(1 - sig.xRatio, Math.max(0.08, origW + dxRatio));
      const nextH = Math.min(1 - sig.yRatio, Math.max(0.04, nextW * aspectRatioRatio));
      setPlacements((prev) =>
        prev.map((item) =>
          item.id === sig.id ? { ...item, wRatio: nextW, hRatio: nextH } : item
        )
      );
      setResult(null);
    };

    const onUp = () => {
      window.removeEventListener('pointermove', onMove);
      window.removeEventListener('pointerup', onUp);
    };

    window.addEventListener('pointermove', onMove);
    window.addEventListener('pointerup', onUp);
  };

  const handleApplyAndDownload = async () => {
    if (!pdf || placements.length === 0) {
      onToast({
        type: 'error',
        title: 'No signature placed',
        description: 'Create and place at least one signature on a page first.',
      });
      return;
    }

    setLoadingState({ label: 'Embedding signatures into PDF...', progress: 50 });
    try {
      const signedBytes = await applySignaturesToPdf(pdf.bytes, placements);
      const blob = uint8ToPdfBlob(signedBytes);
      const fileName = `${stripExtension(pdf.file.name)}-signed.pdf`;

      saveAs(blob, fileName);
      setResult({
        blob,
        fileName,
        sizeBytes: blob.size,
        summaryNote: `${placements.length} ${placements.length === 1 ? 'signature' : 'signatures'} applied`,
      });
    } catch (err) {
      onToast({
        type: 'error',
        title: 'Could not sign PDF',
        description: err instanceof Error ? err.message : 'Error embedding signature.',
      });
    } finally {
      setLoadingState(null);
    }
  };

  const handleReset = () => {
    setPdf(null);
    setPagePreview(null);
    setPlacements([]);
    setSelectedSigId(null);
    setResult(null);
  };

  if (!pdf && !loadingState) {
    return (
      <DropZone
        accept="application/pdf,.pdf"
        acceptLabel="Single PDF file (.pdf)"
        title="Drop a PDF to sign"
        subtitle="Draw, type in cursive, or upload a signature photo and drag it onto any page."
        onFilesSelected={handleFile}
      />
    );
  }

  const currentPagePlacements = placements.filter((p) => p.pageIndex === currentPage);

  return (
    <div>
      {loadingState && <ProcessingBar label={loadingState.label} progress={loadingState.progress} />}
      {result && <ResultBanner result={result} onReset={handleReset} />}

      {pdf && (
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
          {/* Main Canvas (~70%): Full-width Interactive Page Viewer */}
          <div className="lg:col-span-8">
            <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-3.5 mb-4 flex items-center justify-between gap-3">
              <div className="flex items-center gap-2">
                <button
                  type="button"
                  disabled={currentPage === 0}
                  onClick={() => setCurrentPage((p) => Math.max(0, p - 1))}
                  aria-label="Previous page"
                  className="p-2 rounded-lg border border-slate-200 dark:border-slate-700 text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800 disabled:opacity-40 cursor-pointer"
                >
                  <ChevronLeft className="w-4 h-4" />
                </button>
                <span className="text-xs font-mono font-semibold text-slate-700 dark:text-slate-200 px-2 tabular-nums">
                  Page {currentPage + 1} of {pdf.pageCount}
                </span>
                <button
                  type="button"
                  disabled={currentPage >= pdf.pageCount - 1}
                  onClick={() => setCurrentPage((p) => Math.min(pdf.pageCount - 1, p + 1))}
                  aria-label="Next page"
                  className="p-2 rounded-lg border border-slate-200 dark:border-slate-700 text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800 disabled:opacity-40 cursor-pointer"
                >
                  <ChevronRight className="w-4 h-4" />
                </button>
              </div>

              <span className="text-xs text-slate-500 dark:text-slate-400">
                Drag signature to position · Drag corner handle to resize
              </span>
            </div>

            <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-200/70 dark:bg-slate-950 p-4 sm:p-6 flex justify-center overflow-auto">
              <div
                ref={pageContainerRef}
                onClick={() => setSelectedSigId(null)}
                className="relative inline-block shadow-md bg-white select-none max-w-full"
              >
                {pagePreview ? (
                  <img
                    src={pagePreview.dataUrl}
                    alt={`PDF Page ${currentPage + 1}`}
                    className="block max-w-full h-auto pointer-events-none"
                    style={{ maxHeight: '72vh' }}
                  />
                ) : (
                  <div className="w-[500px] h-[680px] flex items-center justify-center text-sm text-slate-400">
                    Rendering page...
                  </div>
                )}

                {currentPagePlacements.map((sig) => {
                  const isSelected = selectedSigId === sig.id;
                  return (
                    <div
                      key={sig.id}
                      onPointerDown={(e) => startMoveSignature(e, sig)}
                      style={{
                        left: `${sig.xRatio * 100}%`,
                        top: `${sig.yRatio * 100}%`,
                        width: `${sig.wRatio * 100}%`,
                        height: `${sig.hRatio * 100}%`,
                        touchAction: 'none',
                      }}
                      className={`absolute cursor-move group ${
                        isSelected
                          ? 'ring-2 ring-indigo-600 bg-indigo-500/5'
                          : 'hover:ring-2 hover:ring-indigo-400/70'
                      }`}
                    >
                      <img
                        src={sig.dataUrl}
                        alt="Placed signature"
                        className="w-full h-full object-contain pointer-events-none"
                      />

                      <button
                        type="button"
                        onPointerDown={(e) => e.stopPropagation()}
                        onClick={(e) => {
                          e.stopPropagation();
                          setPlacements((prev) => prev.filter((p) => p.id !== sig.id));
                        }}
                        aria-label="Remove signature"
                        className="absolute -top-2.5 -right-2.5 w-6 h-6 rounded-full bg-rose-600 text-white flex items-center justify-center shadow-sm opacity-100 sm:opacity-0 sm:group-hover:opacity-100 transition-opacity cursor-pointer"
                      >
                        <Trash2 className="w-3 h-3" />
                      </button>

                      {/* Corner resize handle */}
                      <div
                        onPointerDown={(e) => startResizeSignature(e, sig)}
                        aria-label="Resize signature"
                        className="absolute -bottom-1.5 -right-1.5 w-4 h-4 rounded-sm bg-indigo-600 border-2 border-white shadow-sm cursor-nwse-resize"
                      />
                    </div>
                  );
                })}
              </div>
            </div>
          </div>

          {/* Right Sidebar (~30%): 3 Ways to Sign Panel */}
          <aside className="lg:col-span-4 rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-5 lg:sticky lg:top-24 space-y-4">
            <h3 className="text-sm font-semibold text-slate-900 dark:text-white">
              Create Your Signature
            </h3>

            {/* Mode Tabs */}
            <div className="grid grid-cols-3 gap-1 p-1 rounded-lg bg-slate-100 dark:bg-slate-800">
              <button
                type="button"
                onClick={() => setActiveTab('draw')}
                className={`flex items-center justify-center gap-1.5 py-2 rounded-md text-xs font-medium transition-colors cursor-pointer ${
                  activeTab === 'draw'
                    ? 'bg-white dark:bg-slate-900 text-slate-900 dark:text-white shadow-xs'
                    : 'text-slate-600 dark:text-slate-400'
                }`}
              >
                <PenTool className="w-3.5 h-3.5" />
                <span>Draw</span>
              </button>
              <button
                type="button"
                onClick={() => setActiveTab('type')}
                className={`flex items-center justify-center gap-1.5 py-2 rounded-md text-xs font-medium transition-colors cursor-pointer ${
                  activeTab === 'type'
                    ? 'bg-white dark:bg-slate-900 text-slate-900 dark:text-white shadow-xs'
                    : 'text-slate-600 dark:text-slate-400'
                }`}
              >
                <Type className="w-3.5 h-3.5" />
                <span>Type</span>
              </button>
              <button
                type="button"
                onClick={() => setActiveTab('upload')}
                className={`flex items-center justify-center gap-1.5 py-2 rounded-md text-xs font-medium transition-colors cursor-pointer ${
                  activeTab === 'upload'
                    ? 'bg-white dark:bg-slate-900 text-slate-900 dark:text-white shadow-xs'
                    : 'text-slate-600 dark:text-slate-400'
                }`}
              >
                <Upload className="w-3.5 h-3.5" />
                <span>Upload</span>
              </button>
            </div>

            {/* Ink Color Selector (for Draw & Type) */}
            {activeTab !== 'upload' && (
              <div className="flex items-center justify-between">
                <span className="text-xs font-medium text-slate-600 dark:text-slate-400">
                  Ink Color
                </span>
                <div className="flex items-center gap-2">
                  {INK_COLORS.map((c) => (
                    <button
                      key={c.value}
                      type="button"
                      onClick={() => setInkColor(c.value)}
                      title={c.label}
                      aria-label={`Ink color ${c.label}`}
                      style={{ backgroundColor: c.value }}
                      className={`w-6 h-6 rounded-full cursor-pointer transition-transform ${
                        inkColor === c.value
                          ? 'ring-2 ring-offset-2 ring-indigo-600 dark:ring-offset-slate-900 scale-110'
                          : 'opacity-80 hover:opacity-100'
                      }`}
                    />
                  ))}
                </div>
              </div>
            )}

            {/* Tab 1: Draw */}
            {activeTab === 'draw' && (
              <div>
                <div className="relative rounded-lg border border-slate-200 dark:border-slate-700 bg-white overflow-hidden">
                  <canvas
                    ref={drawCanvasRef}
                    width={480}
                    height={180}
                    onPointerDown={handlePointerDown}
                    onPointerMove={handlePointerMove}
                    onPointerUp={handlePointerUp}
                    onPointerCancel={handlePointerUp}
                    style={{ touchAction: 'none' }}
                    className="w-full h-36 cursor-crosshair block"
                  />
                  {!hasDrawn && (
                    <span className="pointer-events-none absolute inset-0 flex items-center justify-center text-xs text-slate-400">
                      Sign here with mouse or touch
                    </span>
                  )}
                </div>
                <div className="mt-2 flex justify-end">
                  <button
                    type="button"
                    onClick={clearDrawPad}
                    className="inline-flex items-center gap-1 text-xs font-medium text-slate-500 hover:text-slate-800 dark:hover:text-slate-200 cursor-pointer"
                  >
                    <Eraser className="w-3.5 h-3.5" />
                    <span>Clear</span>
                  </button>
                </div>
              </div>
            )}

            {/* Tab 2: Type */}
            {activeTab === 'type' && (
              <div className="space-y-3">
                <input
                  type="text"
                  value={typedName}
                  onChange={(e) => setTypedName(e.target.value)}
                  placeholder="Type your full name..."
                  className="w-full px-3 py-2 rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 text-sm text-slate-900 dark:text-white focus:outline-none focus:ring-2 focus:ring-indigo-500/30 focus:border-indigo-500"
                />

                <div className="space-y-2">
                  {CURSIVE_FONTS.map((font) => (
                    <button
                      key={font.family}
                      type="button"
                      onClick={() => setSelectedFont(font.family)}
                      className={`w-full px-3 py-2.5 rounded-lg border text-left bg-white transition-colors cursor-pointer ${
                        selectedFont === font.family
                          ? 'border-indigo-600 ring-2 ring-indigo-500/20'
                          : 'border-slate-200 hover:border-slate-300'
                      }`}
                    >
                      <span
                        style={{ color: inkColor }}
                        className={`block text-2xl truncate ${font.className}`}
                      >
                        {typedName.trim() || 'Alex Morgan'}
                      </span>
                      <span className="block text-[10px] text-slate-400 mt-0.5">
                        {font.label}
                      </span>
                    </button>
                  ))}
                </div>
              </div>
            )}

            {/* Tab 3: Upload */}
            {activeTab === 'upload' && (
              <div className="space-y-3">
                <input
                  ref={uploadSigRef}
                  type="file"
                  accept="image/png,image/jpeg,image/webp,.png,.jpg,.jpeg,.webp"
                  className="hidden"
                  onChange={(e) => {
                    const file = e.target.files?.[0];
                    if (!file || !isSupportedImageFile(file)) {
                      if (file) {
                        onToast({
                          type: 'error',
                          title: 'Invalid image',
                          description: 'Upload a PNG, JPG, or WebP photo of your signature.',
                        });
                      }
                      return;
                    }
                    const img = new Image();
                    img.onload = () => setUploadedRawImg(img);
                    img.src = URL.createObjectURL(file);
                    e.target.value = '';
                  }}
                />

                <button
                  type="button"
                  onClick={() => uploadSigRef.current?.click()}
                  className="w-full py-3 px-4 rounded-lg border border-dashed border-slate-300 dark:border-slate-700 hover:border-indigo-400 text-xs font-medium text-slate-600 dark:text-slate-300 transition-colors cursor-pointer"
                >
                  {uploadedCleanDataUrl ? 'Choose Different Signature Photo' : 'Select Signature Photo'}
                </button>

                {uploadedCleanDataUrl && (
                  <div className="space-y-2.5">
                    <div className="p-3 rounded-lg border border-slate-200 dark:border-slate-700 bg-[linear-gradient(45deg,#f1f5f9_25%,transparent_25%,transparent_75%,#f1f5f9_75%,#f1f5f9),linear-gradient(45deg,#f1f5f9_25%,transparent_25%,transparent_75%,#f1f5f9_75%,#f1f5f9)] bg-[length:16px_16px] bg-[position:0_0,8px_8px] flex items-center justify-center h-28">
                      <img
                        src={uploadedCleanDataUrl}
                        alt="Processed transparent signature"
                        className="max-h-24 w-auto object-contain"
                      />
                    </div>
                    <div>
                      <div className="flex items-center justify-between text-[11px] text-slate-500 dark:text-slate-400 mb-1">
                        <span>Paper Background Removal</span>
                        <span className="font-mono tabular-nums">{uploadThreshold}</span>
                      </div>
                      <input
                        type="range"
                        min={110}
                        max={245}
                        value={uploadThreshold}
                        onChange={(e) => setUploadThreshold(Number(e.target.value))}
                        className="w-full accent-indigo-600"
                      />
                    </div>
                  </div>
                )}
              </div>
            )}

            <button
              type="button"
              onClick={handlePlaceSignature}
              className="w-full flex items-center justify-center gap-2 px-4 py-2.5 rounded-lg border border-indigo-600 bg-indigo-50 dark:bg-indigo-950/40 text-indigo-700 dark:text-indigo-300 hover:bg-indigo-100 dark:hover:bg-indigo-900/50 text-xs font-semibold transition-colors cursor-pointer"
            >
              <Plus className="w-4 h-4" />
              <span>Place Signature on Page {currentPage + 1}</span>
            </button>

            <div className="pt-3 border-t border-slate-100 dark:border-slate-800 space-y-2.5">
              <div className="flex items-center justify-between text-xs text-slate-600 dark:text-slate-400">
                <span>Placed Signatures</span>
                <span className="font-mono font-semibold text-slate-900 dark:text-white tabular-nums">
                  {placements.length}
                </span>
              </div>

              <button
                type="button"
                disabled={placements.length === 0 || !!loadingState}
                onClick={handleApplyAndDownload}
                className="w-full flex items-center justify-center gap-2 px-4 py-2.5 rounded-lg bg-indigo-600 hover:bg-indigo-700 disabled:opacity-50 text-white text-sm font-semibold transition-colors cursor-pointer"
              >
                <PenTool className="w-4 h-4" />
                <span>Apply & Download Signed PDF</span>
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
