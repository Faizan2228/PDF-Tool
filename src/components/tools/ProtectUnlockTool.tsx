import { useMemo, useState } from 'react';
import { saveAs } from 'file-saver';
import {
  AlertCircle,
  Eye,
  EyeOff,
  FileText,
  Lock,
  RotateCcw,
  ShieldCheck,
  Unlock,
} from 'lucide-react';
import { ProcessedOutput } from '../../types/pdf';
import { formatBytes, isPdfFile, stripExtension } from '../../utils/format';
import {
  IncorrectPdfPasswordError,
  inspectPdfProtection,
  protectPdfWithPassword,
  uint8ToPdfBlob,
  unlockPdfWithPassword,
} from '../../utils/pdfEngine';
import { DropZone } from '../DropZone';
import { ProcessingBar } from '../ProcessingBar';
import { ResultBanner } from '../ResultBanner';

interface LoadedProtectionFile {
  file: File;
  bytes: Uint8Array;
  isEncrypted: boolean;
  pageCount: number | null;
}

function evaluatePasswordStrength(pw: string): {
  segments: number; // 0..4
  label: string;
  colorClass: string;
  tip: string;
} {
  if (!pw) {
    return {
      segments: 0,
      label: 'Enter password',
      colorClass: 'bg-slate-200 dark:bg-slate-700',
      tip: 'Use 10+ characters with letters, numbers, and symbols.',
    };
  }
  let score = 0;
  if (pw.length >= 8) score += 1;
  if (pw.length >= 12) score += 1;
  if (/[A-Z]/.test(pw) && /[a-z]/.test(pw)) score += 1;
  if (/\d/.test(pw) && /[^A-Za-z0-9]/.test(pw)) score += 1;

  if (score <= 1) {
    return {
      segments: 1,
      label: 'Weak',
      colorClass: 'bg-rose-500',
      tip: 'Add uppercase letters, numbers, and make it at least 8 characters.',
    };
  }
  if (score === 2) {
    return {
      segments: 2,
      label: 'Fair',
      colorClass: 'bg-amber-500',
      tip: 'Add special characters or extend length to 12+ characters.',
    };
  }
  if (score === 3) {
    return {
      segments: 3,
      label: 'Strong',
      colorClass: 'bg-emerald-500',
      tip: 'Good password strength for sensitive documents.',
    };
  }
  return {
    segments: 4,
    label: 'Very Strong',
    colorClass: 'bg-emerald-600',
    tip: 'Excellent entropy against brute-force guessing.',
  };
}

interface ProtectUnlockToolProps {
  onToast: (t: { type: 'error' | 'success' | 'info'; title: string; description?: string }) => void;
}

export function ProtectUnlockTool({ onToast }: ProtectUnlockToolProps) {
  const [mode, setMode] = useState<'lock' | 'unlock'>('lock');
  const [docFile, setDocFile] = useState<LoadedProtectionFile | null>(null);

  const [password, setPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [unlockError, setUnlockError] = useState<string | null>(null);

  const [loadingState, setLoadingState] = useState<{ label: string; progress?: number } | null>(null);
  const [result, setResult] = useState<ProcessedOutput | null>(null);

  const strength = useMemo(() => evaluatePasswordStrength(password), [password]);

  const handleFile = async (files: File[]) => {
    const file = files[0];
    if (!file || !isPdfFile(file)) {
      onToast({
        type: 'error',
        title: 'Invalid file type',
        description: 'Please upload a valid PDF (.pdf) file.',
      });
      return;
    }

    setResult(null);
    setUnlockError(null);
    setPassword('');
    setConfirmPassword('');
    setLoadingState({ label: `Inspecting encryption status of ${file.name}...`, progress: 30 });

    try {
      const bytes = new Uint8Array(await file.arrayBuffer());
      const info = await inspectPdfProtection(bytes);

      setDocFile({
        file,
        bytes,
        isEncrypted: info.isEncrypted,
        pageCount: info.pageCount,
      });

      // Automatically switch to the matching mode for smooth UX
      setMode(info.isEncrypted ? 'unlock' : 'lock');
    } catch (err) {
      onToast({
        type: 'error',
        title: 'Could not read PDF',
        description: err instanceof Error ? err.message : 'Unable to inspect PDF file.',
      });
    } finally {
      setLoadingState(null);
    }
  };

  const handleLock = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!docFile) return;

    if (docFile.isEncrypted) {
      onToast({
        type: 'error',
        title: 'Already locked',
        description: 'This PDF already has password protection. Switch to Unlock PDF first.',
      });
      return;
    }
    if (!password) {
      onToast({
        type: 'error',
        title: 'Password required',
        description: 'Enter a password to encrypt this document.',
      });
      return;
    }
    if (password !== confirmPassword) {
      onToast({
        type: 'error',
        title: 'Passwords do not match',
        description: 'Confirm password must match the password field.',
      });
      return;
    }

    setLoadingState({ label: 'Encrypting PDF locally with RC4 128-bit...', progress: 50 });
    try {
      const encryptedBytes = await protectPdfWithPassword(docFile.bytes, password);
      const blob = uint8ToPdfBlob(encryptedBytes);
      const fileName = `${stripExtension(docFile.file.name)}-protected.pdf`;

      saveAs(blob, fileName);
      setResult({
        blob,
        fileName,
        sizeBytes: blob.size,
        summaryNote: 'Password protected locally',
      });
    } catch (err) {
      onToast({
        type: 'error',
        title: 'Encryption failed',
        description: err instanceof Error ? err.message : 'Unable to encrypt PDF.',
      });
    } finally {
      setLoadingState(null);
    }
  };

  const handleUnlock = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!docFile) return;

    setUnlockError(null);
    setLoadingState({ label: 'Verifying password & decrypting locally...', progress: 25 });
    try {
      const unlockedBytes = await unlockPdfWithPassword(
        docFile.bytes,
        password,
        (done, total) => {
          setLoadingState({
            label: `Rebuilding unencrypted pages (${done}/${total})...`,
            progress: Math.round((done / total) * 100),
          });
        }
      );

      const blob = uint8ToPdfBlob(unlockedBytes);
      const fileName = `${stripExtension(docFile.file.name)}-unlocked.pdf`;

      saveAs(blob, fileName);
      setResult({
        blob,
        fileName,
        sizeBytes: blob.size,
        summaryNote: 'Password protection removed',
      });
    } catch (err) {
      if (err instanceof IncorrectPdfPasswordError) {
        setUnlockError(err.message);
      } else {
        setUnlockError(
          err instanceof Error
            ? err.message
            : 'Unable to unlock this PDF with the provided password.'
        );
      }
    } finally {
      setLoadingState(null);
    }
  };

  const handleReset = () => {
    setDocFile(null);
    setPassword('');
    setConfirmPassword('');
    setUnlockError(null);
    setResult(null);
  };

  return (
    <div>
      {/* Top Segmented Toggle */}
      <div className="flex justify-center mb-6">
        <div className="inline-flex p-1 rounded-xl bg-slate-200/80 dark:bg-slate-800 border border-slate-200 dark:border-slate-700">
          <button
            type="button"
            onClick={() => {
              setMode('lock');
              setUnlockError(null);
              setResult(null);
            }}
            className={`inline-flex items-center gap-2 px-5 py-2 rounded-lg text-sm font-semibold transition-colors cursor-pointer ${
              mode === 'lock'
                ? 'bg-white dark:bg-slate-900 text-slate-900 dark:text-white shadow-xs'
                : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white'
            }`}
          >
            <Lock className="w-4 h-4" />
            <span>Lock PDF</span>
          </button>
          <button
            type="button"
            onClick={() => {
              setMode('unlock');
              setUnlockError(null);
              setResult(null);
            }}
            className={`inline-flex items-center gap-2 px-5 py-2 rounded-lg text-sm font-semibold transition-colors cursor-pointer ${
              mode === 'unlock'
                ? 'bg-white dark:bg-slate-900 text-slate-900 dark:text-white shadow-xs'
                : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white'
            }`}
          >
            <Unlock className="w-4 h-4" />
            <span>Unlock PDF</span>
          </button>
        </div>
      </div>

      {loadingState && <ProcessingBar label={loadingState.label} progress={loadingState.progress} />}
      {result && <ResultBanner result={result} onReset={handleReset} />}

      {!docFile && !loadingState ? (
        <DropZone
          accept="application/pdf,.pdf"
          acceptLabel="Single PDF file (.pdf)"
          title={
            mode === 'lock'
              ? 'Drop a PDF to protect with a password'
              : 'Drop a password-protected PDF to unlock'
          }
          subtitle="All encryption and decryption happens strictly in your browser memory."
          onFilesSelected={handleFile}
        />
      ) : (
        docFile && (
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
            {/* Main Canvas (~70%): Minimalist Centered Document Card */}
            <div className="lg:col-span-7 flex items-center justify-center">
              <div className="w-full max-w-md rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-8 text-center">
                <div
                  className={`w-16 h-16 rounded-2xl mx-auto mb-5 flex items-center justify-center border ${
                    docFile.isEncrypted
                      ? 'bg-amber-50 dark:bg-amber-950/50 border-amber-200 dark:border-amber-800 text-amber-600 dark:text-amber-400'
                      : 'bg-emerald-50 dark:bg-emerald-950/50 border-emerald-200 dark:border-emerald-800 text-emerald-600 dark:text-emerald-400'
                  }`}
                >
                  {docFile.isEncrypted ? (
                    <Lock className="w-7 h-7" />
                  ) : (
                    <Unlock className="w-7 h-7" />
                  )}
                </div>

                <div className="inline-flex items-center gap-1.5 text-xs font-semibold mb-2 text-slate-500 dark:text-slate-400">
                  <FileText className="w-3.5 h-3.5" />
                  <span>
                    {docFile.isEncrypted ? 'Status: Password Locked' : 'Status: Unlocked'}
                  </span>
                </div>

                <h3 className="text-base font-semibold text-slate-900 dark:text-white break-all mb-2">
                  {docFile.file.name}
                </h3>

                <div className="flex items-center justify-center gap-2 text-xs font-mono text-slate-500 dark:text-slate-400 tabular-nums">
                  <span>{formatBytes(docFile.file.size)}</span>
                  <span aria-hidden="true">·</span>
                  <span>
                    {docFile.pageCount !== null
                      ? `${docFile.pageCount} ${docFile.pageCount === 1 ? 'page' : 'pages'}`
                      : 'Encrypted pages'}
                  </span>
                </div>
              </div>
            </div>

            {/* Right Sidebar (~30%): Lock / Unlock Form */}
            <aside className="lg:col-span-5 rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-5 sm:p-6">
              {mode === 'lock' ? (
                <form onSubmit={handleLock} className="space-y-4">
                  <h3 className="text-sm font-semibold text-slate-900 dark:text-white">
                    Set Document Password
                  </h3>

                  {docFile.isEncrypted && (
                    <div className="p-3 rounded-lg bg-amber-50 dark:bg-amber-950/40 border border-amber-200 dark:border-amber-800 text-xs text-amber-800 dark:text-amber-300 flex items-start gap-2">
                      <AlertCircle className="w-4 h-4 shrink-0 mt-0.5" />
                      <span>
                        This file is already encrypted. Switch to <strong>Unlock PDF</strong> above to remove its current lock first.
                      </span>
                    </div>
                  )}

                  <div>
                    <label
                      htmlFor="lock-pw"
                      className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1.5"
                    >
                      Password
                    </label>
                    <div className="relative">
                      <input
                        id="lock-pw"
                        type={showPassword ? 'text' : 'password'}
                        value={password}
                        onChange={(e) => setPassword(e.target.value)}
                        placeholder="Enter a strong password"
                        className="w-full pl-3 pr-10 py-2.5 rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 text-sm text-slate-900 dark:text-white focus:outline-none focus:ring-2 focus:ring-indigo-500/30 focus:border-indigo-500"
                      />
                      <button
                        type="button"
                        onClick={() => setShowPassword((s) => !s)}
                        aria-label={showPassword ? 'Hide password' : 'Show password'}
                        className="absolute right-3 top-1/2 -translate-y-1/2 text-slate-400 hover:text-slate-600 dark:hover:text-slate-200 cursor-pointer"
                      >
                        {showPassword ? (
                          <EyeOff className="w-4 h-4" />
                        ) : (
                          <Eye className="w-4 h-4" />
                        )}
                      </button>
                    </div>
                  </div>

                  {/* Live 4-segment Password Strength Meter */}
                  <div>
                    <div className="grid grid-cols-4 gap-1.5 mb-1.5">
                      {[1, 2, 3, 4].map((seg) => (
                        <div
                          key={seg}
                          className={`h-1.5 rounded-full transition-colors ${
                            strength.segments >= seg
                              ? strength.colorClass
                              : 'bg-slate-200 dark:bg-slate-700'
                          }`}
                        />
                      ))}
                    </div>
                    <div className="flex items-center justify-between text-xs">
                      <span className="font-semibold text-slate-700 dark:text-slate-300">
                        {strength.label}
                      </span>
                    </div>
                    <p className="text-[11px] text-slate-500 dark:text-slate-400 mt-0.5">
                      {strength.tip}
                    </p>
                  </div>

                  <div>
                    <label
                      htmlFor="lock-pw-confirm"
                      className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1.5"
                    >
                      Confirm Password
                    </label>
                    <input
                      id="lock-pw-confirm"
                      type={showPassword ? 'text' : 'password'}
                      value={confirmPassword}
                      onChange={(e) => setConfirmPassword(e.target.value)}
                      placeholder="Re-enter password"
                      className="w-full px-3 py-2.5 rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 text-sm text-slate-900 dark:text-white focus:outline-none focus:ring-2 focus:ring-indigo-500/30 focus:border-indigo-500"
                    />
                  </div>

                  <button
                    type="submit"
                    disabled={!!loadingState || docFile.isEncrypted}
                    className="w-full flex items-center justify-center gap-2 px-4 py-2.5 rounded-lg bg-indigo-600 hover:bg-indigo-700 disabled:opacity-50 text-white text-sm font-semibold transition-colors cursor-pointer"
                  >
                    <Lock className="w-4 h-4" />
                    <span>Encrypt & Download PDF</span>
                  </button>
                </form>
              ) : (
                <form onSubmit={handleUnlock} className="space-y-4">
                  <h3 className="text-sm font-semibold text-slate-900 dark:text-white">
                    Unlock Protected PDF
                  </h3>

                  {!docFile.isEncrypted && (
                    <div className="p-3 rounded-lg bg-emerald-50 dark:bg-emerald-950/40 border border-emerald-200 dark:border-emerald-800 text-xs text-emerald-800 dark:text-emerald-300">
                      This PDF does not require a password to open. You can still rebuild a clean copy or switch to <strong>Lock PDF</strong>.
                    </div>
                  )}

                  <div>
                    <label
                      htmlFor="unlock-pw"
                      className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1.5"
                    >
                      Current PDF Password
                    </label>
                    <div className="relative">
                      <input
                        id="unlock-pw"
                        type={showPassword ? 'text' : 'password'}
                        value={password}
                        onChange={(e) => {
                          setPassword(e.target.value);
                          setUnlockError(null);
                        }}
                        placeholder="Enter document password"
                        className="w-full pl-3 pr-10 py-2.5 rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 text-sm text-slate-900 dark:text-white focus:outline-none focus:ring-2 focus:ring-indigo-500/30 focus:border-indigo-500"
                      />
                      <button
                        type="button"
                        onClick={() => setShowPassword((s) => !s)}
                        aria-label={showPassword ? 'Hide password' : 'Show password'}
                        className="absolute right-3 top-1/2 -translate-y-1/2 text-slate-400 hover:text-slate-600 dark:hover:text-slate-200 cursor-pointer"
                      >
                        {showPassword ? (
                          <EyeOff className="w-4 h-4" />
                        ) : (
                          <Eye className="w-4 h-4" />
                        )}
                      </button>
                    </div>
                  </div>

                  {unlockError && (
                    <div
                      role="alert"
                      className="p-3 rounded-lg bg-rose-50 dark:bg-rose-950/40 border border-rose-200 dark:border-rose-800 text-xs text-rose-700 dark:text-rose-300 flex items-start gap-2"
                    >
                      <AlertCircle className="w-4 h-4 shrink-0 mt-0.5" />
                      <span>{unlockError}</span>
                    </div>
                  )}

                  <button
                    type="submit"
                    disabled={!!loadingState}
                    className="w-full flex items-center justify-center gap-2 px-4 py-2.5 rounded-lg bg-indigo-600 hover:bg-indigo-700 disabled:opacity-50 text-white text-sm font-semibold transition-colors cursor-pointer"
                  >
                    <Unlock className="w-4 h-4" />
                    <span>Unlock & Download PDF</span>
                  </button>
                </form>
              )}

              {/* Prominent Local Privacy Badge */}
              <div className="mt-4 p-3 rounded-lg bg-emerald-50/80 dark:bg-emerald-950/30 border border-emerald-200/80 dark:border-emerald-800/70 flex items-start gap-2.5 text-xs text-emerald-800 dark:text-emerald-300">
                <ShieldCheck className="w-4 h-4 shrink-0 mt-0.5 text-emerald-600 dark:text-emerald-400" />
                <span>
                  Your password is processed locally in your browser and never transmitted anywhere.
                </span>
              </div>

              <button
                type="button"
                onClick={handleReset}
                className="mt-3 w-full flex items-center justify-center gap-2 px-4 py-2 rounded-lg border border-slate-200 dark:border-slate-700 text-slate-600 dark:text-slate-300 hover:bg-slate-50 dark:hover:bg-slate-800 text-xs font-medium transition-colors cursor-pointer"
              >
                <RotateCcw className="w-3.5 h-3.5" />
                <span>Clear / Start Over</span>
              </button>
            </aside>
          </div>
        )
      )}
    </div>
  );
}
