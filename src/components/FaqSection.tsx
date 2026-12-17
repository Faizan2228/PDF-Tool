import { useState } from 'react';
import { ChevronDown } from 'lucide-react';

interface FaqItem {
  question: string;
  answer: string;
}

const FAQ_ITEMS: FaqItem[] = [
  {
    question: 'Do my files actually stay on my device, or are they uploaded somewhere?',
    answer:
      'Every single tool—merging, splitting, compressing, rotating, signing, password-locking, batch processing, and OCR text scanning—runs 100% inside your browser tab. Nothing is ever uploaded, stored, or sent to any server.',
  },
  {
    question: 'Can I safely use this for tax returns, bank statements, or signed contracts?',
    answer:
      'Yes—that is the whole reason LocalPDF exists. Because every calculation happens locally in your browser memory, you can even turn off your internet connection once the page loads and merge, sign, or encrypt sensitive documents completely offline.',
  },
  {
    question: 'Why did compressing my PDF under 100 KB make small text look softer?',
    answer:
      'To hit strict upload limits for job portals, visas, or government forms, the compressor renders pages and adjusts image quality in a loop until the file fits under your chosen KB target. If you are shrinking a long multi-page document into 100 KB, text can lose a bit of sharpness—so whenever a portal allows 500 KB or 2 MB, picking the larger preset keeps everything much crisper.',
  },
  {
    question: 'Why does Extract Text (OCR) pause for a moment the first time I use it?',
    answer:
      'The first time you scan a document in a given language, your browser caches that language pack locally for the Tesseract OCR engine. After that initial load, scanning additional pages or photos starts right away—all without sending your pages anywhere.',
  },
  {
    question: 'How does Batch Queue handle dozens of PDFs at once?',
    answer:
      'Batch Queue processes your files one by one right inside your browser so it stays gentle on memory, showing live progress for each file. Once finished, everything is bundled neatly into a single ZIP download.',
  },
  {
    question: 'What happens if I forget the password I put on a PDF?',
    answer:
      'Because we never see or save your passwords anywhere, there is no recovery backdoor or password reset. Keep a copy of your password in your password manager—and if you ever want to remove protection later, just drop the file into Protect / Unlock and enter your current password.',
  },
  {
    question: 'Are there any daily limits or watermarks on downloads?',
    answer:
      'No daily caps, no account sign-ups, and no watermarks. You can process single files or run an entire batch queue into a ZIP as often as you need, limited only by your device’s available memory.',
  },
];

export function FaqSection() {
  const [openIndex, setOpenIndex] = useState<number | null>(0);

  const toggle = (idx: number) => {
    setOpenIndex((prev) => (prev === idx ? null : idx));
  };

  return (
    <section
      aria-labelledby="faq-heading"
      className="mt-16 pt-12 border-t border-slate-200/80 dark:border-slate-800/80"
    >
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-8 lg:gap-12 items-start">
        <div className="lg:col-span-4">
          <h2
            id="faq-heading"
            className="text-2xl font-bold tracking-tight text-slate-900 dark:text-white mb-2.5"
            style={{ textWrap: 'balance' }}
          >
            Common questions, answered plainly
          </h2>
          <p className="text-sm text-slate-600 dark:text-slate-400 leading-relaxed">
            Everything you might want to know about how your files are handled, file quality trade-offs, and offline privacy.
          </p>
        </div>

        <div className="lg:col-span-8 divide-y divide-slate-200 dark:divide-slate-800 rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 overflow-hidden">
          {FAQ_ITEMS.map((item, idx) => {
            const isOpen = openIndex === idx;
            return (
              <div key={item.question}>
                <button
                  type="button"
                  aria-expanded={isOpen}
                  onClick={() => toggle(idx)}
                  className="w-full px-5 sm:px-6 py-4 text-left flex items-center justify-between gap-4 hover:bg-slate-50/80 dark:hover:bg-slate-800/40 transition-colors cursor-pointer focus:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-indigo-500"
                >
                  <span className="text-sm sm:text-[15px] font-semibold text-slate-900 dark:text-white leading-snug">
                    {item.question}
                  </span>
                  <ChevronDown
                    className={`w-4 h-4 text-slate-400 shrink-0 transition-transform duration-150 ${
                      isOpen ? 'rotate-180 text-indigo-600 dark:text-indigo-400' : ''
                    }`}
                  />
                </button>
                {isOpen && (
                  <div className="px-5 sm:px-6 pb-5 pt-0.5 text-sm text-slate-600 dark:text-slate-300 leading-relaxed">
                    {item.answer}
                  </div>
                )}
              </div>
            );
          })}
        </div>
      </div>
    </section>
  );
}
