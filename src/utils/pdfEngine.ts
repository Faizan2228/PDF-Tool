import { PDFDocument, degrees } from 'pdf-lib';
import * as pdfjsLib from 'pdfjs-dist';
import pdfWorkerUrl from 'pdfjs-dist/build/pdf.worker.min.mjs?url';
import JSZip from 'jszip';
import { encryptPDF, AlreadyEncryptedError, PasswordEncodingError } from '@pdfsmaller/pdf-encrypt-lite';
import { SignaturePlacement } from '../types/pdf';
import { stripExtension } from './format';

pdfjsLib.GlobalWorkerOptions.workerSrc = pdfWorkerUrl;

export interface LoadedPdfSummary {
  file: File;
  bytes: Uint8Array;
  pageCount: number;
  thumbnails: string[];
  pageDimensions: { width: number; height: number }[];
}

export class PdfEncryptedError extends Error {
  constructor(message = 'This PDF is password-protected.') {
    super(message);
    this.name = 'PdfEncryptedError';
  }
}

export class IncorrectPdfPasswordError extends Error {
  constructor(message = 'The password you entered is incorrect.') {
    super(message);
    this.name = 'IncorrectPdfPasswordError';
  }
}

function canvasToBlob(canvas: HTMLCanvasElement, mime: string, quality?: number): Promise<Blob> {
  return new Promise((resolve, reject) => {
    canvas.toBlob(
      (blob) => {
        if (!blob) {
          reject(new Error('Failed to encode canvas image.'));
          return;
        }
        resolve(blob);
      },
      mime,
      quality
    );
  });
}

export function uint8ToPdfBlob(bytes: Uint8Array): Blob {
  const copy = new Uint8Array(bytes.byteLength);
  copy.set(bytes);
  return new Blob([copy.buffer], { type: 'application/pdf' });
}

function isPasswordError(err: unknown): boolean {
  if (!err || typeof err !== 'object') return false;
  const anyErr = err as { name?: string; message?: string };
  return (
    anyErr.name === 'PasswordException' ||
    (typeof anyErr.message === 'string' && anyErr.message.toLowerCase().includes('password'))
  );
}

export async function loadPdfSummary(
  file: File,
  options?: {
    thumbnailScale?: number;
    onProgress?: (done: number, total: number) => void;
  }
): Promise<LoadedPdfSummary> {
  const buffer = await file.arrayBuffer();
  const bytes = new Uint8Array(buffer);
  const scale = options?.thumbnailScale ?? 0.45;

  const loadingTask = pdfjsLib.getDocument({ data: bytes.slice() });
  let pdfDoc: pdfjsLib.PDFDocumentProxy;
  try {
    pdfDoc = await loadingTask.promise;
  } catch (err) {
    await loadingTask.destroy().catch(() => {});
    if (isPasswordError(err)) {
      throw new PdfEncryptedError('This PDF is password-protected. Unlock it first using the Protect / Unlock tool.');
    }
    throw err;
  }

  try {
    const pageCount = pdfDoc.numPages;
    const thumbnails: string[] = [];
    const pageDimensions: { width: number; height: number }[] = [];

    for (let i = 1; i <= pageCount; i++) {
      const page = await pdfDoc.getPage(i);
      const baseViewport = page.getViewport({ scale: 1 });
      pageDimensions.push({ width: baseViewport.width, height: baseViewport.height });

      // Normalize thumbnail width around ~320px so very large or tiny pages render consistently
      const adaptiveScale = Math.min(Math.max(300 / Math.max(baseViewport.width, 1), 0.2), 1.0);
      const thumbViewport = page.getViewport({ scale: Math.max(scale, adaptiveScale) });

      const canvas = document.createElement('canvas');
      canvas.width = Math.max(1, Math.floor(thumbViewport.width));
      canvas.height = Math.max(1, Math.floor(thumbViewport.height));
      const ctx = canvas.getContext('2d');
      if (!ctx) throw new Error('Could not initialize 2D canvas context.');

      ctx.fillStyle = '#ffffff';
      ctx.fillRect(0, 0, canvas.width, canvas.height);

      await page.render({ canvas, canvasContext: ctx, viewport: thumbViewport }).promise;
      thumbnails.push(canvas.toDataURL('image/jpeg', 0.8));
      page.cleanup();
      options?.onProgress?.(i, pageCount);
    }

    return { file, bytes, pageCount, thumbnails, pageDimensions };
  } finally {
    await pdfDoc.cleanup().catch(() => {});
    await loadingTask.destroy().catch(() => {});
  }
}

export async function renderSinglePdfPage(
  bytes: Uint8Array,
  pageIndex: number,
  scale = 1.5,
  password?: string
): Promise<{ dataUrl: string; width: number; height: number }> {
  const loadingTask = pdfjsLib.getDocument({ data: bytes.slice(), password });
  const pdfDoc = await loadingTask.promise;
  try {
    const page = await pdfDoc.getPage(pageIndex + 1);
    const viewport = page.getViewport({ scale });
    const canvas = document.createElement('canvas');
    canvas.width = Math.max(1, Math.floor(viewport.width));
    canvas.height = Math.max(1, Math.floor(viewport.height));
    const ctx = canvas.getContext('2d');
    if (!ctx) throw new Error('Canvas context unavailable.');

    ctx.fillStyle = '#ffffff';
    ctx.fillRect(0, 0, canvas.width, canvas.height);

    await page.render({ canvas, canvasContext: ctx, viewport }).promise;
    const dataUrl = canvas.toDataURL('image/png');
    page.cleanup();
    return { dataUrl, width: viewport.width, height: viewport.height };
  } finally {
    await pdfDoc.cleanup().catch(() => {});
    await loadingTask.destroy().catch(() => {});
  }
}

export async function mergePdfPages(
  sourceBytesList: Uint8Array[],
  pagePlan: { sourceIndex: number; pageIndex: number }[]
): Promise<Uint8Array> {
  const outDoc = await PDFDocument.create();
  const loadedDocs = new Map<number, PDFDocument>();

  for (const item of pagePlan) {
    let srcDoc = loadedDocs.get(item.sourceIndex);
    if (!srcDoc) {
      srcDoc = await PDFDocument.load(sourceBytesList[item.sourceIndex]);
      loadedDocs.set(item.sourceIndex, srcDoc);
    }
    const [copiedPage] = await outDoc.copyPages(srcDoc, [item.pageIndex]);
    outDoc.addPage(copiedPage);
  }

  return await outDoc.save();
}

export interface CompressionResult {
  bytes: Uint8Array;
  sizeBytes: number;
  qualityUsed: number;
  scaleUsed: number;
  hitTarget: boolean;
  lowSharpnessWarning: boolean;
}

/**
 * Compresses a PDF to stay under targetKB by rendering each page to an HTML5 canvas,
 * converting to JPEG blobs, and running a binary search loop on JPEG quality
 * (stepping down render DPI scale if needed) before embedding into a new pdf-lib document.
 */
export async function compressPdfToTargetKB(
  bytes: Uint8Array,
  targetKB: number,
  onProgress?: (pct: number, status: string) => void
): Promise<CompressionResult> {
  const targetBytes = targetKB * 1024;
  const loadingTask = pdfjsLib.getDocument({ data: bytes.slice() });
  const pdfDoc = await loadingTask.promise;

  try {
    const pageCount = pdfDoc.numPages;
    const scaleSteps = [1.5, 1.15, 0.85, 0.62, 0.45];

    const buildPdfFromCanvases = async (
      renderedPages: { canvas: HTMLCanvasElement; ptWidth: number; ptHeight: number }[],
      quality: number
    ): Promise<Uint8Array> => {
      const outDoc = await PDFDocument.create();
      for (const item of renderedPages) {
        const jpegBlob = await canvasToBlob(item.canvas, 'image/jpeg', quality);
        const jpegBytes = new Uint8Array(await jpegBlob.arrayBuffer());
        const embeddedImg = await outDoc.embedJpg(jpegBytes);
        const page = outDoc.addPage([item.ptWidth, item.ptHeight]);
        page.drawImage(embeddedImg, {
          x: 0,
          y: 0,
          width: item.ptWidth,
          height: item.ptHeight,
        });
      }
      return await outDoc.save({ useObjectStreams: true });
    };

    let smallestOverallBytes: Uint8Array | null = null;
    let smallestOverallQuality = 0.1;
    let smallestOverallScale = scaleSteps[scaleSteps.length - 1];

    for (let sIdx = 0; sIdx < scaleSteps.length; sIdx++) {
      const scale = scaleSteps[sIdx];
      onProgress?.(
        Math.round((sIdx / scaleSteps.length) * 40 + 5),
        `Rendering ${pageCount} ${pageCount === 1 ? 'page' : 'pages'} at ${Math.round(scale * 72)} DPI...`
      );

      const renderedPages: { canvas: HTMLCanvasElement; ptWidth: number; ptHeight: number }[] = [];
      for (let p = 1; p <= pageCount; p++) {
        const page = await pdfDoc.getPage(p);
        const baseViewport = page.getViewport({ scale: 1 });
        const scaledViewport = page.getViewport({ scale });
        const canvas = document.createElement('canvas');
        canvas.width = Math.max(1, Math.floor(scaledViewport.width));
        canvas.height = Math.max(1, Math.floor(scaledViewport.height));
        const ctx = canvas.getContext('2d');
        if (!ctx) throw new Error('Canvas 2D context unavailable.');
        ctx.fillStyle = '#ffffff';
        ctx.fillRect(0, 0, canvas.width, canvas.height);

        await page.render({ canvas, canvasContext: ctx, viewport: scaledViewport }).promise;
        renderedPages.push({
          canvas,
          ptWidth: baseViewport.width,
          ptHeight: baseViewport.height,
        });
        page.cleanup();
      }

      // First test minimum quality (0.08) at this scale to verify feasibility
      const minCandidate = await buildPdfFromCanvases(renderedPages, 0.08);
      if (!smallestOverallBytes || minCandidate.byteLength < smallestOverallBytes.byteLength) {
        smallestOverallBytes = minCandidate;
        smallestOverallQuality = 0.08;
        smallestOverallScale = scale;
      }

      if (minCandidate.byteLength > targetBytes) {
        // Even minimum quality at this DPI is larger than target; try a lower DPI step if available
        continue;
      }

      // Binary search loop on JPEG quality in [0.08, 0.92]
      let low = 0.08;
      let high = 0.92;
      let bestBytes: Uint8Array = minCandidate;
      let bestQuality = 0.08;

      for (let iter = 0; iter < 7; iter++) {
        const mid = Number(((low + high) / 2).toFixed(3));
        onProgress?.(
          Math.min(95, 45 + iter * 7),
          `Optimizing JPEG quality (${Math.round(mid * 100)}%) to fit under ${targetKB} KB...`
        );

        const candidate = await buildPdfFromCanvases(renderedPages, mid);
        if (candidate.byteLength <= targetBytes) {
          bestBytes = candidate;
          bestQuality = mid;
          low = mid;
        } else {
          high = mid;
        }
      }

      onProgress?.(100, 'Compression complete');
      return {
        bytes: bestBytes,
        sizeBytes: bestBytes.byteLength,
        qualityUsed: bestQuality,
        scaleUsed: scale,
        hitTarget: true,
        lowSharpnessWarning: bestQuality < 0.35 || scale < 0.85,
      };
    }

    // Fallback: return smallest achieved document if target was ultra-tight for page count
    onProgress?.(100, 'Compression complete');
    const finalBytes = smallestOverallBytes ?? bytes;
    return {
      bytes: finalBytes,
      sizeBytes: finalBytes.byteLength,
      qualityUsed: smallestOverallQuality,
      scaleUsed: smallestOverallScale,
      hitTarget: finalBytes.byteLength <= targetBytes,
      lowSharpnessWarning: true,
    };
  } finally {
    await pdfDoc.cleanup().catch(() => {});
    await loadingTask.destroy().catch(() => {});
  }
}

export async function splitExtractPdf(
  bytes: Uint8Array,
  selectedPagesZeroBased: number[],
  mode: 'single' | 'zip',
  baseName: string
): Promise<{ blob: Blob; fileName: string }> {
  const srcDoc = await PDFDocument.load(bytes);
  const cleanName = stripExtension(baseName) || 'document';

  if (mode === 'single') {
    const outDoc = await PDFDocument.create();
    const copied = await outDoc.copyPages(srcDoc, selectedPagesZeroBased);
    copied.forEach((p) => outDoc.addPage(p));
    const outBytes = await outDoc.save();
    return {
      blob: uint8ToPdfBlob(outBytes),
      fileName: `${cleanName}-extracted.pdf`,
    };
  }

  const zip = new JSZip();
  const indicesToSplit =
    selectedPagesZeroBased.length > 0
      ? selectedPagesZeroBased
      : Array.from({ length: srcDoc.getPageCount() }, (_, i) => i);

  for (const pageIdx of indicesToSplit) {
    const singleDoc = await PDFDocument.create();
    const [copied] = await singleDoc.copyPages(srcDoc, [pageIdx]);
    singleDoc.addPage(copied);
    const singleBytes = await singleDoc.save();
    const padded = String(pageIdx + 1).padStart(3, '0');
    zip.file(`${cleanName}-page-${padded}.pdf`, singleBytes);
  }

  const zipBlob = await zip.generateAsync({ type: 'blob' });
  return {
    blob: zipBlob,
    fileName: `${cleanName}-split-pages.zip`,
  };
}

export interface ImagePdfInputItem {
  file: File;
  dataUrl: string;
  width: number;
  height: number;
}

export interface ImagesToPdfOptions {
  pageSize: 'a4' | 'letter' | 'fit';
  orientation: 'auto' | 'portrait' | 'landscape';
  margin: 'none' | 'small' | 'large';
  autoRotate: boolean;
}

async function renderNormalizedImageBytes(
  file: File,
  rotate90: boolean
): Promise<{ bytes: Uint8Array; isPng: boolean; width: number; height: number }> {
  const isPngInput = file.type === 'image/png' || file.name.toLowerCase().endsWith('.png');
  const bitmap = await createImageBitmap(file);
  try {
    const w = rotate90 ? bitmap.height : bitmap.width;
    const h = rotate90 ? bitmap.width : bitmap.height;
    const canvas = document.createElement('canvas');
    canvas.width = w;
    canvas.height = h;
    const ctx = canvas.getContext('2d');
    if (!ctx) throw new Error('Canvas 2D context unavailable.');

    if (!isPngInput) {
      ctx.fillStyle = '#ffffff';
      ctx.fillRect(0, 0, w, h);
    }

    if (rotate90) {
      ctx.translate(w / 2, h / 2);
      ctx.rotate(Math.PI / 2);
      ctx.drawImage(bitmap, -bitmap.width / 2, -bitmap.height / 2);
    } else {
      ctx.drawImage(bitmap, 0, 0);
    }

    const mime = isPngInput ? 'image/png' : 'image/jpeg';
    const blob = await canvasToBlob(canvas, mime, isPngInput ? undefined : 0.92);
    const bytes = new Uint8Array(await blob.arrayBuffer());
    return { bytes, isPng: isPngInput, width: w, height: h };
  } finally {
    bitmap.close();
  }
}

export async function imagesToPdf(
  items: ImagePdfInputItem[],
  options: ImagesToPdfOptions
): Promise<Uint8Array> {
  const outDoc = await PDFDocument.create();
  const marginMap = { none: 0, small: 24, large: 54 };
  const marginPt = marginMap[options.margin];

  for (const item of items) {
    const imgIsLandscape = item.width > item.height;

    let targetW = item.width;
    let targetH = item.height;

    if (options.pageSize !== 'fit') {
      const baseShort = options.pageSize === 'a4' ? 595.28 : 612;
      const baseLong = options.pageSize === 'a4' ? 841.89 : 792;

      const useLandscape =
        options.orientation === 'landscape' ||
        (options.orientation === 'auto' && imgIsLandscape);

      targetW = useLandscape ? baseLong : baseShort;
      targetH = useLandscape ? baseShort : baseLong;
    }

    const pageIsLandscape = targetW > targetH;
    const shouldRotate =
      options.autoRotate &&
      options.pageSize !== 'fit' &&
      imgIsLandscape !== pageIsLandscape;

    const normalized = await renderNormalizedImageBytes(item.file, shouldRotate);
    const embedded = normalized.isPng
      ? await outDoc.embedPng(normalized.bytes)
      : await outDoc.embedJpg(normalized.bytes);

    if (options.pageSize === 'fit') {
      const pageW = normalized.width + marginPt * 2;
      const pageH = normalized.height + marginPt * 2;
      const page = outDoc.addPage([pageW, pageH]);
      page.drawImage(embedded, {
        x: marginPt,
        y: marginPt,
        width: normalized.width,
        height: normalized.height,
      });
    } else {
      const page = outDoc.addPage([targetW, targetH]);
      const availW = Math.max(10, targetW - marginPt * 2);
      const availH = Math.max(10, targetH - marginPt * 2);
      const ratio = Math.min(availW / normalized.width, availH / normalized.height);
      const drawW = normalized.width * ratio;
      const drawH = normalized.height * ratio;
      const drawX = (targetW - drawW) / 2;
      const drawY = (targetH - drawH) / 2;

      page.drawImage(embedded, {
        x: drawX,
        y: drawY,
        width: drawW,
        height: drawH,
      });
    }
  }

  return await outDoc.save();
}

export async function pdfToImages(
  bytes: Uint8Array,
  selectedPagesZeroBased: number[],
  format: 'jpg' | 'png',
  dpi: 72 | 300,
  baseName: string,
  onProgress?: (done: number, total: number) => void
): Promise<{ blob: Blob; fileName: string }> {
  const loadingTask = pdfjsLib.getDocument({ data: bytes.slice() });
  const pdfDoc = await loadingTask.promise;
  const cleanName = stripExtension(baseName) || 'document';
  const requestedScale = dpi / 72;
  const mime = format === 'png' ? 'image/png' : 'image/jpeg';
  const ext = format === 'png' ? 'png' : 'jpg';

  try {
    const pages =
      selectedPagesZeroBased.length > 0
        ? selectedPagesZeroBased
        : Array.from({ length: pdfDoc.numPages }, (_, i) => i);

    const renderPageToBlob = async (pageIdx: number): Promise<Blob> => {
      const page = await pdfDoc.getPage(pageIdx + 1);
      const baseVp = page.getViewport({ scale: 1 });
      // Cap canvas max dimension safely to 4200px to avoid GPU/canvas crashes on giant architectural PDFs
      const maxDim = Math.max(baseVp.width, baseVp.height);
      const safeScale =
        maxDim * requestedScale > 4200 ? 4200 / maxDim : requestedScale;
      const viewport = page.getViewport({ scale: safeScale });

      const canvas = document.createElement('canvas');
      canvas.width = Math.max(1, Math.floor(viewport.width));
      canvas.height = Math.max(1, Math.floor(viewport.height));
      const ctx = canvas.getContext('2d');
      if (!ctx) throw new Error('Canvas 2D context unavailable.');

      ctx.fillStyle = '#ffffff';
      ctx.fillRect(0, 0, canvas.width, canvas.height);

      await page.render({ canvas, canvasContext: ctx, viewport }).promise;
      page.cleanup();
      return await canvasToBlob(canvas, mime, format === 'jpg' ? 0.92 : undefined);
    };

    if (pages.length === 1) {
      const blob = await renderPageToBlob(pages[0]);
      onProgress?.(1, 1);
      return {
        blob,
        fileName: `${cleanName}-page-${pages[0] + 1}.${ext}`,
      };
    }

    const zip = new JSZip();
    for (let i = 0; i < pages.length; i++) {
      const pageIdx = pages[i];
      const blob = await renderPageToBlob(pageIdx);
      const padded = String(pageIdx + 1).padStart(3, '0');
      zip.file(`${cleanName}-page-${padded}.${ext}`, blob);
      onProgress?.(i + 1, pages.length);
    }

    const zipBlob = await zip.generateAsync({ type: 'blob' });
    return {
      blob: zipBlob,
      fileName: `${cleanName}-images-${dpi}dpi.zip`,
    };
  } finally {
    await pdfDoc.cleanup().catch(() => {});
    await loadingTask.destroy().catch(() => {});
  }
}

export async function applySignaturesToPdf(
  bytes: Uint8Array,
  placements: SignaturePlacement[]
): Promise<Uint8Array> {
  const pdfDoc = await PDFDocument.load(bytes);
  const pages = pdfDoc.getPages();
  const embeddedCache = new Map<string, Awaited<ReturnType<PDFDocument['embedPng']>>>();

  for (const sig of placements) {
    const page = pages[sig.pageIndex];
    if (!page) continue;

    let embeddedImg = embeddedCache.get(sig.dataUrl);
    if (!embeddedImg) {
      const res = await fetch(sig.dataUrl);
      const arrBuf = await res.arrayBuffer();
      embeddedImg = await pdfDoc.embedPng(new Uint8Array(arrBuf));
      embeddedCache.set(sig.dataUrl, embeddedImg);
    }

    const { width: pageW, height: pageH } = page.getSize();
    const rot = ((page.getRotation().angle % 360) + 360) % 360;

    // PDF.js viewport accounts for page rotation; map viewer ratios to unrotated PDF coords cleanly
    const drawW = sig.wRatio * (rot === 90 || rot === 270 ? pageH : pageW);
    const drawH = sig.hRatio * (rot === 90 || rot === 270 ? pageW : pageH);

    if (rot === 0) {
      const x = sig.xRatio * pageW;
      const y = pageH - (sig.yRatio + sig.hRatio) * pageH;
      page.drawImage(embeddedImg, { x, y, width: drawW, height: drawH });
    } else if (rot === 90) {
      const x = sig.yRatio * pageW;
      const y = sig.xRatio * pageH;
      page.drawImage(embeddedImg, {
        x: x + drawH,
        y,
        width: drawW,
        height: drawH,
        rotate: degrees(90),
      });
    } else if (rot === 180) {
      const x = pageW - sig.xRatio * pageW;
      const y = (sig.yRatio + sig.hRatio) * pageH;
      page.drawImage(embeddedImg, {
        x,
        y,
        width: drawW,
        height: drawH,
        rotate: degrees(180),
      });
    } else {
      // 270
      const x = pageW - (sig.yRatio + sig.hRatio) * pageW;
      const y = pageH - sig.xRatio * pageH;
      page.drawImage(embeddedImg, {
        x,
        y,
        width: drawW,
        height: drawH,
        rotate: degrees(270),
      });
    }
  }

  return await pdfDoc.save();
}

export async function rotateAndReorderPdf(
  bytes: Uint8Array,
  pageOps: { originalIndex: number; rotationDelta: number }[]
): Promise<Uint8Array> {
  const srcDoc = await PDFDocument.load(bytes);
  const outDoc = await PDFDocument.create();

  for (const op of pageOps) {
    const [copied] = await outDoc.copyPages(srcDoc, [op.originalIndex]);
    const currentAngle = copied.getRotation().angle;
    const nextAngle = (((currentAngle + op.rotationDelta) % 360) + 360) % 360;
    copied.setRotation(degrees(nextAngle));
    outDoc.addPage(copied);
  }

  return await outDoc.save();
}

export async function inspectPdfProtection(bytes: Uint8Array): Promise<{
  isEncrypted: boolean;
  pageCount: number | null;
}> {
  try {
    const doc = await PDFDocument.load(bytes, { ignoreEncryption: false });
    return { isEncrypted: false, pageCount: doc.getPageCount() };
  } catch {
    // Check via PDF.js whether it requires a password or has an Encrypt dictionary
    const loadingTask = pdfjsLib.getDocument({ data: bytes.slice() });
    try {
      const pdfJsDoc = await loadingTask.promise;
      const count = pdfJsDoc.numPages;
      await pdfJsDoc.cleanup().catch(() => {});
      await loadingTask.destroy().catch(() => {});
      // If pdf-lib rejected due to encryption dictionary (e.g., owner-only lock), still treat as encrypted
      return { isEncrypted: true, pageCount: count };
    } catch (err) {
      await loadingTask.destroy().catch(() => {});
      if (isPasswordError(err)) {
        return { isEncrypted: true, pageCount: null };
      }
      throw new Error('Could not read this PDF file. It may be corrupted.');
    }
  }
}

export async function protectPdfWithPassword(
  bytes: Uint8Array,
  userPassword: string
): Promise<Uint8Array> {
  try {
    return await encryptPDF(bytes, userPassword, {
      ownerPassword: `${userPassword}#owner`,
      allowPrinting: true,
      allowHighQualityPrint: true,
      allowModifying: false,
      allowCopying: true,
      allowAnnotating: true,
      allowFillingForms: true,
      allowExtraction: true,
      allowAssembly: false,
    });
  } catch (err) {
    if (err instanceof AlreadyEncryptedError) {
      throw new Error('This PDF is already encrypted. Unlock it first before applying a new password.');
    }
    if (err instanceof PasswordEncodingError) {
      throw new Error('Password contains unsupported special characters. Please use standard ASCII characters.');
    }
    throw err;
  }
}

export async function unlockPdfWithPassword(
  bytes: Uint8Array,
  password: string,
  onProgress?: (done: number, total: number) => void
): Promise<Uint8Array> {
  const loadingTask = pdfjsLib.getDocument({ data: bytes.slice(), password });
  let pdfDoc: pdfjsLib.PDFDocumentProxy;
  try {
    pdfDoc = await loadingTask.promise;
  } catch (err) {
    await loadingTask.destroy().catch(() => {});
    if (isPasswordError(err)) {
      throw new IncorrectPdfPasswordError('Incorrect PDF password. Please check and try again.');
    }
    throw new Error('Unable to decrypt this PDF. The encryption format may not be supported.');
  }

  try {
    const outDoc = await PDFDocument.create();
    const total = pdfDoc.numPages;

    for (let i = 1; i <= total; i++) {
      const page = await pdfDoc.getPage(i);
      const baseVp = page.getViewport({ scale: 1 });
      const renderScale = Math.min(2.2, 3200 / Math.max(baseVp.width, baseVp.height, 1));
      const viewport = page.getViewport({ scale: renderScale });

      const canvas = document.createElement('canvas');
      canvas.width = Math.max(1, Math.floor(viewport.width));
      canvas.height = Math.max(1, Math.floor(viewport.height));
      const ctx = canvas.getContext('2d');
      if (!ctx) throw new Error('Canvas 2D context unavailable.');
      ctx.fillStyle = '#ffffff';
      ctx.fillRect(0, 0, canvas.width, canvas.height);

      await page.render({ canvas, canvasContext: ctx, viewport }).promise;
      const jpegBlob = await canvasToBlob(canvas, 'image/jpeg', 0.94);
      const jpegBytes = new Uint8Array(await jpegBlob.arrayBuffer());
      const embedded = await outDoc.embedJpg(jpegBytes);

      const outPage = outDoc.addPage([baseVp.width, baseVp.height]);
      outPage.drawImage(embedded, {
        x: 0,
        y: 0,
        width: baseVp.width,
        height: baseVp.height,
      });

      page.cleanup();
      onProgress?.(i, total);
    }

    return await outDoc.save();
  } finally {
    await pdfDoc.cleanup().catch(() => {});
    await loadingTask.destroy().catch(() => {});
  }
}
