import { ToolId } from '../types/pdf';

export interface ToolGuide {
  summary: string;
  steps: string[];
  tips: string[];
}

export const TOOL_GUIDES: Record<ToolId, ToolGuide> = {
  merge: {
    summary:
      'Combine multiple PDF documents into one clean file while keeping full control over individual page order—ideal for job applications, loan packets, and tax bundles.',
    steps: [
      'Drop two or more PDF files into the upload zone or click Select Files to browse your device.',
      'Wait a moment while thumbnails render locally in your browser; each page displays a color-coded badge showing its source file.',
      'Drag and drop any page thumbnail to rearrange pages across different files, or hover over unwanted cover sheets and click the Trash icon to exclude them.',
      'Click Merge & Download PDF in the right sidebar to save your combined document immediately.',
    ],
    tips: [
      'Use + Add More PDFs in the sidebar anytime to append extra documents without starting over.',
      'Check the Output # label underneath each thumbnail to confirm the exact reading order before exporting.',
      'Need to combine scanned photos with PDFs? Convert your photos with Images to PDF first, then merge them here.',
    ],
  },
  compress: {
    summary:
      'Reduce oversized PDF files to fit strict upload limits on job portals, visa applications, university systems, and email servers without uploading sensitive paperwork.',
    steps: [
      'Upload a single PDF file into the workspace to inspect its original size and preview page one.',
      'Review the Before vs. After Size Comparison Bar to gauge how much reduction your target limit requires.',
      'Click one of the four preset targets—Under 100 KB, Under 200 KB, Under 500 KB, or Under 2 MB—to start local optimization.',
      'Once complete, inspect the sharpness notice if shown and click Download Compressed PDF.',
    ],
    tips: [
      'Always pick the largest preset your portal permits; 500 KB or 2 MB preserves sharp small text far better than 100 KB.',
      'For multi-page documents over 10 pages, consider splitting out only required pages first using Split & Extract before compressing.',
      'Because pages are re-encoded cleanly in browser memory, embedded metadata bloat and high-resolution camera scans shrink dramatically.',
    ],
  },
  split: {
    summary:
      'Extract specific pages into a focused PDF or burst an entire multi-page document into individual single-page files bundled neatly inside a ZIP archive.',
    steps: [
      'Select or drop the PDF document you want to split so all page thumbnails load in the interactive grid.',
      'Click individual page thumbnails to toggle selection, or use Select All, Deselect All, and the custom Range box (for example, 1-3, 5, 8).',
      'Choose your output mode in the sidebar: Extract Selected to 1 PDF or Split Every Page into .zip.',
      'Click Extract Pages or Download All as .ZIP to save the result directly to your downloads folder.',
    ],
    tips: [
      'The range input automatically removes duplicates and sorts pages in ascending order for clean output.',
      'Use Extract Selected to 1 PDF when sharing only a signed signature page or single bank statement month from a yearly file.',
      'Use Split Every Page into .zip when archiving invoices or student packets that must be filed individually.',
    ],
  },
  'images-to-pdf': {
    summary:
      'Convert receipts, ID cards, handwritten notes, or phone camera scans into a properly sized, print-ready PDF with realistic paper framing.',
    steps: [
      'Drop JPG, PNG, or WebP images into the workspace; each image appears inside a paper-sheet preview frame.',
      'Drag cards to reorder pages or remove extra shots using the trash icon.',
      'Adjust Page Size (A4, US Letter, or Fit Image), Orientation, Margins, and Auto-Rotate in the right sidebar.',
      'Click Convert to PDF to generate and download your formatted document.',
    ],
    tips: [
      'Enable Auto-Rotate Photos when mixing landscape and portrait phone snapshots onto standard A4 or US Letter pages.',
      'Choose Fit Image with None margins if you want each PDF page to match your image’s exact pixel proportions with zero whitespace.',
      'Small or Large margins give printed documents comfortable breathing room for binding or hole-punching.',
    ],
  },
  'pdf-to-images': {
    summary:
      'Turn PDF slides, flyers, forms, and posters into crisp standalone JPG or PNG images ready for slide decks, messaging apps, or high-resolution printing.',
    steps: [
      'Upload your PDF to view thumbnails for every page in the document.',
      'Leave all pages checked or uncheck the pages you want to skip during export.',
      'Pick JPG for compact web-friendly files or PNG for lossless text and sharp vector diagrams, then select 72 DPI or 300 DPI.',
      'Click Download Image (for one page) or Download All as .ZIP (for multiple pages).',
    ],
    tips: [
      'Choose Standard (72 DPI) when embedding previews into emails, Word docs, or chat threads where small file size matters.',
      'Choose High Quality (300 DPI) paired with PNG for posters, charts, architectural drawings, or text-heavy slides.',
      'Single-page selections download directly as a ready-to-use image without needing to unzip anything.',
    ],
  },
  sign: {
    summary:
      'Sign rental leases, offer letters, NDAs, and permission slips directly inside your browser using a drawn, typed, or photographed signature.',
    steps: [
      'Upload the PDF you need to sign and use the page arrows above the viewer to navigate to the signature page.',
      'Create your signature in the right panel by Drawing on the pad, Typing in a cursive style, or Uploading a photo of your handwritten signature.',
      'Click Place Signature on Page to drop it onto the document, then drag to position and pull the bottom-right corner handle to resize.',
      'Click Apply & Download Signed PDF to embed your signature permanently into the file.',
    ],
    tips: [
      'Use Navy Blue ink when signing formal contracts so your signature stands out clearly against printed black text.',
      'If uploading a photo of your signature on white paper, slide the Paper Background Removal control until the background turns transparent.',
      'You can place signatures on multiple pages before clicking Apply & Download Signed PDF.',
    ],
  },
  'rotate-reorder': {
    summary:
      'Fix sideways or upside-down scanner pages, duplicate cover templates, delete blank sheets, and shuffle slide order in one visual grid.',
    steps: [
      'Load your PDF to display every page thumbnail in the main canvas.',
      'Drag and drop any card to change page sequence across the document.',
      'Hover over a page card to reveal quick controls for Rotate Left (-90°), Rotate Right (+90°), Duplicate Page, or Delete Page.',
      'Use Rotate All Left or Rotate All Right in the sidebar for bulk fixes, then click Save & Download PDF.',
    ],
    tips: [
      'Made a mistake while experimenting? Click Reset Changes in the sidebar to restore the original order and angles immediately.',
      'Duplicate Page is handy for repeating divider sheets or blank worksheet templates inside a packet.',
      'Rotation angles are applied cleanly in PDF metadata so text sharpness remains 100% lossless.',
    ],
  },
  'protect-unlock': {
    summary:
      'Lock confidential financial, medical, or legal PDFs with 128-bit password protection, or remove a known password from an encrypted document locally.',
    steps: [
      'Upload your PDF—LocalPDF automatically detects whether the document is currently locked or unlocked.',
      'In Lock PDF mode, enter and confirm a strong password using the 4-segment Password Strength Meter as your guide.',
      'In Unlock PDF mode, enter the current document password to verify and strip the lock.',
      'Click Encrypt & Download PDF or Unlock & Download PDF to save your updated file.',
    ],
    tips: [
      'Aim for Strong or Very Strong ratings using 12+ characters with mixed uppercase letters, numbers, and symbols.',
      'Always store your password in a trusted password manager; because nothing leaves your browser, forgotten passwords cannot be recovered.',
      'Keep a backup of your original file before locking or unlocking important legal documents.',
    ],
  },
  'batch-queue': {
    summary:
      'Process dozens of PDFs with one consistent rule—compress, rotate, export images, password-protect, or split—and download everything in a single ZIP archive.',
    steps: [
      'Drop multiple PDF files into the queue (and click Add PDFs anytime to append more).',
      'Select your batch action in the right sidebar and configure its options, such as Target KB, Rotation Angle, DPI, or Password.',
      'Click Run Batch & Download .ZIP to process each file sequentially with live per-file progress bars.',
      'Once finished, save the automatically generated ZIP archive or click Download Combined .ZIP.',
    ],
    tips: [
      'Sequential processing keeps browser memory usage steady even when handling large folders of documents.',
      'Duplicate filenames are automatically numbered so no output file overwrites another inside the ZIP.',
      'If any single file is already password-locked and cannot be read, the queue skips it safely and finishes the rest.',
    ],
  },
  ocr: {
    summary:
      'Turn scanned PDFs, photographed book pages, and screenshots into selectable, editable text using the client-side Tesseract.js OCR engine.',
    steps: [
      'Upload a scanned PDF or an image (.jpg, .png, or .webp) into the workspace.',
      'If uploading a PDF, select which pages you want to scan—all pages are selected by default.',
      'Pick the matching Document Language in the sidebar for accurate character recognition.',
      'Click Extract Text (OCR), wait for scanning to finish, then Copy Text or Download .txt.',
    ],
    tips: [
      'The first scan in a new language caches its recognition data locally in your browser; subsequent scans start faster.',
      'For best OCR accuracy on crooked or sideways scans, straighten pages first in Rotate & Reorder.',
      'You can edit or clean up the recognized output directly inside the Extracted Text box before downloading as .txt.',
    ],
  },
};
