import { useState } from 'react';
import {
  DndContext,
  closestCenter,
  PointerSensor,
  KeyboardSensor,
  useSensor,
  useSensors,
  DragEndEvent,
} from '@dnd-kit/core';
import {
  arrayMove,
  SortableContext,
  sortableKeyboardCoordinates,
  useSortable,
  rectSortingStrategy,
} from '@dnd-kit/sortable';
import { CSS } from '@dnd-kit/utilities';
import {
  Copy,
  GripVertical,
  RefreshCw,
  RotateCcw,
  RotateCw,
  Trash2,
} from 'lucide-react';
import { saveAs } from 'file-saver';
import { ProcessedOutput } from '../../types/pdf';
import { isPdfFile, stripExtension } from '../../utils/format';
import {
  LoadedPdfSummary,
  loadPdfSummary,
  rotateAndReorderPdf,
  uint8ToPdfBlob,
} from '../../utils/pdfEngine';
import { DropZone } from '../DropZone';
import { ProcessingBar } from '../ProcessingBar';
import { ResultBanner } from '../ResultBanner';

interface PageCardState {
  id: string;
  originalIndex: number;
  rotationDelta: number; // multiples of 90
  thumbnail: string;
}

function SortableRotateCard({
  item,
  displayNumber,
  onRotateLeft,
  onRotateRight,
  onDuplicate,
  onDelete,
}: {
  item: PageCardState;
  displayNumber: number;
  onRotateLeft: (id: string) => void;
  onRotateRight: (id: string) => void;
  onDuplicate: (id: string) => void;
  onDelete: (id: string) => void;
}) {
  const { attributes, listeners, setNodeRef, transform, transition, isDragging } =
    useSortable({ id: item.id });

  const style = {
    transform: CSS.Transform.toString(transform),
    transition,
    zIndex: isDragging ? 30 : undefined,
  };

  return (
    <div
      ref={setNodeRef}
      style={style}
      className={`group relative rounded-xl border bg-white dark:bg-slate-900 p-2.5 transition-shadow ${
        isDragging
          ? 'border-indigo-500 shadow-xl ring-2 ring-indigo-500/30'
          : 'border-slate-200 dark:border-slate-800 hover:border-indigo-300 dark:hover:border-indigo-700'
      }`}
    >
      <div className="flex items-center justify-between mb-2">
        <span className="text-xs font-mono font-medium text-slate-600 dark:text-slate-300 tabular-nums">
          #{displayNumber}
          {item.rotationDelta % 360 !== 0 && (
            <span className="ml-1.5 text-indigo-600 dark:text-indigo-400">
              ({((item.rotationDelta % 360) + 360) % 360}°)
            </span>
          )}
        </span>
        <button
          type="button"
          {...attributes}
          {...listeners}
          aria-label="Drag to reorder page"
          className="p-1 rounded-md text-slate-400 hover:text-slate-700 dark:hover:text-slate-200 cursor-grab active:cursor-grabbing"
        >
          <GripVertical className="w-3.5 h-3.5" />
        </button>
      </div>

      {/* Thumbnail Container */}
      <div
        {...attributes}
        {...listeners}
        className="relative aspect-[3/4] w-full rounded-lg bg-slate-100 dark:bg-slate-800 overflow-hidden border border-slate-200/70 dark:border-slate-700/70 flex items-center justify-center p-2 cursor-grab active:cursor-grabbing"
      >
        <img
          src={item.thumbnail}
          alt={`Page ${displayNumber}`}
          style={{ transform: `rotate(${item.rotationDelta}deg)` }}
          className="max-w-full max-h-full object-contain transition-transform duration-150 select-none pointer-events-none"
        />

        {/* Floating Hover Action Bar */}
        <div
          onPointerDown={(e) => e.stopPropagation()}
          className="absolute bottom-2 left-1/2 -translate-x-1/2 flex items-center gap-1 px-1.5 py-1 rounded-lg bg-slate-900/90 dark:bg-slate-950/95 text-white shadow-lg opacity-100 sm:opacity-0 sm:group-hover:opacity-100 transition-opacity"
        >
          <button
            type="button"
            onClick={() => onRotateLeft(item.id)}
            title="Rotate Left (-90°)"
            aria-label="Rotate Left (-90°)"
            className="p-1.5 rounded hover:bg-white/15 transition-colors cursor-pointer"
          >
            <RotateCcw className="w-3.5 h-3.5" />
          </button>
          <button
            type="button"
            onClick={() => onRotateRight(item.id)}
            title="Rotate Right (+90°)"
            aria-label="Rotate Right (+90°)"
            className="p-1.5 rounded hover:bg-white/15 transition-colors cursor-pointer"
          >
            <RotateCw className="w-3.5 h-3.5" />
          </button>
          <button
            type="button"
            onClick={() => onDuplicate(item.id)}
            title="Duplicate Page"
            aria-label="Duplicate Page"
            className="p-1.5 rounded hover:bg-white/15 transition-colors cursor-pointer"
          >
            <Copy className="w-3.5 h-3.5" />
          </button>
          <button
            type="button"
            onClick={() => onDelete(item.id)}
            title="Delete Page"
            aria-label="Delete Page"
            className="p-1.5 rounded hover:bg-rose-500/80 text-rose-300 hover:text-white transition-colors cursor-pointer"
          >
            <Trash2 className="w-3.5 h-3.5" />
          </button>
        </div>
      </div>
    </div>
  );
}

interface RotateReorderToolProps {
  onToast: (t: { type: 'error' | 'success' | 'info'; title: string; description?: string }) => void;
}

export function RotateReorderTool({ onToast }: RotateReorderToolProps) {
  const [pdf, setPdf] = useState<LoadedPdfSummary | null>(null);
  const [pages, setPages] = useState<PageCardState[]>([]);
  const [loadingState, setLoadingState] = useState<{ label: string; progress?: number } | null>(null);
  const [result, setResult] = useState<ProcessedOutput | null>(null);

  const sensors = useSensors(
    useSensor(PointerSensor, { activationConstraint: { distance: 5 } }),
    useSensor(KeyboardSensor, { coordinateGetter: sortableKeyboardCoordinates })
  );

  const buildInitialPages = (summary: LoadedPdfSummary): PageCardState[] =>
    summary.thumbnails.map((thumb, idx) => ({
      id: `pg-${idx}-${Date.now()}`,
      originalIndex: idx,
      rotationDelta: 0,
      thumbnail: thumb,
    }));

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
    setLoadingState({ label: `Loading ${file.name}...`, progress: 20 });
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
      setPages(buildInitialPages(summary));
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

  const handleDragEnd = (event: DragEndEvent) => {
    const { active, over } = event;
    if (over && active.id !== over.id) {
      setPages((prev) => {
        const oldIdx = prev.findIndex((i) => i.id === active.id);
        const newIdx = prev.findIndex((i) => i.id === over.id);
        return arrayMove(prev, oldIdx, newIdx);
      });
      setResult(null);
    }
  };

  const rotatePage = (id: string, delta: number) => {
    setPages((prev) =>
      prev.map((p) => (p.id === id ? { ...p, rotationDelta: p.rotationDelta + delta } : p))
    );
    setResult(null);
  };

  const duplicatePage = (id: string) => {
    setPages((prev) => {
      const idx = prev.findIndex((p) => p.id === id);
      if (idx === -1) return prev;
      const target = prev[idx];
      const copy: PageCardState = {
        ...target,
        id: `pg-dup-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
      };
      const next = [...prev];
      next.splice(idx + 1, 0, copy);
      return next;
    });
    setResult(null);
  };

  const deletePage = (id: string) => {
    if (pages.length <= 1) {
      onToast({
        type: 'info',
        title: 'At least one page required',
        description: 'A PDF document must retain at least one page.',
      });
      return;
    }
    setPages((prev) => prev.filter((p) => p.id !== id));
    setResult(null);
  };

  const rotateAll = (delta: number) => {
    setPages((prev) => prev.map((p) => ({ ...p, rotationDelta: p.rotationDelta + delta })));
    setResult(null);
  };

  const resetChanges = () => {
    if (!pdf) return;
    setPages(buildInitialPages(pdf));
    setResult(null);
  };

  const handleSave = async () => {
    if (!pdf || pages.length === 0) return;
    setLoadingState({ label: 'Saving rotated & reordered PDF...', progress: 50 });

    try {
      const outBytes = await rotateAndReorderPdf(
        pdf.bytes,
        pages.map((p) => ({
          originalIndex: p.originalIndex,
          rotationDelta: p.rotationDelta,
        }))
      );

      const blob = uint8ToPdfBlob(outBytes);
      const fileName = `${stripExtension(pdf.file.name)}-edited.pdf`;

      saveAs(blob, fileName);
      setResult({
        blob,
        fileName,
        sizeBytes: blob.size,
        summaryNote: `${pages.length} ${pages.length === 1 ? 'page' : 'pages'} saved`,
      });
    } catch (err) {
      onToast({
        type: 'error',
        title: 'Save failed',
        description: err instanceof Error ? err.message : 'Unable to save PDF.',
      });
    } finally {
      setLoadingState(null);
    }
  };

  const handleStartOver = () => {
    setPdf(null);
    setPages([]);
    setResult(null);
  };

  if (!pdf && !loadingState) {
    return (
      <DropZone
        accept="application/pdf,.pdf"
        acceptLabel="Single PDF file (.pdf)"
        title="Drop a PDF to rotate or reorder pages"
        subtitle="Drag pages to shuffle order, or hover over any page to rotate, duplicate, or delete."
        onFilesSelected={handleFile}
      />
    );
  }

  return (
    <div>
      {loadingState && <ProcessingBar label={loadingState.label} progress={loadingState.progress} />}
      {result && <ResultBanner result={result} onReset={handleStartOver} />}

      {pdf && (
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
          {/* Main Canvas (~70%) */}
          <div className="lg:col-span-8">
            <div className="flex items-center justify-between mb-3">
              <p className="text-sm font-medium text-slate-700 dark:text-slate-300">
                Drag to reorder · Hover over a card for quick rotate, duplicate, or delete actions
              </p>
              <span className="text-xs font-mono text-slate-500 dark:text-slate-400 tabular-nums">
                {pages.length} {pages.length === 1 ? 'page' : 'pages'}
              </span>
            </div>

            <DndContext
              sensors={sensors}
              collisionDetection={closestCenter}
              onDragEnd={handleDragEnd}
            >
              <SortableContext
                items={pages.map((p) => p.id)}
                strategy={rectSortingStrategy}
              >
                <div className="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-4 gap-3.5">
                  {pages.map((item, idx) => (
                    <SortableRotateCard
                      key={item.id}
                      item={item}
                      displayNumber={idx + 1}
                      onRotateLeft={(id) => rotatePage(id, -90)}
                      onRotateRight={(id) => rotatePage(id, 90)}
                      onDuplicate={duplicatePage}
                      onDelete={deletePage}
                    />
                  ))}
                </div>
              </SortableContext>
            </DndContext>
          </div>

          {/* Right Sidebar (~30%) */}
          <aside className="lg:col-span-4 rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-5 lg:sticky lg:top-24 space-y-4">
            <h3 className="text-sm font-semibold text-slate-900 dark:text-white">
              Bulk Actions
            </h3>

            <div className="grid grid-cols-2 gap-2">
              <button
                type="button"
                onClick={() => rotateAll(-90)}
                className="flex items-center justify-center gap-1.5 px-3 py-2 rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800/70 hover:bg-slate-100 dark:hover:bg-slate-800 text-xs font-semibold text-slate-700 dark:text-slate-200 transition-colors cursor-pointer"
              >
                <RotateCcw className="w-3.5 h-3.5" />
                <span>Rotate All Left</span>
              </button>
              <button
                type="button"
                onClick={() => rotateAll(90)}
                className="flex items-center justify-center gap-1.5 px-3 py-2 rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800/70 hover:bg-slate-100 dark:hover:bg-slate-800 text-xs font-semibold text-slate-700 dark:text-slate-200 transition-colors cursor-pointer"
              >
                <RotateCw className="w-3.5 h-3.5" />
                <span>Rotate All Right</span>
              </button>
            </div>

            <button
              type="button"
              onClick={resetChanges}
              className="w-full py-2 px-3 rounded-lg border border-slate-200 dark:border-slate-700 text-xs font-medium text-slate-600 dark:text-slate-300 hover:bg-slate-50 dark:hover:bg-slate-800 transition-colors cursor-pointer"
            >
              Reset Changes
            </button>

            <div className="pt-3 border-t border-slate-100 dark:border-slate-800 space-y-2.5">
              <div className="flex items-center justify-between text-xs text-slate-600 dark:text-slate-400">
                <span>Total Pages</span>
                <span className="font-mono font-semibold text-slate-900 dark:text-white tabular-nums">
                  {pages.length}
                </span>
              </div>

              <button
                type="button"
                disabled={pages.length === 0 || !!loadingState}
                onClick={handleSave}
                className="w-full flex items-center justify-center gap-2 px-4 py-2.5 rounded-lg bg-indigo-600 hover:bg-indigo-700 disabled:opacity-50 text-white text-sm font-semibold transition-colors cursor-pointer"
              >
                <RefreshCw className="w-4 h-4" />
                <span>Save & Download PDF</span>
              </button>

              <button
                type="button"
                onClick={handleStartOver}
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
