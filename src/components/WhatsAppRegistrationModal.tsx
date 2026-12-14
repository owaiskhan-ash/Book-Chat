import { useEffect, useState, type FormEvent } from 'react';
import { Lock, X } from 'lucide-react';
import { MAX_WHATSAPP_LENGTH, validateWhatsAppNumber } from '../shared/dropEngine';

interface WhatsAppRegistrationModalProps {
  open: boolean;
  initialNumber: string;
  saving: boolean;
  onSave: (whatsappNumber: string) => Promise<{ ok: true } | { ok: false; error: string }>;
  onSkip: () => void;
}

export function WhatsAppRegistrationModal({
  open,
  initialNumber,
  saving,
  onSave,
  onSkip,
}: WhatsAppRegistrationModalProps) {
  const [phone, setPhone] = useState(initialNumber);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (open) {
      setPhone(initialNumber);
      setError(null);
    }
  }, [open, initialNumber]);

  useEffect(() => {
    if (!open) return;
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape' && !saving) {
        onSkip();
      }
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [open, saving, onSkip]);

  if (!open) return null;

  const handleSubmit = async (e: FormEvent) => {
    e.preventDefault();
    if (saving) return;
    const check = validateWhatsAppNumber(phone);
    if (!check.valid) {
      setError(check.error);
      return;
    }
    setError(null);
    const res = await onSave(check.normalized);
    if (!res.ok) {
      setError(res.error);
    }
  };

  return (
    <div
      className="animate-aire-backdrop fixed inset-0 z-50 flex items-end sm:items-center justify-center bg-zinc-950/25 p-0 sm:p-4 backdrop-blur-[2px]"
      onMouseDown={(e) => {
        if (e.target === e.currentTarget && !saving) {
          onSkip();
        }
      }}
    >
      <div
        role="dialog"
        aria-modal="true"
        aria-labelledby="whatsapp-reg-title"
        className="animate-aire-sheet w-full sm:max-w-sm rounded-t-2xl sm:rounded-2xl border border-zinc-200 bg-white p-6 sm:p-7 shadow-xl shadow-zinc-950/5"
      >
        <div className="flex items-start justify-between gap-4">
          <h2
            id="whatsapp-reg-title"
            className="font-display text-2xl font-medium tracking-tight text-zinc-900"
          >
            Add your WhatsApp
          </h2>
          <button
            type="button"
            disabled={saving}
            onClick={onSkip}
            aria-label="Close WhatsApp registration"
            className="flex h-10 w-10 items-center justify-center rounded-lg text-zinc-400 transition-colors hover:bg-zinc-100 hover:text-zinc-900"
          >
            <X className="h-4 w-4" aria-hidden="true" />
          </button>
        </div>

        <p className="mt-2.5 text-sm leading-relaxed text-zinc-600">
          Add your WhatsApp number to complete registration so your claimed cart details are ready to send in one tap.
        </p>

        <form onSubmit={handleSubmit} noValidate className="mt-5 space-y-4">
          <div>
            <label
              htmlFor="whatsapp-reg-input"
              className="block text-xs font-medium text-zinc-700"
            >
              WhatsApp number (with country code)
            </label>
            <input
              id="whatsapp-reg-input"
              type="tel"
              inputMode="tel"
              autoComplete="tel"
              autoFocus
              maxLength={MAX_WHATSAPP_LENGTH + 6}
              value={phone}
              onChange={(e) => {
                setPhone(e.target.value);
                if (error) setError(null);
              }}
              placeholder="e.g. +1 555 019 2834"
              className="mt-1.5 min-h-11 w-full rounded-lg border border-zinc-300 bg-white px-3.5 text-sm text-zinc-900 placeholder:text-zinc-400 focus:border-zinc-900 focus:outline-none"
            />
            <p className="mt-1.5 inline-flex items-center gap-1.5 text-[11px] text-zinc-500">
              <Lock className="h-3 w-3 text-zinc-400 shrink-0" aria-hidden="true" />
              <span>Private to your account and the room host</span>
            </p>
          </div>

          {error && (
            <p role="alert" className="text-xs text-red-700">
              {error}
            </p>
          )}

          <div className="flex flex-col gap-2 pt-1">
            <button
              type="submit"
              disabled={saving}
              className="min-h-11 w-full rounded-lg bg-zinc-900 px-5 py-2.5 text-sm font-medium text-white transition-[background-color,transform] duration-150 hover:bg-zinc-800 active:scale-[0.98] disabled:opacity-60 whitespace-nowrap focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-zinc-900"
            >
              {saving ? 'Saving...' : 'Save WhatsApp Number'}
            </button>
            <button
              type="button"
              disabled={saving}
              onClick={onSkip}
              className="min-h-10 w-full rounded-lg px-4 py-2 text-sm text-zinc-500 transition-colors hover:text-zinc-900"
            >
              Skip for now
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}
