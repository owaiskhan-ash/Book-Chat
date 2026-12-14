import { useEffect, useRef, useState, type FormEvent } from 'react';
import { ArrowUp, Lock, X } from 'lucide-react';
import {
  MAX_MESSAGE_LENGTH,
  type DirectMessageItem,
} from '../shared/dropEngine';
import { formatTime } from '../utils/ephemeralCache';
import { MessagesThreadSkeleton } from './LoadingSkeletons';

interface BuyerMessagesModalProps {
  open: boolean;
  messages: DirectMessageItem[];
  loading: boolean;
  sending: boolean;
  onMarkAsRead: () => void;
  onSendMessage: (
    text: string
  ) => Promise<{ ok: true } | { ok: false; error: string }>;
  onClose: () => void;
}

export function BuyerMessagesModal({
  open,
  messages,
  loading,
  sending,
  onMarkAsRead,
  onSendMessage,
  onClose,
}: BuyerMessagesModalProps) {
  const [draftText, setDraftText] = useState('');
  const [error, setError] = useState<string | null>(null);
  const endRef = useRef<HTMLDivElement | null>(null);

  useEffect(() => {
    if (!open) return;
    onMarkAsRead();
  }, [open, messages.length, onMarkAsRead]);

  useEffect(() => {
    if (!open) return;
    endRef.current?.scrollIntoView({ behavior: 'smooth', block: 'end' });
  }, [open, messages.length]);

  useEffect(() => {
    if (!open) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [open, onClose]);

  if (!open) return null;

  const handleSubmit = async (e: FormEvent) => {
    e.preventDefault();
    if (sending) return;
    const res = await onSendMessage(draftText);
    if (!res.ok) {
      setError(res.error);
      return;
    }
    setDraftText('');
    setError(null);
  };

  return (
    <div
      className="animate-aire-backdrop fixed inset-0 z-50 flex items-end sm:items-center justify-center bg-zinc-950/35 p-0 sm:p-4 backdrop-blur-[2px]"
      onClick={onClose}
    >
      <div
        role="dialog"
        aria-modal="true"
        aria-labelledby="buyer-messages-title"
        data-testid="buyer-messages-modal"
        className="animate-aire-sheet flex max-h-[85vh] w-full sm:max-w-md flex-col overflow-hidden rounded-t-2xl sm:rounded-2xl border border-zinc-200/90 bg-white shadow-2xl shadow-zinc-950/15"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="flex items-start justify-between gap-3 border-b border-zinc-200/80 px-5 py-4">
          <div>
            <h2
              id="buyer-messages-title"
              className="font-display text-lg font-medium text-zinc-900"
            >
              Private Messages
            </h2>
            <p className="mt-0.5 flex items-center gap-1 text-xs text-zinc-500">
              <Lock className="h-3 w-3" aria-hidden="true" />
              <span>Direct chat with Book Store host</span>
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close private messages"
            className="flex h-8 w-8 items-center justify-center rounded-lg text-zinc-400 transition-colors hover:bg-zinc-100 hover:text-zinc-900"
          >
            <X className="h-4 w-4" aria-hidden="true" />
          </button>
        </div>

        <div className="flex-1 overflow-y-auto bg-[#EAE7E1] px-4 py-4 space-y-3.5">
          {loading ? (
            <MessagesThreadSkeleton />
          ) : messages.length === 0 ? (
            <div className="rounded-xl border border-zinc-300/70 bg-white/85 px-4 py-6 text-center">
              <p className="text-sm font-medium text-zinc-800">
                No private messages yet
              </p>
              <p className="mt-1 text-xs text-zinc-500">
                Ask the host privately about shipping, bundles, or book requests.
              </p>
            </div>
          ) : (
            messages.map((msg) => {
              const isMine = msg.senderRole === 'buyer';
              return (
                <div
                  key={msg.id}
                  className={`flex flex-col ${isMine ? 'items-end' : 'items-start'}`}
                >
                  <div className="mb-1 flex items-center gap-1.5 px-1 text-[11px] text-zinc-600">
                    <span className="font-medium text-zinc-800">
                      {isMine ? 'You' : `${msg.senderName} · Host`}
                    </span>
                    <span aria-hidden="true">·</span>
                    <span className="tabular-nums text-zinc-500">
                      {formatTime(msg.createdAt)}
                    </span>
                  </div>
                  <p
                    className={`w-fit max-w-[85%] rounded-2xl border px-3.5 py-2 text-sm leading-relaxed text-zinc-800 break-words ${
                      isMine
                        ? 'rounded-tr-sm border-emerald-300/80 border-r-[3px] border-r-emerald-600/80 bg-gradient-to-br from-[#FAFFFC] via-[#F2FBF5] to-[#E8F6ED] shadow-[0_2px_10px_-3px_rgba(21,128,61,0.13)]'
                        : 'rounded-tl-sm border-amber-300/85 border-l-[3px] border-l-amber-500/90 bg-gradient-to-br from-[#FFFDF8] via-[#FFF9EA] to-[#FDF1D6] shadow-[0_2px_10px_-3px_rgba(180,83,9,0.16)]'
                    }`}
                  >
                    {msg.text}
                  </p>
                </div>
              );
            })
          )}
          <div ref={endRef} />
        </div>

        <form
          onSubmit={handleSubmit}
          className="border-t border-zinc-300/75 bg-[#E3DFD7] px-4 py-3"
        >
          <div className="flex items-center gap-2">
            <label htmlFor="buyer-private-msg-input" className="sr-only">
              Private message to host
            </label>
            <input
              id="buyer-private-msg-input"
              type="text"
              value={draftText}
              maxLength={MAX_MESSAGE_LENGTH}
              disabled={sending}
              onChange={(e) => {
                setDraftText(e.target.value);
                if (error) setError(null);
              }}
              placeholder="Write a private message to host..."
              className="min-h-10 flex-1 rounded-xl border border-zinc-200/90 bg-white px-3.5 text-sm text-zinc-900 placeholder:text-zinc-400 focus:border-zinc-900 focus:outline-none disabled:opacity-60"
            />
            <button
              type="submit"
              disabled={sending || !draftText.trim()}
              className="inline-flex min-h-10 items-center gap-1 rounded-xl bg-zinc-900 px-3.5 py-2 text-xs font-medium text-white transition-[background-color,transform] duration-150 hover:bg-zinc-800 active:scale-[0.97] disabled:opacity-50 whitespace-nowrap"
            >
              <span>{sending ? 'Sending...' : 'Send'}</span>
              <ArrowUp className="h-3.5 w-3.5" aria-hidden="true" />
            </button>
          </div>
          {error && (
            <p role="alert" className="mt-1.5 text-xs text-red-700">
              {error}
            </p>
          )}
        </form>
      </div>
    </div>
  );
}
