import { ArrowLeft, Mail, ShieldCheck } from 'lucide-react';
import { InfoPageId } from '../types/pdf';

interface InfoPageProps {
  pageId: InfoPageId;
  onBack: () => void;
  onSelectPage: (page: InfoPageId) => void;
}

const PAGE_TITLES: Record<InfoPageId, string> = {
  'privacy-policy': 'Privacy Policy',
  'terms-of-service': 'Terms of Service',
  'about-us': 'About Us',
  'contact-us': 'Contact Us',
};

export function InfoPage({ pageId, onBack, onSelectPage }: InfoPageProps) {
  return (
    <main className="max-w-3xl mx-auto px-4 sm:px-6 py-9 sm:py-12 w-full">
      <div className="flex items-center gap-2 text-xs font-medium text-slate-500 dark:text-slate-400 mb-5">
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
          {PAGE_TITLES[pageId]}
        </span>
      </div>

      <article className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-6 sm:p-10 space-y-6">
        {pageId === 'privacy-policy' && (
          <>
            <header className="border-b border-slate-100 dark:border-slate-800 pb-5">
              <h1 className="text-2xl sm:text-3xl font-bold tracking-tight text-slate-900 dark:text-white mb-2">
                Privacy Policy
              </h1>
              <p className="text-xs text-slate-500 dark:text-slate-400">
                Effective Date: December 17, 2026
              </p>
            </header>

            <section className="space-y-3 text-sm text-slate-600 dark:text-slate-300 leading-relaxed">
              <h2 className="text-base font-semibold text-slate-900 dark:text-white">
                1. Your PDF Files Never Leave Your Browser
              </h2>
              <p>
                LocalPDF is built as a 100% client-side web application. When you merge, compress, split, convert, sign, rotate, encrypt, batch-process, or run OCR on any PDF or image, all file reading and processing happen exclusively inside your browser’s local memory on your device.
              </p>
              <p>
                We do not upload, transmit, inspect, log, or store your documents, extracted text, signatures, or PDF passwords on any external server. Once you close or refresh your browser tab, any files loaded into the workspace are cleared from memory.
              </p>
            </section>

            <section className="space-y-3 text-sm text-slate-600 dark:text-slate-300 leading-relaxed">
              <h2 className="text-base font-semibold text-slate-900 dark:text-white">
                2. Local Browser Preferences
              </h2>
              <p>
                LocalPDF uses your browser’s local storage strictly to remember interface preferences such as Light or Dark mode, and caches Tesseract OCR language recognition models locally so repeat scans run faster. None of this data identifies you personally or contains your document contents.
              </p>
            </section>

            <section className="space-y-3 text-sm text-slate-600 dark:text-slate-300 leading-relaxed">
              <h2 className="text-base font-semibold text-slate-900 dark:text-white">
                3. Third-Party Advertising & Cookies (Google AdSense)
              </h2>
              <p>
                To keep all PDF utilities free without usage caps or paywalls, this website may display advertisements served by third-party advertising partners, including <strong>Google AdSense</strong>.
              </p>
              <p>
                Third-party vendors, including Google, use cookies to serve ads based on a user’s prior visits to this website or other websites on the internet. Google’s use of advertising cookies enables it and its partners to serve ads to you based on your visit to this site and/or other sites across the web.
              </p>
              <p>
                Advertising cookies never have access to the local PDF files or images you process inside LocalPDF. You may opt out of personalized advertising at any time by visiting{' '}
                <a
                  href="https://adssettings.google.com"
                  target="_blank"
                  rel="noopener noreferrer"
                  className="text-indigo-600 dark:text-indigo-400 underline underline-offset-2"
                >
                  Google Ads Settings
                </a>{' '}
                or{' '}
                <a
                  href="https://www.aboutads.info/choices/"
                  target="_blank"
                  rel="noopener noreferrer"
                  className="text-indigo-600 dark:text-indigo-400 underline underline-offset-2"
                >
                  aboutads.info
                </a>
                , or by adjusting cookie controls in your browser settings.
              </p>
            </section>

            <section className="space-y-2 text-sm text-slate-600 dark:text-slate-300 leading-relaxed">
              <h2 className="text-base font-semibold text-slate-900 dark:text-white">
                4. Contact Regarding Privacy
              </h2>
              <p>
                If you have questions about this Privacy Policy or advertising disclosures, please reach out via our{' '}
                <button
                  type="button"
                  onClick={() => onSelectPage('contact-us')}
                  className="text-indigo-600 dark:text-indigo-400 underline underline-offset-2 cursor-pointer"
                >
                  Contact Us
                </button>{' '}
                page.
              </p>
            </section>
          </>
        )}

        {pageId === 'terms-of-service' && (
          <>
            <header className="border-b border-slate-100 dark:border-slate-800 pb-5">
              <h1 className="text-2xl sm:text-3xl font-bold tracking-tight text-slate-900 dark:text-white mb-2">
                Terms of Service
              </h1>
              <p className="text-xs text-slate-500 dark:text-slate-400">
                Last Updated: December 17, 2026
              </p>
            </header>

            <section className="space-y-3 text-sm text-slate-600 dark:text-slate-300 leading-relaxed">
              <h2 className="text-base font-semibold text-slate-900 dark:text-white">
                1. Acceptance of Terms
              </h2>
              <p>
                By accessing and using LocalPDF, you agree to be bound by these Terms of Service. LocalPDF provides browser-based PDF editing, conversion, compression, OCR, and protection utilities free of charge for personal and commercial use.
              </p>
            </section>

            <section className="space-y-3 text-sm text-slate-600 dark:text-slate-300 leading-relaxed">
              <h2 className="text-base font-semibold text-slate-900 dark:text-white">
                2. User Responsibility for Backups & Passwords
              </h2>
              <p>
                Because every operation runs locally in your browser and we never upload or retain copies of your files or credentials:
              </p>
              <ul className="list-disc pl-5 space-y-1.5">
                <li>
                  <strong>Keep Original Backups:</strong> You are solely responsible for maintaining backup copies of your original documents before compressing, deleting pages, signing, or converting files.
                </li>
                <li>
                  <strong>Remember Your Passwords:</strong> When locking PDFs with Protect / Unlock or Batch Queue, LocalPDF never transmits or stores your password. If you forget a password you applied to a document, there is no recovery mechanism or reset option.
                </li>
                <li>
                  <strong>Verify Output Quality:</strong> Always review compressed, signed, or OCR-extracted outputs before submitting them to official portals or third parties.
                </li>
              </ul>
            </section>

            <section className="space-y-3 text-sm text-slate-600 dark:text-slate-300 leading-relaxed">
              <h2 className="text-base font-semibold text-slate-900 dark:text-white">
                3. Lawful Use & Ownership
              </h2>
              <p>
                You retain 100% ownership and copyright of every document you process. You agree to use LocalPDF only with files you own or are legally authorized to modify, unlock, or convert.
              </p>
            </section>

            <section className="space-y-3 text-sm text-slate-600 dark:text-slate-300 leading-relaxed">
              <h2 className="text-base font-semibold text-slate-900 dark:text-white">
                4. Disclaimer of Warranties
              </h2>
              <p>
                LocalPDF is provided &ldquo;as is&rdquo; and &ldquo;as available&rdquo; without warranties of any kind, whether express or implied. To the maximum extent permitted by law, LocalPDF shall not be liable for any data loss, formatting variance, or indirect damages arising from use of the tools.
              </p>
            </section>
          </>
        )}

        {pageId === 'about-us' && (
          <>
            <header className="border-b border-slate-100 dark:border-slate-800 pb-5">
              <h1 className="text-2xl sm:text-3xl font-bold tracking-tight text-slate-900 dark:text-white mb-2">
                About LocalPDF
              </h1>
              <p className="text-sm text-slate-500 dark:text-slate-400">
                Fast, free, zero-upload PDF tools built for everyday privacy.
              </p>
            </header>

            <section className="space-y-3 text-sm text-slate-600 dark:text-slate-300 leading-relaxed">
              <h2 className="text-base font-semibold text-slate-900 dark:text-white">
                Our Mission
              </h2>
              <p>
                Most online PDF sites force you to upload sensitive documents—tax forms, passports, employment contracts, and bank statements—onto remote servers just to merge two pages or shrink a file under 200 KB.
              </p>
              <p>
                LocalPDF was created with a simpler, safer standard: modern browsers are fast enough to handle PDF assembly, canvas compression, signature placement, encryption, and OCR right on your own device. By eliminating file uploads completely, your documents remain yours from start to finish.
              </p>
            </section>

            <section className="space-y-3 text-sm text-slate-600 dark:text-slate-300 leading-relaxed">
              <h2 className="text-base font-semibold text-slate-900 dark:text-white">
                What You Can Do Here
              </h2>
              <p>
                From combining job application packets and compressing visa scans to extracting text from photographed receipts or locking tax returns with a password, all 10 tools on LocalPDF are free to use with no sign-ups, no daily limits, and no watermarks.
              </p>
            </section>

            <div className="p-4 rounded-xl bg-emerald-50/70 dark:bg-emerald-950/30 border border-emerald-200/80 dark:border-emerald-800/70 flex items-start gap-3 text-xs text-emerald-800 dark:text-emerald-300">
              <ShieldCheck className="w-4 h-4 shrink-0 mt-0.5 text-emerald-600 dark:text-emerald-400" />
              <span>
                Every single tool runs client-side in your browser memory—no file ever touches a server.
              </span>
            </div>
          </>
        )}

        {pageId === 'contact-us' && (
          <>
            <header className="border-b border-slate-100 dark:border-slate-800 pb-5">
              <h1 className="text-2xl sm:text-3xl font-bold tracking-tight text-slate-900 dark:text-white mb-2">
                Contact Us
              </h1>
              <p className="text-sm text-slate-500 dark:text-slate-400">
                Questions, bug reports, or privacy inquiries—we are happy to help.
              </p>
            </header>

            <section className="space-y-4 text-sm text-slate-600 dark:text-slate-300 leading-relaxed">
              <p>
                Have feedback on one of our PDF tools, spotted a rendering issue with a specific document layout, or want to reach out regarding advertising or privacy compliance? Send us an email anytime.
              </p>

              <div className="p-5 rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-800/50 space-y-3">
                <div className="flex items-center gap-3">
                  <div className="w-9 h-9 rounded-lg bg-indigo-50 dark:bg-indigo-950/60 border border-indigo-200/70 dark:border-indigo-800/60 text-indigo-600 dark:text-indigo-400 flex items-center justify-center shrink-0">
                    <Mail className="w-4 h-4" />
                  </div>
                  <div>
                    <p className="text-xs font-medium text-slate-500 dark:text-slate-400">
                      General Support & Inquiries
                    </p>
                    <a
                      href="mailto:hello@yourdomain.com"
                      className="text-sm font-semibold text-indigo-600 dark:text-indigo-400 hover:underline"
                    >
                      hello@yourdomain.com
                    </a>
                  </div>
                </div>

                <div className="pt-3 border-t border-slate-200/80 dark:border-slate-700/80 grid grid-cols-1 sm:grid-cols-2 gap-3 text-xs">
                  <div>
                    <p className="font-semibold text-slate-900 dark:text-white">
                      Typical Response Time
                    </p>
                    <p className="text-slate-500 dark:text-slate-400 mt-0.5">
                      1–2 business days (Monday–Friday)
                    </p>
                  </div>
                  <div>
                    <p className="font-semibold text-slate-900 dark:text-white">
                      Helpful Bug Report Details
                    </p>
                    <p className="text-slate-500 dark:text-slate-400 mt-0.5">
                      Tool name, browser version, and approximate page count
                    </p>
                  </div>
                </div>
              </div>

              <p className="text-xs text-slate-500 dark:text-slate-400">
                Please do not attach confidential personal documents (such as tax returns, IDs, or banking PDFs) to support emails—LocalPDF is designed so your files never leave your own device.
              </p>
            </section>
          </>
        )}
      </article>
    </main>
  );
}
