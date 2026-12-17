import { useRef, useState } from 'react';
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
import { FilePlus2, GripVertical, Layers, RotateCcw, Trash2 } from 'lucide-react';
import { saveAs } from 'file-saver';
import { ProcessedOutput } from '../../types/pdf';
import { formatBytes, isPdfFile, stripExtension } from '../../utils/format';
import { loadPdfSummary, mergePdfPages, uint8ToPdfBlob } from '../../utils/pdfEngine';
import { DropZone } from '../DropZone';
import { ProcessingBar } from '../ProcessingBar';
import { ResultBanner } from '../ResultBanner';

interface SourcePdf {
  id: string;
  fileName: string;
  bytes: Uint8Array;
  pageCount: number;
  sizeBytes: number;
  badgeClass: string;
}

interface MergePageItem {
  id: string;
  sourceId: string;
  sourceNumber: number;
  sourcePageIndex: number; // 0-based
  thumbnail: string;
  badgeClass: string;
}

const SOURCE_BADGES = [
  'bg-indigo-600 text-white',
  'bg-emerald-600 text-white',
  'bg-amber-600 text-white',
  'bg-sky-600 text-white',
  'bg-rose-600 text-white',
  'bg-violet-600 text-white',
];

function SortableMergeCard({
  item,
  displayOrder,
  onDelete,
}: {
  item: MergePageItem;
  displayOrder: number;
  onDelete: (id: string) => void;
}) {
  const {
    attributes,
    listeners,
    setNodeRef,
    transform,
    transition,
    isDragging,
  } = useSortable({ id: item.id });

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
          ? 'border-indigo-500 shadow-xl ring-2 ring-indigo-500/30 opacity-95'
          : 'border-slate-200 dark:border-slate-800 hover:border-indigo-300 dark:hover:border-indigo-700'
      }`}
    >
      {/* Top badge + drag handle */}
      <div className="flex items-center justify-between gap-1.5 mb-2">
        <span
          className={`inline-flex items-center px-2 py-0.5 rounded-md text-[11px] font-medium tabular-nums ${item.badgeClass}`}
        >
          File {item.sourceNumber} · p.{item.sourcePageIndex + 1}
        </span>

        <div className="flex items-center gap-1">
          <button
            type="button"
            onClick={() => onDelete(item.id)}
            aria-label={`Remove File ${item.sourceNumber} page ${item.sourcePageIndex + 1}`}
            className="p-1 rounded-md text-slate-400 hover:text-rose-600 hover:bg-rose-50 dark:hover:bg-rose-950/50 opacity-100 sm:opacity-0 sm:group-hover:opacity-100 transition-opacity cursor-pointer"
          >
            <Trash2 className="w-3.5 h-3.5" />
          </button>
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
      </div>

      {/* Page Thumbnail */}
      <div
        {...attributes}
        {...listeners}
        className="aspect-[3/4] w-full rounded-lg bg-slate-100 dark:bg-slate-800 overflow-hidden border border-slate-200/70 dark:border-slate-700/70 cursor-grab active:cursor-grabbing flex items-center justify-center"
      >
        <img
          src={item.thumbnail}
          alt={`File ${item.sourceNumber} page ${item.sourcePageIndex + 1}`}
          className="w-full h-full object-contain select-none pointer-events-none"
        />
      </div>

      <div className="mt-2 flex items-center justify-between text-[11px] text-slate-500 dark:text-slate-400 font-mono tabular-nums">
        <span>Output #{displayOrder}</span>
      </div>
    </div>
  );
}

interface MergePdfToolProps {
  onToast: (t: { type: 'error' | 'success' | 'info'; title: string; description?: string }) => void;
}

export function MergePdfTool({ onToast }: MergePdfToolProps) {
  const [sources, setSources] = useState<SourcePdf[]>([]);
  const [pages, setPages] = useState<MergePageItem[]>([]);
  const [loadingState, setLoadingState] = useState<{ label: string; progress?: number } | null>(null);
  const [result, setResult] = useState<ProcessedOutput | null>(null);
  const addMoreRef = useRef<HTMLInputElement>(null);

  const sensors = useSensors(
    useSensor(PointerSensor, { activationConstraint: { distance: 5 } }),
    useSensor(KeyboardSensor, { coordinateGetter: sortableKeyboardCoordinates })
  );

  const ingestFiles = async (files: File[]) => {
    const valid = files.filter(isPdfFile);
    const invalidCount = files.length - valid.length;
    if (invalidCount > 0) {
      onToast({
        type: 'error',
        title: 'Unsupported file skipped',
        description: `${invalidCount} file(s) were not valid PDF documents.`,
      });
    }
    if (valid.length === 0) return;

    setResult(null);
    const newSources: SourcePdf[] = [];
    const newPages: MergePageItem[] = [];
    const baseSourceNumber = sources.length;

    try {
      for (let idx = 0; idx < valid.length; idx++) {
        const file = valid[idx];
        const sourceNum = baseSourceNumber + idx + 1;
        const badgeClass = SOURCE_BADGES[(sourceNum - 1) % SOURCE_BADGES.length];
        const sourceId = `src-${Date.now()}-${idx}-${Math.random().toString(36).slice(2, 7)}`;

        setLoadingState({
          label: `Rendering thumbnails for ${file.name}...`,
          progress: 10,
        });

        const summary = await loadPdfSummary(file, {
          onProgress: (done, total) => {
            setLoadingState({
              label: `Rendering ${file.name} (${done}/${total} pages)...`,
              progress: Math.round((done / total) * 100),
            });
          },
        });

        newSources.push({
          id: sourceId,
          fileName: file.name,
          bytes: summary.bytes,
          pageCount: summary.pageCount,
          sizeBytes: file.size,
          badgeClass,
        });

        summary.thumbnails.forEach((thumb, pageIdx) => {
          newPages.push({
            id: `${sourceId}-p-${pageIdx}-${Math.random().toString(36).slice(2, 6)}`,
            sourceId,
            sourceNumber: sourceNum,
            sourcePageIndex: pageIdx,
            thumbnail: thumb,
            badgeClass,
          });
        });
      }

      setSources((prev) => [...prev, ...newSources]);
      setPages((prev) => [...prev, ...newPages]);
    } catch (err) {
      onToast({
        type: 'error',
        title: 'Could not load PDF',
        description: err instanceof Error ? err.message : 'Unknown error reading PDF.',
      });
    } finally {
      setLoadingState(null);
    }
  };

  const handleDragEnd = (event: DragEndEvent) => {
    const { active, over } = event;
    if (over && active.id !== over.id) {
      setPages((items) => {
        const oldIndex = items.findIndex((i) => i.id === active.id);
        const newIndex = items.findIndex((i) => i.id === over.id);
        return arrayMove(items, oldIndex, newIndex);
      });
      setResult(null);
    }
  };

  const handleRemovePage = (id: string) => {
    setPages((prev) => prev.filter((p) => p.id !== id));
    setResult(null);
  };

  const handleMerge = async () => {
    if (pages.length === 0) {
      onToast({
        type: 'error',
        title: 'No pages to merge',
        description: 'Add at least one PDF page to create a merged document.',
      });
      return;
    }

    setLoadingState({ label: 'Merging pages into a single PDF...', progress: 40 });
    try {
      const sourceIndexMap = new Map<string, number>();
      const sourceBytesList: Uint8Array[] = [];
      sources.forEach((s, idx) => {
        sourceIndexMap.set(s.id, idx);
        sourceBytesList.push(s.bytes);
      });

      const plan = pages.map((p) => ({
        sourceIndex: sourceIndexMap.get(p.sourceId) ?? 0,
        pageIndex: p.sourcePageIndex,
      }));

      const mergedBytes = await mergePdfPages(sourceBytesList, plan);
      const blob = uint8ToPdfBlob(mergedBytes);
      const baseFirst = stripExtension(sources[0]?.fileName || 'merged') || 'merged';
      const fileName = `${baseFirst}-merged.pdf`;

      saveAs(blob, fileName);
      setResult({
        blob,
        fileName,
        sizeBytes: blob.size,
        summaryNote: `${pages.length} ${pages.length === 1 ? 'page' : 'pages'} merged`,
      });
    } catch (err) {
      onToast({
        type: 'error',
        title: 'Merge failed',
        description: err instanceof Error ? err.message : 'Unable to merge these PDF files.',
      });
    } finally {
      setLoadingState(null);
    }
  };

  const handleReset = () => {
    setSources([]);
    setPages([]);
    setResult(null);
  };

  if (sources.length === 0 && !loadingState) {
    return (
      <DropZone
        accept="application/pdf,.pdf"
        acceptLabel="Multiple PDF files (.pdf)"
        multiple
        title="Drop PDF files to merge"
        subtitle="Select two or more PDFs, then drag and drop individual pages in any order."
        onFilesSelected={ingestFiles}
      />
    );
  }

  return (
    <div>
      {loadingState && <ProcessingBar label={loadingState.label} progress={loadingState.progress} />}
      {result && <ResultBanner result={result} onReset={handleReset} />}

      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
        {/* Main Canvas (~70%) */}
        <div className="lg:col-span-8">
          <div className="flex items-center justify-between mb-3">
            <p className="text-sm font-medium text-slate-700 dark:text-slate-300">
              Drag pages to reorder across files · Hover to remove unwanted pages
            </p>
            <span className="text-xs font-mono text-slate-500 dark:text-slate-400 tabular-nums">
              {pages.length} {pages.length === 1 ? 'page' : 'pages'}
            </span>
          </div>

          {pages.length === 0 ? (
            <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-10 text-center">
              <p className="text-sm text-slate-600 dark:text-slate-400 mb-4">
                All pages have been removed from the queue.
              </p>
              <button
                type="button"
                onClick={() => addMoreRef.current?.click()}
                className="px-4 py-2 rounded-lg bg-indigo-600 text-white text-sm font-semibold hover:bg-indigo-700 transition-colors cursor-pointer"
              >
                Add PDFs
              </button>
            </div>
          ) : (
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
                    <SortableMergeCard
                      key={item.id}
                      item={item}
                      displayOrder={idx + 1}
                      onDelete={handleRemovePage}
                    />
                  ))}
                </div>
              </SortableContext>
            </DndContext>
          )}
        </div>

        {/* Action Sidebar (~30%) */}
        <aside className="lg:col-span-4 rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-5 lg:sticky lg:top-24">
          <div className="flex items-center justify-between mb-4">
            <h3 className="text-sm font-semibold text-slate-900 dark:text-white">
              Source Files ({sources.length})
            </h3>
            <button
              type="button"
              onClick={() => addMoreRef.current?.click()}
              className="inline-flex items-center gap-1.5 text-xs font-semibold text-indigo-600 dark:text-indigo-400 hover:text-indigo-700 cursor-pointer"
            >
              <FilePlus2 className="w-3.5 h-3.5" />
              <span>+ Add More PDFs</span>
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

          <ul className="space-y-2 max-h-60 overflow-y-auto pr-1 mb-5">
            {sources.map((src, idx) => (
              <li
                key={src.id}
                className="flex items-center justify-between gap-2.5 p-2.5 rounded-lg bg-slate-50 dark:bg-slate-800/70 border border-slate-200/70 dark:border-slate-700/70"
              >
                <div className="flex items-center gap-2 min-w-0">
                  <span
                    className={`w-5 h-5 rounded text-[11px] font-bold flex items-center justify-center shrink-0 tabular-nums ${src.badgeClass}`}
                  >
                    {idx + 1}
                  </span>
                  <div className="min-w-0">
                    <p className="text-xs font-medium text-slate-900 dark:text-white truncate">
                      {src.fileName}
                    </p>
                    <p className="text-[11px] text-slate-500 dark:text-slate-400 font-mono tabular-nums">
                      {src.pageCount}p · {formatBytes(src.sizeBytes)}
                    </p>
                  </div>
                </div>
              </li>
            ))}
          </ul>

          <div className="pt-4 border-t border-slate-100 dark:border-slate-800 space-y-3">
            <div className="flex items-center justify-between text-xs text-slate-600 dark:text-slate-400">
              <span>Output Page Count</span>
              <span className="font-mono font-semibold text-slate-900 dark:text-white tabular-nums">
                {pages.length} {pages.length === 1 ? 'page' : 'pages'}
              </span>
            </div>

            <button
              type="button"
              disabled={pages.length === 0 || !!loadingState}
              onClick={handleMerge}
              className="w-full flex items-center justify-center gap-2 px-4 py-2.5 rounded-lg bg-indigo-600 hover:bg-indigo-700 disabled:opacity-50 text-white text-sm font-semibold transition-colors cursor-pointer"
            >
              <Layers className="w-4 h-4" />
              <span>Merge & Download PDF</span>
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
    </div>
  );
}
