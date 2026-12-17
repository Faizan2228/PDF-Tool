import { ArrowLeft, BookOpen, Lightbulb } from 'lucide-react';
import { PDF_TOOLS } from '../data/tools';
import { TOOL_GUIDES } from '../data/toolGuides';
import { ToolId } from '../types/pdf';
import { ToolIcon } from './ToolIcon';
import { MergePdfTool } from './tools/MergePdfTool';
import { CompressPdfTool } from './tools/CompressPdfTool';
import { SplitPdfTool } from './tools/SplitPdfTool';
import { ImagesToPdfTool } from './tools/ImagesToPdfTool';
import { PdfToImagesTool } from './tools/PdfToImagesTool';
import { SignPdfTool } from './tools/SignPdfTool';
import { RotateReorderTool } from './tools/RotateReorderTool';
import { ProtectUnlockTool } from './tools/ProtectUnlockTool';
import { BatchQueueTool } from './tools/BatchQueueTool';
import { OcrExtractTool } from './tools/OcrExtractTool';

interface ToolWorkspaceProps {
  toolId: ToolId;
  onBack: () => void;
  onToast: (t: { type: 'error' | 'success' | 'info'; title: string; description?: string }) => void;
}

export function ToolWorkspace({ toolId, onBack, onToast }: ToolWorkspaceProps) {
  const tool = PDF_TOOLS.find((t) => t.id === toolId);
  if (!tool) return null;

  return (
    <main className="max-w-7xl mx-auto px-4 sm:px-6 py-7 sm:py-9">
      {/* Breadcrumb & Tool Title */}
      <div className="mb-7">
        <div className="flex items-center gap-2 text-xs font-medium text-slate-500 dark:text-slate-400 mb-3">
          <button
            type="button"
            onClick={onBack}
            className="inline-flex items-center gap-1.5 text-slate-600 dark:text-slate-300 hover:text-indigo-600 dark:hover:text-indigo-400 transition-colors cursor-pointer"
          >
            <ArrowLeft className="w-3.5 h-3.5" />
            <span>All Tools</span>
          </button>
          <span aria-hidden="true">/</span>
          <span className="text-slate-900 dark:text-white font-semibold">
            {tool.name}
          </span>
        </div>

        <div className="flex items-center gap-3.5">
          <div
            className={`w-10 h-10 rounded-lg border flex items-center justify-center shrink-0 ${tool.iconBgClass}`}
          >
            <ToolIcon name={tool.iconName} className={`w-5 h-5 ${tool.accentClass}`} />
          </div>
          <div>
            <h1 className="text-xl sm:text-2xl font-bold tracking-tight text-slate-900 dark:text-white">
              {tool.name}
            </h1>
            <p className="text-sm text-slate-600 dark:text-slate-400">
              {tool.shortDesc}
            </p>
          </div>
        </div>
      </div>

      {/* Tool Body */}
      {toolId === 'merge' && <MergePdfTool onToast={onToast} />}
      {toolId === 'compress' && <CompressPdfTool onToast={onToast} />}
      {toolId === 'split' && <SplitPdfTool onToast={onToast} />}
      {toolId === 'images-to-pdf' && <ImagesToPdfTool onToast={onToast} />}
      {toolId === 'pdf-to-images' && <PdfToImagesTool onToast={onToast} />}
      {toolId === 'sign' && <SignPdfTool onToast={onToast} />}
      {toolId === 'rotate-reorder' && <RotateReorderTool onToast={onToast} />}
      {toolId === 'protect-unlock' && <ProtectUnlockTool onToast={onToast} />}
      {toolId === 'batch-queue' && <BatchQueueTool onToast={onToast} />}
      {toolId === 'ocr' && <OcrExtractTool onToast={onToast} />}

      {/* Helpful How to Use & Tips Guide */}
      {(() => {
        const guide = TOOL_GUIDES[toolId];
        if (!guide) return null;
        return (
          <section
            aria-labelledby="tool-guide-heading"
            className="mt-12 pt-8 border-t border-slate-200 dark:border-slate-800"
          >
            <div className="mb-5">
              <h2
                id="tool-guide-heading"
                className="text-lg font-bold tracking-tight text-slate-900 dark:text-white mb-1"
              >
                How to Use {tool.name}
              </h2>
              <p className="text-sm text-slate-600 dark:text-slate-400 max-w-3xl leading-relaxed">
                {guide.summary}
              </p>
            </div>

            <div className="grid grid-cols-1 md:grid-cols-2 gap-5">
              <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-5">
                <div className="flex items-center gap-2 text-sm font-semibold text-slate-900 dark:text-white mb-3.5">
                  <BookOpen className="w-4 h-4 text-indigo-600 dark:text-indigo-400 shrink-0" />
                  <span>Step-by-Step Instructions</span>
                </div>
                <ol className="space-y-2.5 text-sm text-slate-600 dark:text-slate-300 leading-relaxed">
                  {guide.steps.map((step, idx) => (
                    <li key={idx} className="flex items-start gap-2.5">
                      <span className="w-5 h-5 rounded-md bg-indigo-50 dark:bg-indigo-950/60 text-indigo-700 dark:text-indigo-300 text-xs font-mono font-semibold flex items-center justify-center shrink-0 mt-0.5 tabular-nums">
                        {idx + 1}
                      </span>
                      <span>{step}</span>
                    </li>
                  ))}
                </ol>
              </div>

              <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-5">
                <div className="flex items-center gap-2 text-sm font-semibold text-slate-900 dark:text-white mb-3.5">
                  <Lightbulb className="w-4 h-4 text-amber-600 dark:text-amber-400 shrink-0" />
                  <span>Tips &amp; Best Use Cases</span>
                </div>
                <ul className="space-y-2.5 text-sm text-slate-600 dark:text-slate-300 leading-relaxed list-disc pl-5">
                  {guide.tips.map((tip, idx) => (
                    <li key={idx}>{tip}</li>
                  ))}
                </ul>
              </div>
            </div>
          </section>
        );
      })()}
    </main>
  );
}
