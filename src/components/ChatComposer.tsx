import { useState, type FormEvent } from 'react';
import { ArrowUp } from 'lucide-react';
import { MAX_MESSAGE_LENGTH } from '../shared/dropEngine';

interface ChatComposerProps {
  placeholder: string;
  disabled?: boolean;
  isSignedIn: boolean;
  onRequireSignIn: () => void;
  onSendMessage: (
    text: string
  ) => Promise<{ ok: true } | { ok: false; error: string }>;
}

export function ChatComposer({
  placeholder,
  disabled = false,
  isSignedIn,
  onRequireSignIn,
  onSendMessage,
}: ChatComposerProps) {
  const [text, setText] = useState('');
  const [error, setError] = useState<string | null>(null);
  const [sending, setSending] = useState(false);

  const handleSubmit = async (e: FormEvent) => {
    e.preventDefault();
    if (!isSignedIn) {
      onRequireSignIn();
      return;
    }
    if (sending || disabled) return;

    setSending(true);
    try {
      const res = await onSendMessage(text);
      if (!res.ok) {
        setError(res.error);
        return;
      }
      setText('');
      setError(null);
    } finally {
      setSending(false);
    }
  };

  if (!isSignedIn) {
    return (
      <div className="sticky bottom-0 z-20 rounded-b-2xl border-t border-zinc-300/75 bg-[#E3DFD7]/95 px-3 py-2 sm:px-5 sm:py-3.5 backdrop-blur-sm">
        <div className="flex items-center justify-between gap-3 rounded-xl border border-zinc-200/90 bg-white px-3 py-1 sm:px-3.5 sm:py-1.5 shadow-[0_1px_2px_rgba(24,24,27,0.04)]">
          <span className="truncate text-xs sm:text-sm text-zinc-500">
            Sign in with Google to chat or claim books
          </span>
          <button
            type="button"
            onClick={onRequireSignIn}
            className="min-h-8 sm:min-h-9 rounded-lg bg-zinc-900 px-3.5 sm:px-4 py-1 sm:py-1.5 text-xs font-medium text-white transition-[background-color,transform] duration-150 hover:bg-zinc-800 active:scale-[0.97] whitespace-nowrap shrink-0 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-zinc-900"
          >
            Sign In
          </button>
        </div>
      </div>
    );
  }

  return (
    <div className="sticky bottom-0 z-20 rounded-b-2xl border-t border-zinc-300/75 bg-[#E3DFD7]/95 px-3 py-2 sm:px-5 sm:py-3.5 backdrop-blur-sm">
      <form onSubmit={handleSubmit} noValidate className="flex items-center gap-2.5">
        <label htmlFor="live-chat-input" className="sr-only">
          Chat message
        </label>
        <input
          id="live-chat-input"
          type="text"
          value={text}
          disabled={disabled || sending}
          maxLength={MAX_MESSAGE_LENGTH}
          onChange={(e) => {
            setText(e.target.value);
            if (error) setError(null);
          }}
          placeholder={placeholder}
          className="min-h-9 sm:min-h-11 flex-1 rounded-xl border border-zinc-200/90 bg-white px-3.5 sm:px-4 text-sm text-zinc-900 placeholder:text-zinc-400 transition-colors focus:border-zinc-900 focus:outline-none disabled:opacity-60"
        />
        <button
          type="submit"
          disabled={disabled || sending}
          aria-label="Send message"
          className="inline-flex min-h-9 sm:min-h-11 items-center gap-1.5 rounded-xl bg-zinc-900 px-3.5 sm:px-4 py-1.5 sm:py-2 text-sm font-medium text-white transition-[background-color,transform] duration-150 hover:bg-zinc-800 active:scale-[0.97] disabled:opacity-60 whitespace-nowrap shrink-0 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-zinc-900"
        >
          <span>{sending ? 'Sending...' : 'Send'}</span>
          <ArrowUp className="h-3.5 w-3.5" aria-hidden="true" />
        </button>
      </form>
      {error && (
        <p role="alert" className="mt-2 text-xs text-red-700">
          {error}
        </p>
      )}
    </div>
  );
}
