import { useEffect, useMemo, useState } from 'react';
import { ChevronRight, Lock, Mail, Search, X } from 'lucide-react';
import {
  isDirectMessageThreadUnread,
  type DirectMessageThreadItem,
} from '../shared/dropEngine';
import { formatTime } from '../utils/ephemeralCache';
import { ModalListSkeleton } from './LoadingSkeletons';

interface AdminInboxModalProps {
  open: boolean;
  threads: DirectMessageThreadItem[];
  loading: boolean;
  unreadCount: number;
  onSelectThread: (thread: DirectMessageThreadItem) => void;
  onClose: () => void;
}

function formatThreadTimestamp(ms: number): string {
  const now = new Date();
  const date = new Date(ms);
  const sameDay =
    now.getFullYear() === date.getFullYear() &&
    now.getMonth() === date.getMonth() &&
    now.getDate() === date.getDate();
  if (sameDay) {
    return formatTime(ms);
  }
  try {
    return new Intl.DateTimeFormat(undefined, {
      month: 'short',
      day: 'numeric',
    }).format(date);
  } catch {
    return formatTime(ms);
  }
}

export function AdminInboxModal({
  open,
  threads,
  loading,
  unreadCount,
  onSelectThread,
  onClose,
}: AdminInboxModalProps) {
  const [filter, setFilter] = useState<'all' | 'unread'>('all');
  const [searchQuery, setSearchQuery] = useState('');

  useEffect(() => {
    if (!open) return;
    setSearchQuery('');
    if (unreadCount === 0 && filter === 'unread') {
      setFilter('all');
    }
  }, [filter, open, unreadCount]);

  useEffect(() => {
    if (!open) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [open, onClose]);

  const filteredThreads = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return threads.filter((thread) => {
      if (filter === 'unread' && !isDirectMessageThreadUnread(thread)) {
        return false;
      }
      if (!q) return true;
      return (
        thread.customerName.toLowerCase().includes(q) ||
        thread.lastMessageText.toLowerCase().includes(q)
      );
    });
  }, [filter, searchQuery, threads]);

  if (!open) return null;

  return (
    <div
      className="animate-aire-backdrop fixed inset-0 z-50 flex items-end sm:items-center justify-center bg-zinc-950/35 p-0 sm:p-4 backdrop-blur-[2px]"
      onClick={onClose}
    >
      <div
        role="dialog"
        aria-modal="true"
        aria-labelledby="admin-inbox-title"
        data-testid="admin-inbox-modal"
        className="animate-aire-sheet flex max-h-[88vh] w-full sm:max-w-lg flex-col overflow-hidden rounded-t-2xl sm:rounded-2xl border border-zinc-200/90 bg-white shadow-2xl shadow-zinc-950/15"
        onClick={(e) => e.stopPropagation()}
      >
        {/* Header */}
        <div className="border-b border-zinc-200/80 px-5 py-4 sm:px-6">
          <div className="flex items-start justify-between gap-3">
            <div>
              <h2
                id="admin-inbox-title"
                className="font-display text-xl font-medium text-zinc-900"
              >
                Private Inbox
              </h2>
              <p className="mt-0.5 flex items-center gap-1.5 text-xs text-zinc-500">
                <Lock className="h-3 w-3" aria-hidden="true" />
                <span>
                  {unreadCount > 0
                    ? `${unreadCount} unread customer ${unreadCount === 1 ? 'conversation' : 'conversations'}`
                    : 'All private buyer conversations'}
                </span>
              </p>
            </div>
            <button
              type="button"
              onClick={onClose}
              aria-label="Close private inbox"
              className="flex h-8 w-8 items-center justify-center rounded-lg text-zinc-400 transition-colors hover:bg-zinc-100 hover:text-zinc-900"
            >
              <X className="h-4 w-4" aria-hidden="true" />
            </button>
          </div>

          {/* Search & filter row */}
          <div className="mt-3.5 flex flex-wrap items-center justify-between gap-3">
            <div className="flex items-center gap-5">
              <button
                type="button"
                onClick={() => setFilter('all')}
                className={`border-b-2 pb-1.5 text-xs font-medium transition-colors ${
                  filter === 'all'
                    ? 'border-zinc-900 text-zinc-900'
                    : 'border-transparent text-zinc-500 hover:text-zinc-800'
                }`}
              >
                All{' '}
                <span className="ml-1 font-mono text-[11px] tabular-nums text-zinc-400">
                  {threads.length}
                </span>
              </button>
              <button
                type="button"
                onClick={() => setFilter('unread')}
                className={`border-b-2 pb-1.5 text-xs font-medium transition-colors ${
                  filter === 'unread'
                    ? 'border-zinc-900 text-zinc-900'
                    : 'border-transparent text-zinc-500 hover:text-zinc-800'
                }`}
              >
                Unread{' '}
                <span
                  className={`ml-1 font-mono text-[11px] tabular-nums ${
                    unreadCount > 0 ? 'font-semibold text-[#15803D]' : 'text-zinc-400'
                  }`}
                >
                  {unreadCount}
                </span>
              </button>
            </div>

            <div className="relative flex-1 min-w-[160px] max-w-[230px]">
              <Search
                className="pointer-events-none absolute left-2.5 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-zinc-400"
                aria-hidden="true"
              />
              <label htmlFor="admin-inbox-search" className="sr-only">
                Search private conversations
              </label>
              <input
                id="admin-inbox-search"
                type="search"
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                placeholder="Search customer..."
                className="h-8 w-full rounded-lg border border-zinc-200/90 bg-[#FAF9F7] pl-8 pr-2.5 text-xs text-zinc-900 placeholder:text-zinc-400 focus:border-zinc-900 focus:bg-white focus:outline-none"
              />
            </div>
          </div>
        </div>

        {/* Thread list */}
        <div className="flex-1 overflow-y-auto divide-y divide-zinc-200/75">
          {loading ? (
            <div className="px-5 py-3 sm:px-6">
              <ModalListSkeleton rows={4} />
            </div>
          ) : filteredThreads.length === 0 ? (
            <div className="px-6 py-12 text-center">
              <Mail className="mx-auto h-5 w-5 text-zinc-400" aria-hidden="true" />
              <p className="mt-2.5 text-sm font-medium text-zinc-800">
                {filter === 'unread'
                  ? 'No unread messages'
                  : searchQuery.trim()
                    ? 'No matching conversations'
                    : 'No private messages yet'}
              </p>
              <p className="mt-1 text-xs text-zinc-500">
                {filter === 'unread'
                  ? 'You are all caught up with customer replies.'
                  : 'Messages sent by buyers or started from a customer profile will appear here.'}
              </p>
            </div>
          ) : (
            filteredThreads.map((thread) => {
              const unread = isDirectMessageThreadUnread(thread);
              return (
                <button
                  key={thread.customerId}
                  type="button"
                  onClick={() => onSelectThread(thread)}
                  className={`flex w-full items-center justify-between gap-3 px-5 py-3.5 sm:px-6 text-left transition-colors ${
                    unread
                      ? 'bg-[#F4FBF6] hover:bg-[#EAF7EE]'
                      : 'bg-white hover:bg-[#FAF9F7]'
                  }`}
                >
                  <div className="min-w-0 flex-1">
                    <div className="flex items-center gap-2">
                      {unread && (
                        <span
                          aria-label="Unread"
                          className="h-2 w-2 shrink-0 rounded-full bg-[#15803D]"
                        />
                      )}
                      <span
                        className={`truncate text-sm ${
                          unread
                            ? 'font-semibold text-zinc-950'
                            : 'font-medium text-zinc-900'
                        }`}
                      >
                        {thread.customerName}
                      </span>
                      <span className="ml-auto shrink-0 font-mono text-[11px] tabular-nums text-zinc-400">
                        {formatThreadTimestamp(thread.lastMessageAt)}
                      </span>
                    </div>
                    <p
                      className={`mt-1 truncate text-xs ${
                        unread ? 'font-medium text-zinc-800' : 'text-zinc-500'
                      }`}
                    >
                      {thread.lastSenderRole === 'admin' ? 'You: ' : ''}
                      {thread.lastMessageText}
                    </p>
                  </div>
                  <ChevronRight
                    className="h-4 w-4 shrink-0 text-zinc-300"
                    aria-hidden="true"
                  />
                </button>
              );
            })
          )}
        </div>
      </div>
    </div>
  );
}
