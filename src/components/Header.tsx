import { useEffect, useRef, useState } from 'react';
import { ChevronDown, FileText, Lock, Moon, Sun } from 'lucide-react';
import { PDF_TOOLS } from '../data/tools';
import { ToolId } from '../types/pdf';
import { ToolIcon } from './ToolIcon';

interface HeaderProps {
  activeTool: ToolId | null;
  onSelectTool: (tool: ToolId | null) => void;
  isDark: boolean;
  onToggleDark: () => void;
}

export function Header({
  activeTool,
  onSelectTool,
  isDark,
  onToggleDark,
}: HeaderProps) {
  const [dropdownOpen, setDropdownOpen] = useState(false);
  const menuRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    const handleOutside = (e: MouseEvent) => {
      if (menuRef.current && !menuRef.current.contains(e.target as Node)) {
        setDropdownOpen(false);
      }
    };
    const handleEsc = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setDropdownOpen(false);
    };
    document.addEventListener('mousedown', handleOutside);
    document.addEventListener('keydown', handleEsc);
    return () => {
      document.removeEventListener('mousedown', handleOutside);
      document.removeEventListener('keydown', handleEsc);
    };
  }, []);

  const currentToolDef = activeTool
    ? PDF_TOOLS.find((t) => t.id === activeTool)
    : null;

  return (
    <header className="sticky top-0 z-40 border-b border-slate-200 dark:border-slate-800 bg-white/95 dark:bg-slate-900/95 backdrop-blur-sm">
      <div className="max-w-7xl mx-auto px-4 sm:px-6 h-16 flex items-center justify-between gap-4 sm:gap-8">
        {/* Left: Brand Logo + Name */}
        <button
          type="button"
          onClick={() => onSelectTool(null)}
          className="flex items-center gap-2.5 text-left whitespace-nowrap shrink-0 group focus:outline-none focus-visible:ring-2 focus-visible:ring-indigo-500 rounded-lg py-1 pr-1"
        >
          <span className="w-8 h-8 rounded-lg bg-indigo-600 text-white flex items-center justify-center shadow-xs group-hover:bg-indigo-700 transition-colors">
            <FileText className="w-4 h-4" />
          </span>
          <span className="text-lg font-bold tracking-tight text-slate-900 dark:text-white">
            LocalPDF
          </span>
        </button>

        {/* Center: Quick-switch Tools dropdown */}
        <div className="relative" ref={menuRef}>
          <button
            type="button"
            onClick={() => setDropdownOpen((o) => !o)}
            aria-expanded={dropdownOpen}
            aria-haspopup="menu"
            className="flex items-center gap-2 px-3.5 py-2 rounded-lg text-sm font-medium text-slate-700 dark:text-slate-200 bg-slate-100/80 dark:bg-slate-800/80 hover:bg-slate-200/70 dark:hover:bg-slate-800 border border-slate-200/80 dark:border-slate-700 transition-colors whitespace-nowrap shrink-0 focus:outline-none focus-visible:ring-2 focus-visible:ring-indigo-500"
          >
            <span>{currentToolDef ? currentToolDef.name : 'Tools'}</span>
            <ChevronDown
              className={`w-4 h-4 text-slate-500 transition-transform duration-150 ${
                dropdownOpen ? 'rotate-180' : ''
              }`}
            />
          </button>

          {dropdownOpen && (
            <div
              role="menu"
              className="absolute left-1/2 -translate-x-1/2 mt-2 w-72 sm:w-80 rounded-xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 shadow-lg p-1.5 z-50"
            >
              <button
                type="button"
                role="menuitem"
                onClick={() => {
                  onSelectTool(null);
                  setDropdownOpen(false);
                }}
                className={`w-full text-left px-3 py-2 rounded-lg text-xs font-semibold tracking-wide transition-colors ${
                  activeTool === null
                    ? 'bg-indigo-50 dark:bg-indigo-950/60 text-indigo-700 dark:text-indigo-300'
                    : 'text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800'
                }`}
              >
                All PDF Tools (Dashboard)
              </button>
              <div className="my-1 border-t border-slate-100 dark:border-slate-800" />
              <div className="max-h-80 overflow-y-auto space-y-0.5">
                {PDF_TOOLS.map((tool) => {
                  const isActive = activeTool === tool.id;
                  return (
                    <button
                      key={tool.id}
                      type="button"
                      role="menuitem"
                      onClick={() => {
                        onSelectTool(tool.id);
                        setDropdownOpen(false);
                      }}
                      className={`w-full flex items-center gap-3 px-3 py-2 rounded-lg text-left transition-colors ${
                        isActive
                          ? 'bg-indigo-50 dark:bg-indigo-950/50 text-indigo-700 dark:text-indigo-300'
                          : 'text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-800/70'
                      }`}
                    >
                      <span
                        className={`w-7 h-7 rounded-md border flex items-center justify-center shrink-0 ${tool.iconBgClass}`}
                      >
                        <ToolIcon name={tool.iconName} className={`w-3.5 h-3.5 ${tool.accentClass}`} />
                      </span>
                      <span className="min-w-0 flex-1">
                        <span className="block text-sm font-medium truncate">
                          {tool.name}
                        </span>
                        <span className="block text-xs text-slate-500 dark:text-slate-400 truncate">
                          {tool.proFeature}
                        </span>
                      </span>
                    </button>
                  );
                })}
              </div>
            </div>
          )}
        </div>

        {/* Right: Privacy Badge + Dark/Light Toggle */}
        <div className="flex items-center gap-2.5 shrink-0">
          <div className="hidden md:flex items-center gap-1.5 px-3 py-1.5 rounded-full bg-emerald-50 dark:bg-emerald-950/50 border border-emerald-200/80 dark:border-emerald-800/70 text-emerald-700 dark:text-emerald-300 text-xs font-medium whitespace-nowrap shrink-0">
            <Lock className="w-3.5 h-3.5 shrink-0" />
            <span>100% Private — Files never leave your browser</span>
          </div>
          <div className="flex md:hidden items-center gap-1 px-2.5 py-1.5 rounded-full bg-emerald-50 dark:bg-emerald-950/50 border border-emerald-200/80 dark:border-emerald-800/70 text-emerald-700 dark:text-emerald-300 text-xs font-medium whitespace-nowrap shrink-0">
            <Lock className="w-3 h-3 shrink-0" />
            <span>100% Private</span>
          </div>

          <button
            type="button"
            onClick={onToggleDark}
            aria-label={isDark ? 'Switch to light mode' : 'Switch to dark mode'}
            title={isDark ? 'Switch to light mode' : 'Switch to dark mode'}
            className="w-9 h-9 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-700 flex items-center justify-center transition-colors shrink-0 focus:outline-none focus-visible:ring-2 focus-visible:ring-indigo-500"
          >
            {isDark ? <Sun className="w-4 h-4" /> : <Moon className="w-4 h-4" />}
          </button>
        </div>
      </div>
    </header>
  );
}
