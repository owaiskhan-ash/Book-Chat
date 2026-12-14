import { useEffect, useState } from 'react';
import { Lock, X } from 'lucide-react';
import { MAX_WHATSAPP_LENGTH, validateWhatsAppNumber } from '../shared/dropEngine';

interface SignInModalProps {
  open: boolean;
  reason: string | null;
  signingIn: boolean;
  error: string | null;
  onSignIn: (whatsappNumber?: string) => void;
  onClose: () => void;
}

export function SignInModal({
  open,
  reason,
  signingIn,
  error,
  onSignIn,
  onClose,
}: SignInModalProps) {
  const [whatsappInput, setWhatsappInput] = useState('');
  const [localError, setLocalError] = useState<string | null>(null);

  useEffect(() => {
    if (open) {
      setLocalError(null);
    }
  }, [open]);

  useEffect(() => {
    if (!open) return;
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape' && !signingIn) {
        onClose();
      }
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [open, signingIn, onClose]);

  if (!open) return null;

  const handleContinueClick = () => {
    if (signingIn) return;
    const trimmed = whatsappInput.trim();
    if (trimmed) {
      const check = validateWhatsAppNumber(trimmed);
      if (!check.valid) {
        setLocalError(check.error);
        return;
      }
      setLocalError(null);
      onSignIn(check.normalized);
      return;
    }
    setLocalError(null);
    onSignIn();
  };

  const displayError = localError ?? error;

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-zinc-950/25 p-4 backdrop-blur-[2px]"
      onMouseDown={(e) => {
        if (e.target === e.currentTarget && !signingIn) {
          onClose();
        }
      }}
    >
      <div
        role="dialog"
        aria-modal="true"
        aria-labelledby="signin-modal-title"
        className="w-full max-w-sm rounded-2xl border border-zinc-200 bg-white p-6 sm:p-7 shadow-xl shadow-zinc-950/5"
      >
        <div className="flex items-start justify-between gap-4">
          <h2
            id="signin-modal-title"
            className="font-display text-2xl font-medium tracking-tight text-zinc-900"
          >
            Sign in to Book Store
          </h2>
          <button
            type="button"
            disabled={signingIn}
            onClick={onClose}
            aria-label="Close sign in dialog"
            className="flex h-10 w-10 items-center justify-center rounded-lg text-zinc-400 transition-colors hover:bg-zinc-100 hover:text-zinc-900"
          >
            <X className="h-4 w-4" aria-hidden="true" />
          </button>
        </div>

        <p className="mt-2.5 text-sm leading-relaxed text-zinc-600">
          {reason ??
            'Sign in with Google to chat live, claim books instantly, or join a waitlist.'}
        </p>

        <div className="mt-5">
          <label
            htmlFor="signin-whatsapp-input"
            className="block text-xs font-medium text-zinc-700"
          >
            WhatsApp number (for registration & cart details)
          </label>
          <input
            id="signin-whatsapp-input"
            type="tel"
            inputMode="tel"
            autoComplete="tel"
            maxLength={MAX_WHATSAPP_LENGTH + 6}
            value={whatsappInput}
            onChange={(e) => {
              setWhatsappInput(e.target.value);
              if (localError) setLocalError(null);
            }}
            placeholder="e.g. +1 555 019 2834"
            className="mt-1.5 min-h-11 w-full rounded-lg border border-zinc-300 bg-white px-3.5 text-sm text-zinc-900 placeholder:text-zinc-400 focus:border-zinc-900 focus:outline-none"
          />
          <p className="mt-1.5 inline-flex items-center gap-1.5 text-[11px] text-zinc-500">
            <Lock className="h-3 w-3 text-zinc-400 shrink-0" aria-hidden="true" />
            <span>Kept private. Saved to your profile after Google sign-in.</span>
          </p>
        </div>

        {displayError && (
          <p role="alert" className="mt-3 text-xs text-red-700">
            {displayError}
          </p>
        )}

        <div className="mt-6 flex flex-col gap-2.5">
          <button
            type="button"
            disabled={signingIn}
            onClick={handleContinueClick}
            className="min-h-11 w-full rounded-lg bg-zinc-900 px-5 py-2.5 text-sm font-medium text-white transition-colors hover:bg-zinc-800 disabled:opacity-60 whitespace-nowrap focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-zinc-900"
          >
            {signingIn ? 'Connecting with Google...' : 'Continue with Google'}
          </button>
          <button
            type="button"
            disabled={signingIn}
            onClick={onClose}
            className="min-h-10 w-full rounded-lg px-4 py-2 text-sm text-zinc-500 transition-colors hover:text-zinc-900"
          >
            Keep browsing as guest
          </button>
        </div>
      </div>
    </div>
  );
}
