import { useRef, useState } from 'react';
import { Lock, UploadCloud } from 'lucide-react';

interface DropZoneProps {
  accept: string;
  acceptLabel: string;
  multiple?: boolean;
  title?: string;
  subtitle?: string;
  onFilesSelected: (files: File[]) => void;
  disabled?: boolean;
}

export function DropZone({
  accept,
  acceptLabel,
  multiple = false,
  title,
  subtitle,
  onFilesSelected,
  disabled = false,
}: DropZoneProps) {
  const inputRef = useRef<HTMLInputElement>(null);
  const [isDragging, setIsDragging] = useState(false);

  const handleFiles = (fileList: FileList | null) => {
    if (!fileList || fileList.length === 0 || disabled) return;
    const arr = Array.from(fileList);
    onFilesSelected(multiple ? arr : [arr[0]]);
  };

  return (
    <div
      onDragOver={(e) => {
        e.preventDefault();
        if (!disabled) setIsDragging(true);
      }}
      onDragLeave={(e) => {
        e.preventDefault();
        setIsDragging(false);
      }}
      onDrop={(e) => {
        e.preventDefault();
        setIsDragging(false);
        handleFiles(e.dataTransfer.files);
      }}
      className={`rounded-xl border-2 border-dashed p-10 sm:p-14 text-center transition-colors ${
        isDragging
          ? 'border-indigo-500 bg-indigo-50/70 dark:bg-indigo-950/30'
          : 'border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 hover:border-indigo-400 dark:hover:border-indigo-600'
      }`}
    >
      <input
        ref={inputRef}
        type="file"
        accept={accept}
        multiple={multiple}
        onChange={(e) => {
          handleFiles(e.target.files);
          e.target.value = '';
        }}
        className="hidden"
      />

      <div className="w-12 h-12 rounded-xl bg-indigo-50 dark:bg-indigo-950/60 border border-indigo-200/70 dark:border-indigo-800/70 text-indigo-600 dark:text-indigo-400 flex items-center justify-center mx-auto mb-4">
        <UploadCloud className="w-6 h-6" />
      </div>

      <h3 className="text-lg font-semibold text-slate-900 dark:text-white mb-1.5">
        {title || (multiple ? 'Drop your files here' : 'Drop your file here')}
      </h3>
      <p className="text-sm text-slate-500 dark:text-slate-400 mb-6">
        {subtitle || `Accepts ${acceptLabel}`}
      </p>

      <button
        type="button"
        disabled={disabled}
        onClick={() => inputRef.current?.click()}
        className="inline-flex items-center justify-center px-5 py-2.5 rounded-lg bg-indigo-600 hover:bg-indigo-700 disabled:opacity-50 text-white text-sm font-semibold transition-colors cursor-pointer"
      >
        {multiple ? 'Select Files' : 'Select File'}
      </button>

      <div className="mt-6 flex items-center justify-center gap-1.5 text-xs text-emerald-700 dark:text-emerald-400 font-medium">
        <Lock className="w-3.5 h-3.5 shrink-0" />
        <span>Processed locally on your device. Files never leave your browser.</span>
      </div>
    </div>
  );
}
