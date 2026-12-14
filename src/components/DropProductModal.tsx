import { useEffect, useRef, useState, type ChangeEvent, type FormEvent } from 'react';
import { ImagePlus, X } from 'lucide-react';
import { STUDIO_SAMPLE_ASSETS, validateDropInput } from '../shared/dropEngine';
import { compressImageFile } from '../utils/ephemeralCache';

interface DropProductModalProps {
  open: boolean;
  onClose: () => void;
  onSubmitDrop: (input: {
    title: string;
    price: string;
    note: string;
    imageUrl?: string;
  }) => { ok: true } | { ok: false; error: string };
}

export function DropProductModal({
  open,
  onClose,
  onSubmitDrop,
}: DropProductModalProps) {
  const [title, setTitle] = useState('');
  const [price, setPrice] = useState('');
  const [note, setNote] = useState('');
  const [imageUrl, setImageUrl] = useState<string | undefined>(undefined);
  const [error, setError] = useState<string | null>(null);
  const [processingImage, setProcessingImage] = useState(false);

  const titleInputRef = useRef<HTMLInputElement | null>(null);
  const fileInputRef = useRef<HTMLInputElement | null>(null);

  useEffect(() => {
    if (!open) return;
    setError(null);
    const timer = window.setTimeout(() => {
      titleInputRef.current?.focus();
    }, 30);

    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        onClose();
      }
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => {
      window.clearTimeout(timer);
      window.removeEventListener('keydown', handleKeyDown);
    };
  }, [open, onClose]);

  if (!open) return null;

  const handleFileChange = async (e: ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    setProcessingImage(true);
    setError(null);
    try {
      const dataUrl = await compressImageFile(file);
      setImageUrl(dataUrl);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Could not load image.');
    } finally {
      setProcessingImage(false);
      if (fileInputRef.current) {
        fileInputRef.current.value = '';
      }
    }
  };

  const handleSubmit = (e: FormEvent) => {
    e.preventDefault();
    const check = validateDropInput({ title, price, note });
    if (!check.valid) {
      setError(check.error);
      return;
    }

    const result = onSubmitDrop({
      title: check.title,
      price: String(check.price),
      note: check.note,
      imageUrl,
    });

    if (!result.ok) {
      setError(result.error);
      return;
    }

    setTitle('');
    setPrice('');
    setNote('');
    setImageUrl(undefined);
    setError(null);
    onClose();
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-zinc-950/25 p-4 backdrop-blur-[2px]"
      onMouseDown={(e) => {
        if (e.target === e.currentTarget) {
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
                maxLength={80}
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
              maxLength={240}
              value={note}
              onChange={(e) => setNote(e.target.value)}
              placeholder="Size, material, condition, or pickup note"
              className="mt-1.5 w-full resize-none rounded-lg border border-zinc-300 bg-white px-3.5 py-2.5 text-sm text-zinc-900 placeholder:text-zinc-400 focus:border-zinc-900 focus:outline-none"
            />
          </div>

          <div>
            <div className="flex items-center justify-between">
              <span className="text-xs font-medium text-zinc-700">
                Photo (optional, kept in cache only)
              </span>
              {imageUrl && (
                <button
                  type="button"
                  onClick={() => setImageUrl(undefined)}
                  className="text-xs text-zinc-500 hover:text-zinc-900"
                >
                  Remove photo
                </button>
              )}
            </div>

            {imageUrl ? (
              <div className="mt-2 overflow-hidden rounded-lg border border-zinc-200 bg-[#F4F3F1]">
                <img
                  src={imageUrl}
                  alt="Selected product preview"
                  referrerPolicy="no-referrer"
                  className="h-36 w-full object-cover"
                />
              </div>
            ) : (
              <div className="mt-2 flex flex-wrap items-center gap-2.5">
                <input
                  ref={fileInputRef}
                  type="file"
                  accept="image/*"
                  onChange={handleFileChange}
                  className="hidden"
                  aria-label="Upload product photo"
                />
                <button
                  type="button"
                  disabled={processingImage}
                  onClick={() => fileInputRef.current?.click()}
                  className="inline-flex min-h-10 items-center gap-2 rounded-lg border border-zinc-300 bg-white px-3.5 py-2 text-xs font-medium text-zinc-700 transition-colors hover:border-zinc-400 hover:text-zinc-900 whitespace-nowrap"
                >
                  <ImagePlus className="h-3.5 w-3.5" aria-hidden="true" />
                  <span>{processingImage ? 'Preparing...' : 'Upload Photo'}</span>
                </button>

                <span className="text-xs text-zinc-400">or studio sample:</span>

                {STUDIO_SAMPLE_ASSETS.map((sample) => (
                  <button
                    key={sample.id}
                    type="button"
                    onClick={() => setImageUrl(sample.imageUrl)}
                    className="min-h-10 rounded-lg border border-zinc-200 bg-zinc-50 px-3 py-2 text-xs text-zinc-600 transition-colors hover:border-zinc-400 hover:text-zinc-900 whitespace-nowrap"
                  >
                    {sample.label}
                  </button>
                ))}
              </div>
            )}
          </div>

          {error && (
            <p role="alert" className="text-sm text-red-700">
              {error}
            </p>
          )}

          <div className="flex items-center justify-end gap-3 border-t border-zinc-100 pt-5">
            <button
              type="button"
              onClick={onClose}
              className="min-h-10 rounded-lg px-4 py-2 text-sm text-zinc-600 transition-colors hover:text-zinc-900 whitespace-nowrap"
            >
              Cancel
            </button>
            <button
              type="submit"
              className="min-h-10 rounded-lg bg-zinc-900 px-5 py-2 text-sm font-medium text-white transition-colors hover:bg-zinc-800 whitespace-nowrap focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-zinc-900"
            >
              Post Live Drop
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}
