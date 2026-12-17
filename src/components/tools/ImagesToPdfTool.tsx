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
import { GripVertical, ImagePlus, RotateCcw, Trash2 } from 'lucide-react';
import { saveAs } from 'file-saver';
import { ProcessedOutput } from '../../types/pdf';
import { isSupportedImageFile, stripExtension } from '../../utils/format';
import { ImagePdfInputItem, imagesToPdf, ImagesToPdfOptions, uint8ToPdfBlob } from '../../utils/pdfEngine';
import { DropZone } from '../DropZone';
import { ProcessingBar } from '../ProcessingBar';
import { ResultBanner } from '../ResultBanner';

interface SortableImageItem extends ImagePdfInputItem {
  id: string;
}

function PaperPreviewCard({
  item,
  index,
  options,
  onDelete,
}: {
  item: SortableImageItem;
  index: number;
  options: ImagesToPdfOptions;
  onDelete: (id: string) => void;
}) {
  const { attributes, listeners, setNodeRef, transform, transition, isDragging } =
    useSortable({ id: item.id });

  const style = {
    transform: CSS.Transform.toString(transform),
    transition,
    zIndex: isDragging ? 30 : undefined,
  };

  const imgIsLandscape = item.width > item.height;
  const isLandscapePage =
    options.pageSize === 'fit'
      ? imgIsLandscape
      : options.orientation === 'landscape' ||
        (options.orientation === 'auto' && imgIsLandscape);

  const paddingClass =
    options.margin === 'none'
      ? 'p-0'
      : options.margin === 'small'
      ? 'p-2.5'
      : 'p-5';

  const shouldRotatePreview =
    options.autoRotate &&
    options.pageSize !== 'fit' &&
    imgIsLandscape !== isLandscapePage;

  return (
    <div
      ref={setNodeRef}
      style={style}
      className={`group rounded-xl border bg-white dark:bg-slate-900 p-3 transition-shadow ${
        isDragging
          ? 'border-indigo-500 shadow-xl ring-2 ring-indigo-500/30'
          : 'border-slate-200 dark:border-slate-800 hover:border-indigo-300 dark:hover:border-indigo-700'
      }`}
    >
      <div className="flex items-center justify-between gap-2 mb-2">
        <span className="text-xs font-mono font-medium text-slate-600 dark:text-slate-300 tabular-nums">
          Page {index + 1}
        </span>
        <div className="flex items-center gap-1">
          <button
            type="button"
            onClick={() => onDelete(item.id)}
            aria-label={`Remove ${item.file.name}`}
            className="p-1 rounded-md text-slate-400 hover:text-rose-600 hover:bg-rose-50 dark:hover:bg-rose-950/50 cursor-pointer"
          >
            <Trash2 className="w-3.5 h-3.5" />
          </button>
          <button
            type="button"
            {...attributes}
            {...listeners}
            aria-label="Drag to reorder image"
            className="p-1 rounded-md text-slate-400 hover:text-slate-700 dark:hover:text-slate-200 cursor-grab active:cursor-grabbing"
          >
            <GripVertical className="w-3.5 h-3.5" />
          </button>
        </div>
      </div>

      {/* Realistic paper-sheet preview frame */}
      <div
        {...attributes}
        {...listeners}
        className="w-full h-56 rounded-lg bg-slate-100 dark:bg-slate-800/80 flex items-center justify-center p-3 cursor-grab active:cursor-grabbing"
      >
        <div
          className={`bg-white shadow-sm border border-slate-200 overflow-hidden flex items-center justify-center transition-all ${paddingClass} ${
            options.pageSize === 'fit'
              ? 'max-w-full max-h-full'
              : isLandscapePage
              ? 'aspect-[4/3] w-full max-h-full'
              : 'aspect-[3/4] h-full max-w-full'
          }`}
        >
          <img
            src={item.dataUrl}
            alt={item.file.name}
            className={`max-w-full max-h-full object-contain transition-transform ${
              shouldRotatePreview ? 'rotate-90 scale-90' : ''
            }`}
          />
        </div>
      </div>

      <p className="mt-2 text-xs text-slate-600 dark:text-slate-400 truncate">
        {item.file.name}
      </p>
    </div>
  );
}

interface ImagesToPdfToolProps {
  onToast: (t: { type: 'error' | 'success' | 'info'; title: string; description?: string }) => void;
}

export function ImagesToPdfTool({ onToast }: ImagesToPdfToolProps) {
  const [items, setItems] = useState<SortableImageItem[]>([]);
  const [options, setOptions] = useState<ImagesToPdfOptions>({
    pageSize: 'a4',
    orientation: 'auto',
    margin: 'small',
    autoRotate: true,
  });
  const [loadingState, setLoadingState] = useState<{ label: string; progress?: number } | null>(null);
  const [result, setResult] = useState<ProcessedOutput | null>(null);
  const addMoreRef = useRef<HTMLInputElement>(null);

  const sensors = useSensors(
    useSensor(PointerSensor, { activationConstraint: { distance: 5 } }),
    useSensor(KeyboardSensor, { coordinateGetter: sortableKeyboardCoordinates })
  );

  const ingestImages = async (files: File[]) => {
    const valid = files.filter(isSupportedImageFile);
    const invalidCount = files.length - valid.length;
    if (invalidCount > 0) {
      onToast({
        type: 'error',
        title: 'Unsupported image skipped',
        description: `${invalidCount} file(s) were not JPG, PNG, or WebP images.`,
      });
    }
    if (valid.length === 0) return;

    setResult(null);
    setLoadingState({ label: 'Preparing image previews...', progress: 30 });

    try {
      const loaded: SortableImageItem[] = [];
      for (const file of valid) {
        const bitmap = await createImageBitmap(file);
        const dataUrl = await new Promise<string>((resolve) => {
          const reader = new FileReader();
          reader.onload = () => resolve(String(reader.result));
          reader.readAsDataURL(file);
        });
        loaded.push({
          id: `img-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`,
          file,
          dataUrl,
          width: bitmap.width,
          height: bitmap.height,
        });
        bitmap.close();
      }
      setItems((prev) => [...prev, ...loaded]);
    } catch (err) {
      onToast({
        type: 'error',
        title: 'Could not read image',
        description: err instanceof Error ? err.message : 'Unable to decode image file.',
      });
    } finally {
      setLoadingState(null);
    }
  };

  const handleDragEnd = (event: DragEndEvent) => {
    const { active, over } = event;
    if (over && active.id !== over.id) {
      setItems((prev) => {
        const oldIdx = prev.findIndex((i) => i.id === active.id);
        const newIdx = prev.findIndex((i) => i.id === over.id);
        return arrayMove(prev, oldIdx, newIdx);
      });
      setResult(null);
    }
  };

  const handleConvert = async () => {
    if (items.length === 0) return;
    setLoadingState({ label: 'Building print-ready PDF...', progress: 55 });

    try {
      const pdfBytes = await imagesToPdf(items, options);
      const blob = uint8ToPdfBlob(pdfBytes);
      const firstBase = stripExtension(items[0].file.name) || 'images';
      const fileName = `${firstBase}-converted.pdf`;

      saveAs(blob, fileName);
      setResult({
        blob,
        fileName,
        sizeBytes: blob.size,
        summaryNote: `${items.length} ${items.length === 1 ? 'image' : 'images'} · ${options.pageSize.toUpperCase()}`,
      });
    } catch (err) {
      onToast({
        type: 'error',
        title: 'Conversion failed',
        description: err instanceof Error ? err.message : 'Could not create PDF.',
      });
    } finally {
      setLoadingState(null);
    }
  };

  const handleReset = () => {
    setItems([]);
    setResult(null);
  };

  if (items.length === 0 && !loadingState) {
    return (
      <DropZone
        accept="image/jpeg,image/jpg,image/png,image/webp,.jpg,.jpeg,.png,.webp"
        acceptLabel="JPG, PNG, or WebP images"
        multiple
        title="Drop photos, receipts, or scans"
        subtitle="Arrange them on realistic paper frames with automatic orientation and margins."
        onFilesSelected={ingestImages}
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
              Paper Frame Preview · Drag cards to reorder pages
            </p>
            <button
              type="button"
              onClick={() => addMoreRef.current?.click()}
              className="text-xs font-semibold text-indigo-600 dark:text-indigo-400 hover:text-indigo-700 cursor-pointer"
            >
              + Add More Images
            </button>
            <input
              ref={addMoreRef}
              type="file"
              accept="image/jpeg,image/jpg,image/png,image/webp,.jpg,.jpeg,.png,.webp"
              multiple
              className="hidden"
              onChange={(e) => {
                if (e.target.files) ingestImages(Array.from(e.target.files));
                e.target.value = '';
              }}
            />
          </div>

          <DndContext
            sensors={sensors}
            collisionDetection={closestCenter}
            onDragEnd={handleDragEnd}
          >
            <SortableContext
              items={items.map((i) => i.id)}
              strategy={rectSortingStrategy}
            >
              <div className="grid grid-cols-1 sm:grid-cols-2 md:grid-cols-3 gap-4">
                {items.map((item, idx) => (
                  <PaperPreviewCard
                    key={item.id}
                    item={item}
                    index={idx}
                    options={options}
                    onDelete={(id) => {
                      setItems((prev) => prev.filter((x) => x.id !== id));
                      setResult(null);
                    }}
                  />
                ))}
              </div>
            </SortableContext>
          </DndContext>
        </div>

        {/* Right Sidebar (~30%) */}
        <aside className="lg:col-span-4 rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-5 lg:sticky lg:top-24 space-y-5">
          <div>
            <h3 className="text-xs font-semibold text-slate-700 dark:text-slate-300 mb-2">
              Page Size
            </h3>
            <div className="grid grid-cols-3 gap-1.5 p-1 rounded-lg bg-slate-100 dark:bg-slate-800">
              {(
                [
                  { id: 'a4', label: 'A4' },
                  { id: 'letter', label: 'US Letter' },
                  { id: 'fit', label: 'Fit Image' },
                ] as const
              ).map((opt) => (
                <button
                  key={opt.id}
                  type="button"
                  onClick={() => setOptions((o) => ({ ...o, pageSize: opt.id }))}
                  className={`py-1.5 px-2 rounded-md text-xs font-medium transition-colors cursor-pointer ${
                    options.pageSize === opt.id
                      ? 'bg-white dark:bg-slate-900 text-slate-900 dark:text-white shadow-xs'
                      : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white'
                  }`}
                >
                  {opt.label}
                </button>
              ))}
            </div>
          </div>

          <div>
            <h3 className="text-xs font-semibold text-slate-700 dark:text-slate-300 mb-2">
              Orientation
            </h3>
            <div className="grid grid-cols-3 gap-1.5 p-1 rounded-lg bg-slate-100 dark:bg-slate-800">
              {(
                [
                  { id: 'auto', label: 'Auto' },
                  { id: 'portrait', label: 'Portrait' },
                  { id: 'landscape', label: 'Landscape' },
                ] as const
              ).map((opt) => (
                <button
                  key={opt.id}
                  type="button"
                  disabled={options.pageSize === 'fit'}
                  onClick={() => setOptions((o) => ({ ...o, orientation: opt.id }))}
                  className={`py-1.5 px-2 rounded-md text-xs font-medium transition-colors cursor-pointer disabled:opacity-40 ${
                    options.orientation === opt.id
                      ? 'bg-white dark:bg-slate-900 text-slate-900 dark:text-white shadow-xs'
                      : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white'
                  }`}
                >
                  {opt.label}
                </button>
              ))}
            </div>
          </div>

          <div>
            <h3 className="text-xs font-semibold text-slate-700 dark:text-slate-300 mb-2">
              Margins
            </h3>
            <div className="grid grid-cols-3 gap-1.5 p-1 rounded-lg bg-slate-100 dark:bg-slate-800">
              {(
                [
                  { id: 'none', label: 'None' },
                  { id: 'small', label: 'Small' },
                  { id: 'large', label: 'Large' },
                ] as const
              ).map((opt) => (
                <button
                  key={opt.id}
                  type="button"
                  onClick={() => setOptions((o) => ({ ...o, margin: opt.id }))}
                  className={`py-1.5 px-2 rounded-md text-xs font-medium transition-colors cursor-pointer ${
                    options.margin === opt.id
                      ? 'bg-white dark:bg-slate-900 text-slate-900 dark:text-white shadow-xs'
                      : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white'
                  }`}
                >
                  {opt.label}
                </button>
              ))}
            </div>
          </div>

          <label className="flex items-start justify-between gap-3 p-3 rounded-lg bg-slate-50 dark:bg-slate-800/70 border border-slate-200/70 dark:border-slate-700/70 cursor-pointer">
            <div>
              <span className="block text-xs font-semibold text-slate-900 dark:text-white">
                Auto-Rotate Photos
              </span>
              <span className="block text-[11px] text-slate-500 dark:text-slate-400 mt-0.5">
                Rotates sideways photos to match the chosen page orientation.
              </span>
            </div>
            <input
              type="checkbox"
              checked={options.autoRotate}
              onChange={(e) =>
                setOptions((o) => ({ ...o, autoRotate: e.target.checked }))
              }
              className="mt-0.5 w-4 h-4 accent-indigo-600 rounded cursor-pointer"
            />
          </label>

          <div className="pt-3 border-t border-slate-100 dark:border-slate-800 space-y-2.5">
            <button
              type="button"
              disabled={items.length === 0 || !!loadingState}
              onClick={handleConvert}
              className="w-full flex items-center justify-center gap-2 px-4 py-2.5 rounded-lg bg-indigo-600 hover:bg-indigo-700 disabled:opacity-50 text-white text-sm font-semibold transition-colors cursor-pointer"
            >
              <ImagePlus className="w-4 h-4" />
              <span>Convert to PDF ({items.length})</span>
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
