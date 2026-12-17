import type { MouseEvent } from 'react';
import { FileText } from 'lucide-react';
import { InfoPageId } from '../types/pdf';

interface SiteFooterProps {
  activePage: InfoPageId | null;
  onSelectPage: (page: InfoPageId) => void;
  onSelectHome: () => void;
}

export function SiteFooter({
  activePage,
  onSelectPage,
  onSelectHome,
}: SiteFooterProps) {
  const links: { id: InfoPageId; label: string }[] = [
    { id: 'privacy-policy', label: 'Privacy Policy' },
    { id: 'terms-of-service', label: 'Terms of Service' },
    { id: 'about-us', label: 'About Us' },
    { id: 'contact-us', label: 'Contact Us' },
  ];

  const handleLinkClick = (
    e: MouseEvent<HTMLAnchorElement>,
    handler: () => void
  ) => {
    if (e.metaKey || e.ctrlKey || e.shiftKey || e.altKey || e.button !== 0) {
      return;
    }
    e.preventDefault();
    handler();
  };

  return (
    <footer className="mt-auto border-t border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900">
      <div className="max-w-7xl mx-auto px-4 sm:px-6 py-8 flex flex-col md:flex-row items-start md:items-center justify-between gap-6">
        <div className="space-y-1.5">
          <a
            href="/"
            onClick={(e) => handleLinkClick(e, onSelectHome)}
            className="inline-flex items-center gap-2 text-left group cursor-pointer focus:outline-none focus-visible:ring-2 focus-visible:ring-indigo-500 rounded"
          >
            <span className="w-6 h-6 rounded-md bg-indigo-600 text-white flex items-center justify-center">
              <FileText className="w-3.5 h-3.5" />
            </span>
            <span className="text-sm font-bold text-slate-900 dark:text-white group-hover:text-indigo-600 dark:group-hover:text-indigo-400 transition-colors">
              LocalPDF
            </span>
          </a>
          <p className="text-xs text-slate-500 dark:text-slate-400">
            100% browser-based PDF tools. Files never leave your device.
          </p>
        </div>

        <nav
          aria-label="Footer navigation"
          className="flex flex-wrap items-center gap-x-6 gap-y-2 text-sm"
        >
          {links.map((link) => {
            const isActive = activePage === link.id;
            return (
              <a
                key={link.id}
                href={`/${link.id}`}
                onClick={(e) => handleLinkClick(e, () => onSelectPage(link.id))}
                className={`whitespace-nowrap shrink-0 transition-colors cursor-pointer hover:underline underline-offset-4 focus:outline-none focus-visible:ring-2 focus-visible:ring-indigo-500 rounded ${
                  isActive
                    ? 'font-semibold text-indigo-600 dark:text-indigo-400'
                    : 'text-slate-600 dark:text-slate-300 hover:text-slate-900 dark:hover:text-white'
                }`}
              >
                {link.label}
              </a>
            );
          })}
        </nav>
      </div>

      <div className="border-t border-slate-100 dark:border-slate-800/80">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 py-4 flex flex-col sm:flex-row items-center justify-between gap-2 text-xs text-slate-500 dark:text-slate-400">
          <span>© {new Date().getFullYear()} LocalPDF. All rights reserved.</span>
          <span>Client-Side PDF Processing · Zero File Uploads</span>
        </div>
      </div>
    </footer>
  );
}
