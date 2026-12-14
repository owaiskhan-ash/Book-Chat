import { useEffect, useState } from 'react';
import { Lock, X } from 'lucide-react';
import { MAX_WHATSAPP_LENGTH, validateWhatsAppNumber } from '../shared/dropEngine';
import type { PendingBuyerAction } from '../hooks/useLiveDropRoom';

interface SignInModalProps {
  open: boolean;
  reason: string | null;
  pendingAction?: PendingBuyerAction | null;
  signingIn: boolean;
  error: string | null;
  onSignIn: (whatsappNumber?: string) => void;
  onClose: () => void;
}

export function SignInModal({
  open,
  reason,
  pendingAction = null,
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
  const isFastClaim = pendingAction?.type === 'claim';
  const isFastWaitlist = pendingAction?.type === 'waitlist';

  const heading = isFastClaim
    ? 'Sign in to claim now'
    : isFastWaitlist
      ? 'Sign in to join waitlist'
      : 'Sign in to Book Store';

  const ctaLabel = signingIn
    ? 'Connecting with Google...'
    : isFastClaim
      ? 'Continue with Google & Claim'
      : isFastWaitlist
        ? 'Continue with Google & Join Waitlist'
        : 'Continue with Google';

  return (
    <div
      className="animate-aire-backdrop fixed inset-0 z-50 flex items-end sm:items-center justify-center bg-zinc-950/25 p-0 sm:p-4 backdrop-blur-[2px]"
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
        className="animate-aire-sheet w-full sm:max-w-sm rounded-t-2xl sm:rounded-2xl border border-zinc-200 bg-white p-6 sm:p-7 shadow-xl shadow-zinc-950/5"
      >
        <div className="flex items-start justify-between gap-4">
          <h2
            id="signin-modal-title"
            className="font-display text-2xl font-medium tracking-tight text-zinc-900"
          >
            {heading}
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

        <p className="mt-2 text-sm leading-relaxed text-zinc-600">
          {isFastClaim && pendingAction
            ? `One tap with Google will automatically reserve "${pendingAction.dropTitle}" for you.`
            : reason ??
              'Sign in with Google to chat live, claim books in one tap, or join a waitlist.'}
        </p>

        {/* Primary 1-tap action right up front for fast live drops */}
        <div className="mt-5">
          <button
            type="button"
            disabled={signingIn}
            onClick={handleContinueClick}
            data-testid="signin-google-btn"
            className="min-h-11 w-full rounded-lg bg-zinc-900 px-5 py-2.5 text-sm font-medium text-white transition-[background-color,transform] duration-150 hover:bg-zinc-800 active:scale-[0.98] disabled:opacity-60 whitespace-nowrap focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-zinc-900"
          >
            {ctaLabel}
          </button>
        </div>

        {/* Optional WhatsApp pre-registration tucked neatly below */}
        <div className="mt-5 border-t border-zinc-100 pt-4">
          <label
            htmlFor="signin-whatsapp-input"
            className="block text-xs font-medium text-zinc-700"
          >
            WhatsApp number (optional, can add at checkout)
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
            placeholder="e.g. +91 98765 43210"
            className="mt-1.5 min-h-10 w-full rounded-lg border border-zinc-300 bg-white px-3.5 text-sm text-zinc-900 placeholder:text-zinc-400 focus:border-zinc-900 focus:outline-none"
          />
          <p className="mt-1.5 inline-flex items-center gap-1.5 text-[11px] text-zinc-500">
            <Lock className="h-3 w-3 text-zinc-400 shrink-0" aria-hidden="true" />
            <span>Private. Prefills your 1-tap WhatsApp cart.</span>
          </p>
        </div>

        {displayError && (
          <p role="alert" className="mt-3 text-xs text-red-700">
            {displayError}
          </p>
        )}

        <button
          type="button"
          disabled={signingIn}
          onClick={onClose}
          className="mt-4 min-h-9 w-full rounded-lg px-4 py-1.5 text-xs text-zinc-500 transition-colors hover:text-zinc-900"
        >
          Keep browsing as guest
        </button>
      </div>
    </div>
  );
}
