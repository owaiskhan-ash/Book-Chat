import { useEffect, useRef, useState, type ChangeEvent, type FormEvent } from 'react';
import { ImagePlus, X } from 'lucide-react';
import {
  BOOK_CONDITIONS,
  HOLD_DURATION_OPTIONS,
  MAX_AUTHOR_LENGTH,
  MAX_IMAGE_URL_LENGTH,
  MAX_NOTE_LENGTH,
  MAX_TITLE_LENGTH,
  SUPPORTED_CURRENCIES,
  validateDropInput,
  type BookCondition,
  type BookDraftItem,
  type CurrencyCode,
  type HoldMinutes,
  type ProductDropItem,
} from '../shared/dropEngine';
import { compressImageFile } from '../utils/imageUpload';
import type { BookDropPayload } from '../hooks/useLiveDropRoom';

interface DropProductModalProps {
  open: boolean;
  editingDrop?: ProductDropItem | null;
  editingDraft?: BookDraftItem | null;
  defaultSaveAsDraft?: boolean;
  existingPhotoUrl?: string;
  defaultCurrency: CurrencyCode;
  onClose: () => void;
  onSubmitDrop: (
    input: BookDropPayload
  ) => Promise<{ ok: true } | { ok: false; error: string }>;
  onSaveDraft?: (
    input: BookDropPayload
  ) => Promise<{ ok: true } | { ok: false; error: string }>;
  onPublishEditedDraft?: (
    input: BookDropPayload
  ) => Promise<{ ok: true } | { ok: false; error: string }>;
}

const CURRENCY_LABELS: Record<CurrencyCode, string> = {
  USD: 'USD ($)',
  INR: 'INR (₹)',
  EUR: 'EUR (€)',
  GBP: 'GBP (£)',
  SGD: 'SGD (S$)',
  AUD: 'AUD (A$)',
  CAD: 'CAD (C$)',
};

const HOLD_LABELS: Record<HoldMinutes, string> = {
  0: 'No hold timer',
  10: '10 min hold',
  15: '15 min hold',
  30: '30 min hold',
  60: '60 min hold',
};

export function DropProductModal({
  open,
  editingDrop = null,
  editingDraft = null,
  defaultSaveAsDraft = false,
  existingPhotoUrl,
  defaultCurrency,
  onClose,
  onSubmitDrop,
  onSaveDraft,
  onPublishEditedDraft,
}: DropProductModalProps) {
  const isEditingDrop = Boolean(editingDrop);
  const isEditingDraft = Boolean(editingDraft);
  const editSource = editingDrop ?? editingDraft;

  const [title, setTitle] = useState('');
  const [author, setAuthor] = useState('');
  const [condition, setCondition] = useState<BookCondition>('');
  const [price, setPrice] = useState('');
  const [currency, setCurrency] = useState<CurrencyCode>(defaultCurrency);
  const [holdMinutes, setHoldMinutes] = useState<HoldMinutes>(15);
  const [note, setNote] = useState('');
  const [imageUrl, setImageUrl] = useState('');
  const [uploadedPhotoDataUrl, setUploadedPhotoDataUrl] = useState<string | null>(null);
  const [uploadedPhotoSizeKB, setUploadedPhotoSizeKB] = useState<number | null>(null);
  const [removeExistingPhoto, setRemoveExistingPhoto] = useState(false);
  const [showUrlInput, setShowUrlInput] = useState(false);
  const [compressing, setCompressing] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState<'live' | 'draft' | null>(null);

  const titleInputRef = useRef<HTMLInputElement | null>(null);
  const fileInputRef = useRef<HTMLInputElement | null>(null);

  const editSourceId = editSource?.id ?? null;

  useEffect(() => {
    if (!open) return;

    if (editSource) {
      setTitle(editSource.title);
      setAuthor(editSource.author ?? '');
      setCondition(editSource.condition ?? '');
      setPrice(String(editSource.price));
      setCurrency(editSource.currency);
      setHoldMinutes(editSource.holdMinutes ?? 15);
      setNote(editSource.note ?? '');
      setImageUrl(editSource.imageUrl ?? '');
      setShowUrlInput(Boolean(editSource.imageUrl));
      setUploadedPhotoDataUrl(null);
      setUploadedPhotoSizeKB(null);
      setRemoveExistingPhoto(false);
    } else {
      setTitle('');
      setAuthor('');
      setCondition('');
      setPrice('');
      setCurrency(defaultCurrency);
      setHoldMinutes(15);
      setNote('');
      setImageUrl('');
      setShowUrlInput(false);
      setUploadedPhotoDataUrl(null);
      setUploadedPhotoSizeKB(null);
      setRemoveExistingPhoto(false);
    }
    setError(null);

    const timer = window.setTimeout(() => {
      titleInputRef.current?.focus();
    }, 30);

    return () => {
      window.clearTimeout(timer);
    };
    // Initialize only when modal opens or switches to a different drop/draft record
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [open, editSourceId]);

  useEffect(() => {
    if (!open) return;
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape' && !submitting) {
        onClose();
      }
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => {
      window.removeEventListener('keydown', handleKeyDown);
    };
  }, [open, onClose, submitting]);

  if (!open) return null;

  const activePreviewUrl =
    uploadedPhotoDataUrl ||
    (!removeExistingPhoto && existingPhotoUrl) ||
    (imageUrl.trim().startsWith('https://') ? imageUrl.trim() : null);

  const handleFileChange = async (e: ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;

    setCompressing(true);
    setError(null);
    try {
      const res = await compressImageFile(file);
      if (!res.ok) {
        setError(res.error);
        return;
      }
      setUploadedPhotoDataUrl(res.dataUrl);
      setUploadedPhotoSizeKB(res.sizeKB);
      setImageUrl('');
      setShowUrlInput(false);
      setRemoveExistingPhoto(false);
    } finally {
      setCompressing(false);
    }
  };

  const handleClearPhoto = () => {
    setUploadedPhotoDataUrl(null);
    setUploadedPhotoSizeKB(null);
    setImageUrl('');
    if (editSource?.photoId) {
      setRemoveExistingPhoto(true);
    }
  };

  const buildValidatedPayload = (): BookDropPayload | null => {
    const check = validateDropInput({
      title,
      author,
      condition,
      price,
      currency,
      note,
      imageUrl: uploadedPhotoDataUrl ? '' : imageUrl,
      holdMinutes,
    });
    if (!check.valid) {
      setError(check.error);
      return null;
    }

    return {
      title: check.title,
      author: check.author,
      condition: check.condition,
      price: String(check.price),
      currency: check.currency,
      note: check.note,
      imageUrl: uploadedPhotoDataUrl ? '' : check.imageUrl,
      photoDataUrl: uploadedPhotoDataUrl,
      removeExistingPhoto,
      holdMinutes: check.holdMinutes,
    };
  };

  const runAction = async (mode: 'live' | 'draft') => {
    if (submitting || compressing) return;
    const payload = buildValidatedPayload();
    if (!payload) return;

    setSubmitting(mode);
    setError(null);
    try {
      const result =
        mode === 'draft' && onSaveDraft
          ? await onSaveDraft(payload)
          : isEditingDraft && onPublishEditedDraft
            ? await onPublishEditedDraft(payload)
            : await onSubmitDrop(payload);

      if (!result.ok) {
        setError(result.error);
        return;
      }

      onClose();
    } finally {
      setSubmitting(null);
    }
  };

  const handleSubmit = (e: FormEvent) => {
    e.preventDefault();
    if (isEditingDrop) {
      void runAction('live');
      return;
    }
    if (isEditingDraft || defaultSaveAsDraft) {
      void runAction('draft');
      return;
    }
    void runAction('live');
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
        className="max-h-[90vh] w-full max-w-lg overflow-y-auto rounded-2xl border border-zinc-200 bg-white p-6 sm:p-7 shadow-xl shadow-zinc-950/5"
      >
        <div className="flex items-start justify-between gap-4">
          <div>
            <h2
              id="drop-modal-title"
              className="font-display text-2xl font-medium tracking-tight text-zinc-900"
            >
              {isEditingDrop
                ? 'Edit Book'
                : isEditingDraft
                  ? 'Edit Draft Book'
                  : defaultSaveAsDraft
                    ? 'Prepare a Draft Book'
                    : 'Post a Live Book'}
            </h2>
            <p className="mt-1 text-sm text-zinc-500">
              {isEditingDrop
                ? 'Changes sync immediately across everyone viewing the room.'
                : isEditingDraft || defaultSaveAsDraft
                  ? 'Saved privately in your draft queue until you tap Drop Live.'
                  : 'Post straight into live chat, or save to your private draft queue.'}
            </p>
          </div>
          <button
            type="button"
            disabled={Boolean(submitting)}
            onClick={onClose}
            aria-label="Close book dialog"
            className="flex h-10 w-10 items-center justify-center rounded-lg text-zinc-400 transition-colors hover:bg-zinc-100 hover:text-zinc-900"
          >
            <X className="h-4 w-4" aria-hidden="true" />
          </button>
        </div>

        <form onSubmit={handleSubmit} noValidate className="mt-6 space-y-5">
          {/* Title & Author */}
          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
            <div>
              <label
                htmlFor="drop-title"
                className="block text-xs font-medium text-zinc-700"
              >
                Book title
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
                placeholder="e.g. Design As Art"
                className="mt-1.5 min-h-11 w-full rounded-lg border border-zinc-300 bg-white px-3.5 text-sm text-zinc-900 placeholder:text-zinc-400 focus:border-zinc-900 focus:outline-none"
              />
            </div>

            <div>
              <label
                htmlFor="drop-author"
                className="block text-xs font-medium text-zinc-700"
              >
                Author (optional)
              </label>
              <input
                id="drop-author"
                type="text"
                maxLength={MAX_AUTHOR_LENGTH}
                value={author}
                onChange={(e) => {
                  setAuthor(e.target.value);
                  if (error) setError(null);
                }}
                placeholder="e.g. Bruno Munari"
                className="mt-1.5 min-h-11 w-full rounded-lg border border-zinc-300 bg-white px-3.5 text-sm text-zinc-900 placeholder:text-zinc-400 focus:border-zinc-900 focus:outline-none"
              />
            </div>
          </div>

          {/* Price, Currency, Condition, Hold Timer */}
          <div className="grid grid-cols-2 gap-4 sm:grid-cols-4">
            <div>
              <label
                htmlFor="drop-currency"
                className="block text-xs font-medium text-zinc-700"
              >
                Currency
              </label>
              <select
                id="drop-currency"
                value={currency}
                onChange={(e) => setCurrency(e.target.value as CurrencyCode)}
                className="mt-1.5 min-h-11 w-full rounded-lg border border-zinc-300 bg-white px-2.5 text-sm text-zinc-900 focus:border-zinc-900 focus:outline-none"
              >
                {SUPPORTED_CURRENCIES.map((code) => (
                  <option key={code} value={code}>
                    {CURRENCY_LABELS[code]}
                  </option>
                ))}
              </select>
            </div>

            <div>
              <label
                htmlFor="drop-price"
                className="block text-xs font-medium text-zinc-700"
              >
                Price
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
                placeholder="24"
                className="mt-1.5 min-h-11 w-full rounded-lg border border-zinc-300 bg-white px-3 font-mono text-sm tabular-nums text-zinc-900 placeholder:text-zinc-400 focus:border-zinc-900 focus:outline-none"
              />
            </div>

            <div>
              <label
                htmlFor="drop-condition"
                className="block text-xs font-medium text-zinc-700"
              >
                Condition
              </label>
              <select
                id="drop-condition"
                value={condition}
                onChange={(e) => setCondition(e.target.value as BookCondition)}
                className="mt-1.5 min-h-11 w-full rounded-lg border border-zinc-300 bg-white px-2.5 text-sm text-zinc-900 focus:border-zinc-900 focus:outline-none"
              >
                {BOOK_CONDITIONS.map((cond) => (
                  <option key={cond || 'none'} value={cond}>
                    {cond || 'Not specified'}
                  </option>
                ))}
              </select>
            </div>

            <div>
              <label
                htmlFor="drop-hold"
                className="block text-xs font-medium text-zinc-700"
              >
                Claim hold
              </label>
              <select
                id="drop-hold"
                value={holdMinutes}
                onChange={(e) =>
                  setHoldMinutes(Number(e.target.value) as HoldMinutes)
                }
                className="mt-1.5 min-h-11 w-full rounded-lg border border-zinc-300 bg-white px-2.5 text-sm text-zinc-900 focus:border-zinc-900 focus:outline-none"
              >
                {HOLD_DURATION_OPTIONS.map((mins) => (
                  <option key={mins} value={mins}>
                    {HOLD_LABELS[mins]}
                  </option>
                ))}
              </select>
            </div>
          </div>

          {/* Notes */}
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
              placeholder="Edition, paperback or hardcover, pickup or shipping note"
              className="mt-1.5 w-full resize-none rounded-lg border border-zinc-300 bg-white px-3.5 py-2.5 text-sm text-zinc-900 placeholder:text-zinc-400 focus:border-zinc-900 focus:outline-none"
            />
          </div>

          {/* Direct Photo Upload + Optional HTTPS URL */}
          <div>
            <div className="flex items-center justify-between gap-2">
              <span className="block text-xs font-medium text-zinc-700">
                Book photo (optional)
              </span>
              <button
                type="button"
                onClick={() => setShowUrlInput((prev) => !prev)}
                className="text-xs text-zinc-500 underline decoration-zinc-300 underline-offset-4 hover:text-zinc-900"
              >
                {showUrlInput ? 'Hide URL field' : 'Or paste image URL'}
              </button>
            </div>

            <input
              ref={fileInputRef}
              type="file"
              accept="image/*"
              onChange={handleFileChange}
              className="sr-only"
              id="drop-photo-file"
            />

            {activePreviewUrl ? (
              <div className="mt-2 overflow-hidden rounded-xl border border-zinc-200 bg-[#F4F3F1]">
                <img
                  src={activePreviewUrl}
                  alt={title || 'Book preview'}
                  referrerPolicy="no-referrer"
                  className="h-44 w-full object-cover"
                />
                <div className="flex items-center justify-between gap-3 border-t border-zinc-200/80 bg-white px-3.5 py-2 text-xs text-zinc-500">
                  <span>
                    {uploadedPhotoSizeKB
                      ? `Uploaded photo · ${uploadedPhotoSizeKB} KB`
                      : 'Photo ready'}
                  </span>
                  <div className="flex items-center gap-3">
                    <button
                      type="button"
                      disabled={compressing}
                      onClick={() => fileInputRef.current?.click()}
                      className="font-medium text-zinc-700 hover:text-zinc-900"
                    >
                      Replace
                    </button>
                    <button
                      type="button"
                      onClick={handleClearPhoto}
                      className="text-zinc-500 hover:text-red-700"
                    >
                      Remove
                    </button>
                  </div>
                </div>
              </div>
            ) : (
              <button
                type="button"
                disabled={compressing}
                onClick={() => fileInputRef.current?.click()}
                className="mt-2 flex min-h-12 w-full items-center justify-center gap-2 rounded-xl border border-dashed border-zinc-300 bg-[#FBFBFB] px-4 py-3 text-sm text-zinc-600 transition-colors hover:border-zinc-400 hover:text-zinc-900 disabled:opacity-60"
              >
                <ImagePlus className="h-4 w-4 stroke-[1.75]" aria-hidden="true" />
                <span>
                  {compressing ? 'Optimizing photo...' : 'Upload photo from device'}
                </span>
              </button>
            )}

            {showUrlInput && (
              <div className="mt-2.5">
                <label htmlFor="drop-image-url" className="sr-only">
                  Photo URL (https://)
                </label>
                <input
                  id="drop-image-url"
                  type="url"
                  maxLength={MAX_IMAGE_URL_LENGTH}
                  value={imageUrl}
                  onChange={(e) => {
                    setImageUrl(e.target.value);
                    if (e.target.value.trim()) {
                      setUploadedPhotoDataUrl(null);
                      setUploadedPhotoSizeKB(null);
                    }
                    if (error) setError(null);
                  }}
                  placeholder="https://example.com/book-cover.jpg"
                  className="min-h-10 w-full rounded-lg border border-zinc-300 bg-white px-3.5 text-sm text-zinc-900 placeholder:text-zinc-400 focus:border-zinc-900 focus:outline-none"
                />
              </div>
            )}
          </div>

          {error && (
            <p role="alert" className="text-sm text-red-700">
              {error}
            </p>
          )}

          <div className="flex flex-wrap items-center justify-end gap-2.5 border-t border-zinc-100 pt-5">
            <button
              type="button"
              disabled={Boolean(submitting)}
              onClick={onClose}
              className="min-h-10 rounded-lg px-4 py-2 text-sm text-zinc-600 transition-colors hover:text-zinc-900 whitespace-nowrap"
            >
              Cancel
            </button>

            {!isEditingDrop && onSaveDraft && (
              <button
                type="button"
                disabled={Boolean(submitting) || compressing}
                onClick={() => void runAction('draft')}
                className={`min-h-10 rounded-lg px-4 py-2 text-sm font-medium transition-colors disabled:opacity-60 whitespace-nowrap focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-zinc-900 ${
                  isEditingDraft || defaultSaveAsDraft
                    ? 'bg-zinc-900 text-white hover:bg-zinc-800'
                    : 'border border-zinc-300 bg-white text-zinc-800 hover:border-zinc-400 hover:text-zinc-900'
                }`}
              >
                {submitting === 'draft'
                  ? 'Saving draft...'
                  : isEditingDraft
                    ? 'Save Draft'
                    : 'Save as Draft'}
              </button>
            )}

            <button
              type="button"
              disabled={Boolean(submitting) || compressing}
              onClick={() => void runAction('live')}
              className={`min-h-10 rounded-lg px-5 py-2 text-sm font-medium transition-colors disabled:opacity-60 whitespace-nowrap focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-zinc-900 ${
                !isEditingDrop && (isEditingDraft || defaultSaveAsDraft)
                  ? 'border border-zinc-300 bg-white text-zinc-800 hover:border-zinc-400 hover:text-zinc-900'
                  : 'bg-zinc-900 text-white hover:bg-zinc-800'
              }`}
            >
              {submitting === 'live'
                ? isEditingDrop
                  ? 'Saving...'
                  : 'Posting...'
                : isEditingDrop
                  ? 'Save Changes'
                  : isEditingDraft
                    ? 'Drop Live Now'
                    : 'Post Live Book'}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}
