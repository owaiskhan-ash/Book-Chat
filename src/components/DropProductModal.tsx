import { useEffect, useRef, useState, type FormEvent } from 'react';
import { X } from 'lucide-react';
import {
  MAX_IMAGE_URL_LENGTH,
  MAX_NOTE_LENGTH,
  MAX_TITLE_LENGTH,
  validateDropInput,
} from '../shared/dropEngine';

interface DropProductModalProps {
  open: boolean;
  onClose: () => void;
  onSubmitDrop: (input: {
    title: string;
    price: string;
    note: string;
    imageUrl?: string;
  }) => Promise<{ ok: true } | { ok: false; error: string }>;
}

export function DropProductModal({
  open,
  onClose,
  onSubmitDrop,
}: DropProductModalProps) {
  const [title, setTitle] = useState('');
  const [price, setPrice] = useState('');
  const [note, setNote] = useState('');
  const [imageUrl, setImageUrl] = useState('');
  const [error, setError] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);

  const titleInputRef = useRef<HTMLInputElement | null>(null);

  useEffect(() => {
    if (!open) return;
    setError(null);
    const timer = window.setTimeout(() => {
      titleInputRef.current?.focus();
    }, 30);

    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape' && !submitting) {
        onClose();
      }
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => {
      window.clearTimeout(timer);
      window.removeEventListener('keydown', handleKeyDown);
    };
  }, [open, onClose, submitting]);

  if (!open) return null;

  const handleSubmit = async (e: FormEvent) => {
    e.preventDefault();
    if (submitting) return;

    const check = validateDropInput({ title, price, note, imageUrl });
    if (!check.valid) {
      setError(check.error);
      return;
    }

    setSubmitting(true);
    setError(null);
    try {
      const result = await onSubmitDrop({
        title: check.title,
        price: String(check.price),
        note: check.note,
        imageUrl: check.imageUrl || undefined,
      });

      if (!result.ok) {
        setError(result.error);
        return;
      }

      setTitle('');
      setPrice('');
      setNote('');
      setImageUrl('');
      setError(null);
      onClose();
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-zinc-950/25 p-4 backdrop-blur-[2px]"
      onMouseDown={(e) => {
        if (e.target === e.currentTarget && !submitting) {
          onClose();
        }
      }}
    >
      <div
        role="dialog"
        aria-modal="true"
        aria-labelledby="drop-modal-title"
        className="w-full max-w-lg rounded-2xl border border-zinc-200 bg-white p-6 sm:p-7 shadow-xl shadow-zinc-950/5"
      >
        <div className="flex items-start justify-between gap-4">
          <div>
            <h2
              id="drop-modal-title"
              className="font-display text-2xl font-medium tracking-tight text-zinc-900"
            >
              Post a Live Product
            </h2>
            <p className="mt-1 text-sm text-zinc-500">
              Appears immediately in chat. First buyer to click Buy Now gets it.
            </p>
          </div>
          <button
            type="button"
            disabled={submitting}
            onClick={onClose}
            aria-label="Close drop product dialog"
            className="flex h-10 w-10 items-center justify-center rounded-lg text-zinc-400 transition-colors hover:bg-zinc-100 hover:text-zinc-900"
          >
            <X className="h-4 w-4" aria-hidden="true" />
          </button>
        </div>

        <form onSubmit={handleSubmit} noValidate className="mt-6 space-y-5">
          <div className="grid grid-cols-1 gap-4 sm:grid-cols-[1fr_140px]">
            <div>
              <label
                htmlFor="drop-title"
                className="block text-xs font-medium text-zinc-700"
              >
                Product title
              </label>
              <input
                ref={titleInputRef}
                id="drop-title"
                type="text"
                required
                maxLength={MAX_TITLE_LENGTH}
                value={title}
                onChange={(e) => {
                  setTitle(e.target.value);
                  if (error) setError(null);
                }}
                placeholder="e.g. Hand-Thrown Tea Bowl"
                className="mt-1.5 min-h-11 w-full rounded-lg border border-zinc-300 bg-white px-3.5 text-sm text-zinc-900 placeholder:text-zinc-400 focus:border-zinc-900 focus:outline-none"
              />
            </div>

            <div>
              <label
                htmlFor="drop-price"
                className="block text-xs font-medium text-zinc-700"
              >
                Price (USD)
              </label>
              <input
                id="drop-price"
                type="text"
                inputMode="decimal"
                required
                value={price}
                onChange={(e) => {
                  setPrice(e.target.value);
                  if (error) setError(null);
                }}
                placeholder="68"
                className="mt-1.5 min-h-11 w-full rounded-lg border border-zinc-300 bg-white px-3.5 font-mono text-sm tabular-nums text-zinc-900 placeholder:text-zinc-400 focus:border-zinc-900 focus:outline-none"
              />
            </div>
          </div>

          <div>
            <label
              htmlFor="drop-note"
              className="block text-xs font-medium text-zinc-700"
            >
              Details (optional)
            </label>
            <textarea
              id="drop-note"
              rows={2}
              maxLength={MAX_NOTE_LENGTH}
              value={note}
              onChange={(e) => setNote(e.target.value)}
              placeholder="Size, material, condition, or pickup note"
              className="mt-1.5 w-full resize-none rounded-lg border border-zinc-300 bg-white px-3.5 py-2.5 text-sm text-zinc-900 placeholder:text-zinc-400 focus:border-zinc-900 focus:outline-none"
            />
          </div>

          <div>
            <label
              htmlFor="drop-image-url"
              className="block text-xs font-medium text-zinc-700"
            >
              Photo URL (optional, https://)
            </label>
            <input
              id="drop-image-url"
              type="url"
              maxLength={MAX_IMAGE_URL_LENGTH}
              value={imageUrl}
              onChange={(e) => {
                setImageUrl(e.target.value);
                if (error) setError(null);
              }}
              placeholder="https://..."
              className="mt-1.5 min-h-11 w-full rounded-lg border border-zinc-300 bg-white px-3.5 text-sm text-zinc-900 placeholder:text-zinc-400 focus:border-zinc-900 focus:outline-none"
            />
          </div>

          {error && (
            <p role="alert" className="text-sm text-red-700">
              {error}
            </p>
          )}

          <div className="flex items-center justify-end gap-3 border-t border-zinc-100 pt-5">
            <button
              type="button"
              disabled={submitting}
              onClick={onClose}
              className="min-h-10 rounded-lg px-4 py-2 text-sm text-zinc-600 transition-colors hover:text-zinc-900 whitespace-nowrap"
            >
              Cancel
            </button>
            <button
              type="submit"
              disabled={submitting}
              className="min-h-10 rounded-lg bg-zinc-900 px-5 py-2 text-sm font-medium text-white transition-colors hover:bg-zinc-800 disabled:opacity-60 whitespace-nowrap focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-zinc-900"
            >
              {submitting ? 'Posting...' : 'Post Live Drop'}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}
