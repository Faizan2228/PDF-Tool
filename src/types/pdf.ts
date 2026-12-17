export type ToolId =
  | 'merge'
  | 'compress'
  | 'split'
  | 'images-to-pdf'
  | 'pdf-to-images'
  | 'sign'
  | 'rotate-reorder'
  | 'protect-unlock'
  | 'batch-queue'
  | 'ocr';

export type InfoPageId =
  | 'privacy-policy'
  | 'terms-of-service'
  | 'about-us'
  | 'contact-us';

export interface ToolDefinition {
  id: ToolId;
  name: string;
  shortDesc: string;
  proFeature: string;
  accept: string;
  acceptLabel: string;
  multiple: boolean;
  iconName:
    | 'Layers'
    | 'Minimize2'
    | 'Scissors'
    | 'ImagePlus'
    | 'FileImage'
    | 'PenTool'
    | 'RefreshCw'
    | 'ShieldCheck'
    | 'FolderKanban'
    | 'ScanText';
  accentClass: string;
  iconBgClass: string;
}

export interface ToastMessage {
  id: string;
  type: 'error' | 'success' | 'info';
  title: string;
  description?: string;
}

export interface ProcessedOutput {
  blob: Blob;
  fileName: string;
  sizeBytes: number;
  originalSizeBytes?: number;
  warning?: string;
  summaryNote?: string;
}

export interface SignaturePlacement {
  id: string;
  pageIndex: number; // 0-based
  dataUrl: string;
  xRatio: number; // 0..1 relative to page width
  yRatio: number; // 0..1 relative to page height (top-down in viewer)
  wRatio: number; // 0..1 relative to page width
  hRatio: number; // 0..1 relative to page height
}
