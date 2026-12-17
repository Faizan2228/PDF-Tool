import { useMemo, useState } from 'react';
import { ArrowRight, Search, X } from 'lucide-react';
import { PDF_TOOLS } from '../data/tools';
import { ToolId } from '../types/pdf';
import { ToolIcon } from './ToolIcon';
import { FaqSection } from './FaqSection';

interface DashboardProps {
  onSelectTool: (id: ToolId) => void;
}

export function Dashboard({ onSelectTool }: DashboardProps) {
  const [query, setQuery] = useState('');

  const filteredTools = useMemo(() => {
    const q = query.trim().toLowerCase();
    if (!q) return PDF_TOOLS;
    return PDF_TOOLS.filter(
      (t) =>
        t.name.toLowerCase().includes(q) ||
        t.shortDesc.toLowerCase().includes(q) ||
        t.proFeature.toLowerCase().includes(q)
    );
  }, [query]);

  return (
    <main className="max-w-7xl mx-auto px-4 sm:px-6 py-10 sm:py-14">
      {/* Hero */}
      <section className="max-w-3xl mx-auto text-center mb-10 sm:mb-12">
        <h1
          className="text-3xl sm:text-5xl font-bold tracking-tight text-slate-900 dark:text-white mb-4"
          style={{ textWrap: 'balance' }}
        >
          Fast, Private PDF Tools. Zero Uploads.
        </h1>
        <p className="text-base sm:text-lg text-slate-600 dark:text-slate-400 leading-relaxed mb-7">
          Merge, compress, split, sign, and protect sensitive documents directly inside your browser. Nothing is ever sent to a server.
        </p>

        {/* Instant Search / Filter Bar */}
        <div className="relative max-w-md mx-auto">
          <Search className="w-4 h-4 text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
          <input
            type="text"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder="Filter tools (e.g. ocr, batch, compress, sign, merge)..."
            aria-label="Filter PDF tools"
            className="w-full pl-10 pr-10 py-2.5 rounded-xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 text-sm text-slate-900 dark:text-slate-100 placeholder:text-slate-400 focus:outline-none focus:ring-2 focus:ring-indigo-500/30 focus:border-indigo-500 transition-colors"
          />
          {query && (
            <button
              type="button"
              onClick={() => setQuery('')}
              aria-label="Clear search"
              className="absolute right-3 top-1/2 -translate-y-1/2 text-slate-400 hover:text-slate-600 dark:hover:text-slate-200 p-0.5"
            >
              <X className="w-4 h-4" />
            </button>
          )}
        </div>
      </section>

      {/* 8-Card Tool Grid */}
      {filteredTools.length === 0 ? (
        <div className="max-w-md mx-auto text-center py-12 px-6 rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900">
          <p className="text-sm font-medium text-slate-700 dark:text-slate-300 mb-3">
            No tools match &ldquo;{query}&rdquo;.
          </p>
          <button
            type="button"
            onClick={() => setQuery('')}
            className="px-4 py-2 text-xs font-semibold rounded-lg bg-indigo-600 text-white hover:bg-indigo-700 transition-colors"
          >
            Show All 10 Tools
          </button>
        </div>
      ) : (
        <section
          aria-label="PDF Tools"
          className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-5"
        >
          {filteredTools.map((tool) => (
            <button
              key={tool.id}
              type="button"
              onClick={() => onSelectTool(tool.id)}
              className="group text-left bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 hover:border-indigo-400 dark:hover:border-indigo-500 rounded-xl p-5 flex flex-col justify-between transition-all duration-150 hover:shadow-sm focus:outline-none focus-visible:ring-2 focus-visible:ring-indigo-500"
            >
              <div>
                <div className="flex items-start justify-between gap-3 mb-4">
                  <div
                    className={`w-10 h-10 rounded-lg border flex items-center justify-center shrink-0 ${tool.iconBgClass}`}
                  >
                    <ToolIcon
                      name={tool.iconName}
                      className={`w-5 h-5 ${tool.accentClass}`}
                    />
                  </div>
                  <span className="inline-flex items-center px-2 py-0.5 rounded-full text-[11px] font-semibold bg-indigo-50 dark:bg-indigo-950/70 text-indigo-700 dark:text-indigo-300 border border-indigo-200/70 dark:border-indigo-800/70 whitespace-nowrap shrink-0">
                    Pro · {tool.proFeature}
                  </span>
                </div>

                <h2 className="text-base font-semibold text-slate-900 dark:text-white mb-1.5 group-hover:text-indigo-600 dark:group-hover:text-indigo-400 transition-colors">
                  {tool.name}
                </h2>
                <p className="text-sm text-slate-600 dark:text-slate-400 leading-snug">
                  {tool.shortDesc}
                </p>
              </div>

              <div className="mt-5 pt-3 border-t border-slate-100 dark:border-slate-800/80 flex items-center justify-between text-xs font-medium text-slate-500 dark:text-slate-400 group-hover:text-indigo-600 dark:group-hover:text-indigo-400 transition-colors">
                <span>Open workspace</span>
                <ArrowRight className="w-3.5 h-3.5 transition-transform duration-150 group-hover:translate-x-0.5" />
              </div>
            </button>
          ))}
        </section>
      )}

      <FaqSection />
    </main>
  );
}
