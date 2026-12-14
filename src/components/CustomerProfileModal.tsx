import { useEffect, useRef, useState, type FormEvent } from 'react';
import {
  ArrowUp,
  BookOpen,
  ExternalLink,
  Lock,
  MapPin,
  MessageCircle,
  Phone,
  ShoppingBag,
  X,
} from 'lucide-react';
import {
  formatPrice,
  getHoldStatus,
  MAX_MESSAGE_LENGTH,
  resolveFulfillmentStatus,
  validateWhatsAppNumber,
  type ChatMessageItem,
  type CustomerHistorySummary,
  type DeliveryDetailsItem,
  type DirectMessageItem,
} from '../shared/dropEngine';
import type { SelectedCustomer } from '../hooks/useCustomerMessaging';
import { formatTime } from '../utils/ephemeralCache';

interface CustomerProfileModalProps {
  customer: SelectedCustomer | null;
  historyLoading: boolean;
  historyError: string | null;
  summary: CustomerHistorySummary;
  customerWhatsapp: string;
  latestDelivery: DeliveryDetailsItem | null;
  roomChatMessages: ChatMessageItem[];
  directMessages: DirectMessageItem[];
  messagesLoading: boolean;
  sendingMessage: boolean;
  deletingMessageId: string | null;
  nowMs: number;
  onSendPrivateMessage: (
    text: string
  ) => Promise<{ ok: true } | { ok: false; error: string }>;
  onDeletePrivateMessage: (messageId: string) => Promise<void>;
  onOpenMessagesTab?: (customerId: string) => void;
  onClose: () => void;
}

function formatPurchaseDate(ms: number): string {
  try {
    return new Intl.DateTimeFormat(undefined, {
      month: 'short',
      day: 'numeric',
      hour: 'numeric',
      minute: '2-digit',
    }).format(new Date(ms));
  } catch {
    return formatTime(ms);
  }
}

export function CustomerProfileModal({
  customer,
  historyLoading,
  historyError,
  summary,
  customerWhatsapp,
  latestDelivery,
  roomChatMessages,
  directMessages,
  messagesLoading,
  sendingMessage,
  deletingMessageId,
  nowMs,
  onSendPrivateMessage,
  onDeletePrivateMessage,
  onOpenMessagesTab,
  onClose,
}: CustomerProfileModalProps) {
  const [activeTab, setActiveTab] = useState<'history' | 'messages'>('history');
  const [draftText, setDraftText] = useState('');
  const [sendError, setSendError] = useState<string | null>(null);
  const messagesEndRef = useRef<HTMLDivElement | null>(null);

  useEffect(() => {
    if (!customer) return;
    setActiveTab(customer.initialTab ?? 'history');
    setDraftText('');
    setSendError(null);
  }, [customer]);

  useEffect(() => {
    if (!customer) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [customer, onClose]);

  useEffect(() => {
    if (customer && activeTab === 'messages') {
      messagesEndRef.current?.scrollIntoView({ behavior: 'smooth', block: 'end' });
      onOpenMessagesTab?.(customer.userId);
    }
  }, [activeTab, customer, directMessages.length, onOpenMessagesTab]);

  if (!customer) return null;

  const totalSpentText = summary.totalsByCurrency
    .map((t) => t.formatted)
    .join(' + ');

  const whatsappCheck = validateWhatsAppNumber(customerWhatsapp, {
    allowEmpty: true,
  });
  const whatsAppDirectUrl =
    whatsappCheck.valid && whatsappCheck.digits.length >= 7
      ? `https://wa.me/${whatsappCheck.digits}?text=${encodeURIComponent(
          `Hi ${customer.displayName}, messaging you from Book Store for tiny reader!`
        )}`
      : '';

  const customerRoomChats = roomChatMessages.filter(
    (m) => m.authorId === customer.userId
  );

  const handleSend = async (e: FormEvent) => {
    e.preventDefault();
    if (sendingMessage) return;
    const res = await onSendPrivateMessage(draftText);
    if (!res.ok) {
      setSendError(res.error);
      return;
    }
    setDraftText('');
    setSendError(null);
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-end sm:items-center justify-center bg-zinc-950/35 p-0 sm:p-4 backdrop-blur-[2px]"
      onClick={onClose}
    >
      <div
        role="dialog"
        aria-modal="true"
        aria-labelledby="customer-profile-title"
        data-testid="customer-profile-modal"
        className="flex max-h-[90vh] w-full sm:max-w-lg flex-col overflow-hidden rounded-t-2xl sm:rounded-2xl border border-zinc-200/90 bg-white shadow-2xl shadow-zinc-950/15"
        onClick={(e) => e.stopPropagation()}
      >
        {/* Header */}
        <div className="border-b border-zinc-200/80 px-5 py-4 sm:px-6">
          <div className="flex items-start justify-between gap-3">
            <div className="min-w-0">
              <p className="text-[11px] font-medium text-zinc-500">
                Customer profile
              </p>
              <h2
                id="customer-profile-title"
                className="mt-0.5 truncate font-display text-xl font-medium text-zinc-900"
              >
                {customer.displayName}
              </h2>
              <p className="mt-1 text-xs text-zinc-500 tabular-nums">
                {historyLoading
                  ? 'Loading purchase history across rooms...'
                  : `${summary.totalBooks} ${
                      summary.totalBooks === 1 ? 'book' : 'books'
                    } claimed · ${summary.confirmedBooks} confirmed${
                      totalSpentText ? ` · ${totalSpentText}` : ''
                    }`}
              </p>
            </div>

            <div className="flex items-center gap-2 shrink-0">
              {whatsAppDirectUrl && (
                <a
                  href={whatsAppDirectUrl}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="inline-flex min-h-8 items-center gap-1.5 rounded-lg bg-[#15803D] px-2.5 py-1 text-xs font-medium text-white transition-colors hover:bg-emerald-800 whitespace-nowrap"
                >
                  <MessageCircle className="h-3.5 w-3.5" aria-hidden="true" />
                  <span>WhatsApp</span>
                  <ExternalLink className="h-3 w-3 opacity-80" aria-hidden="true" />
                </a>
              )}
              <button
                type="button"
                onClick={onClose}
                aria-label="Close customer profile"
                className="flex h-8 w-8 items-center justify-center rounded-lg text-zinc-400 transition-colors hover:bg-zinc-100 hover:text-zinc-900"
              >
                <X className="h-4 w-4" aria-hidden="true" />
              </button>
            </div>
          </div>

          {/* Saved Contact / Address snapshot when available */}
          {(customerWhatsapp || latestDelivery?.shippingAddress) && (
            <div className="mt-3 flex flex-wrap items-center gap-x-4 gap-y-1.5 rounded-xl border border-zinc-200/80 bg-[#FAF9F7] px-3 py-2 text-xs text-zinc-600">
              {customerWhatsapp && (
                <span className="inline-flex items-center gap-1.5 font-mono text-[11px] text-zinc-800">
                  <Phone className="h-3 w-3 text-zinc-400" aria-hidden="true" />
                  {customerWhatsapp}
                </span>
              )}
              {latestDelivery?.shippingAddress && (
                <span className="inline-flex min-w-0 items-center gap-1.5 text-[11px] text-zinc-600">
                  <MapPin className="h-3 w-3 shrink-0 text-zinc-400" aria-hidden="true" />
                  <span className="truncate">{latestDelivery.shippingAddress}</span>
                </span>
              )}
            </div>
          )}

          {/* Hairline underline tabs */}
          <div className="mt-4 -mb-4 flex items-center gap-6">
            <button
              type="button"
              onClick={() => setActiveTab('history')}
              className={`inline-flex items-center gap-1.5 border-b-2 pb-2.5 text-xs font-medium transition-colors ${
                activeTab === 'history'
                  ? 'border-zinc-900 text-zinc-900'
                  : 'border-transparent text-zinc-500 hover:text-zinc-800'
              }`}
            >
              <ShoppingBag className="h-3.5 w-3.5" aria-hidden="true" />
              <span>Purchase History</span>
              <span className="font-mono text-[11px] tabular-nums text-zinc-400">
                {summary.totalBooks}
              </span>
            </button>

            <button
              type="button"
              onClick={() => setActiveTab('messages')}
              className={`inline-flex items-center gap-1.5 border-b-2 pb-2.5 text-xs font-medium transition-colors ${
                activeTab === 'messages'
                  ? 'border-zinc-900 text-zinc-900'
                  : 'border-transparent text-zinc-500 hover:text-zinc-800'
              }`}
            >
              <Lock className="h-3.5 w-3.5" aria-hidden="true" />
              <span>Private Message</span>
              <span className="font-mono text-[11px] tabular-nums text-zinc-400">
                {directMessages.length}
              </span>
            </button>
          </div>
        </div>

        {/* Body */}
        {activeTab === 'history' ? (
          <div className="flex-1 overflow-y-auto px-5 py-4 sm:px-6 space-y-5">
            {historyError && (
              <p className="rounded-lg border border-red-200 bg-red-50 px-3 py-2 text-xs text-red-700">
                {historyError}
              </p>
            )}

            {historyLoading ? (
              <p className="py-10 text-center text-sm text-zinc-400">
                Loading purchases across 12 PM &amp; 10 PM rooms...
              </p>
            ) : summary.purchases.length === 0 ? (
              <div className="rounded-xl border border-zinc-200/80 bg-[#FAF9F7] px-4 py-8 text-center">
                <BookOpen className="mx-auto h-5 w-5 text-zinc-400" aria-hidden="true" />
                <p className="mt-2 text-sm font-medium text-zinc-800">
                  No previous purchases yet
                </p>
                <p className="mt-1 text-xs text-zinc-500">
                  Books claimed or assigned to {customer.displayName} will appear here automatically.
                </p>
              </div>
            ) : (
              <div className="space-y-2.5">
                {summary.purchases.map((record) => {
                  const hold = getHoldStatus(record.drop, nowMs);
                  const fulfillment = resolveFulfillmentStatus(record.drop);
                  const ts = record.drop.claimedAt ?? record.drop.createdAt;
                  return (
                    <div
                      key={`${record.roomId}-${record.drop.id}`}
                      className="rounded-xl border border-zinc-200/90 bg-white px-4 py-3"
                    >
                      <div className="flex items-start justify-between gap-3">
                        <div className="min-w-0">
                          <p className="truncate font-display text-sm font-medium text-zinc-900">
                            {record.drop.title}
                          </p>
                          <div className="mt-0.5 flex flex-wrap items-center gap-x-1.5 gap-y-0.5 text-[11px] text-zinc-500">
                            <span>{record.roomName}</span>
                            {record.drop.ageGroup && (
                              <>
                                <span aria-hidden="true">·</span>
                                <span>{record.drop.ageGroup}</span>
                              </>
                            )}
                            {record.drop.claimCode && (
                              <>
                                <span aria-hidden="true">·</span>
                                <span className="font-mono text-zinc-700">
                                  Ref {record.drop.claimCode}
                                </span>
                              </>
                            )}
                            <span aria-hidden="true">·</span>
                            <span className="tabular-nums">
                              {formatPurchaseDate(ts)}
                            </span>
                          </div>
                        </div>

                        <div className="text-right shrink-0">
                          <p className="font-mono text-sm font-medium tabular-nums text-zinc-900">
                            {formatPrice(record.drop.price, record.drop.currency)}
                          </p>
                          <p
                            className={`mt-0.5 text-[11px] font-medium ${
                              fulfillment === 'shipped'
                                ? 'text-zinc-900'
                                : fulfillment === 'packed'
                                  ? 'text-sky-700'
                                  : hold.state === 'confirmed'
                                    ? 'text-[#15803D]'
                                    : hold.state === 'expired'
                                      ? 'text-amber-700'
                                      : 'text-zinc-600'
                            }`}
                          >
                            {fulfillment === 'shipped'
                              ? 'Shipped'
                              : fulfillment === 'packed'
                                ? 'Packed'
                                : hold.state === 'confirmed'
                                  ? 'Paid'
                                  : hold.state === 'expired'
                                    ? 'Hold expired'
                                    : hold.state === 'active'
                                      ? `${hold.formatted} hold`
                                      : 'Reserved'}
                          </p>
                        </div>
                      </div>

                      {record.drop.trackingCode && (
                        <p className="mt-1.5 font-mono text-[11px] text-zinc-600">
                          Tracking:{' '}
                          {[record.drop.courierName, record.drop.trackingCode]
                            .filter(Boolean)
                            .join(' ')}
                        </p>
                      )}

                      {record.delivery &&
                        (record.delivery.shippingAddress ||
                          record.delivery.deliveryNote) && (
                          <div className="mt-2 border-t border-zinc-100 pt-2 text-[11px] text-zinc-500 space-y-0.5">
                            {record.delivery.shippingAddress && (
                              <p>Address: {record.delivery.shippingAddress}</p>
                            )}
                            {record.delivery.deliveryNote && (
                              <p>Note: {record.delivery.deliveryNote}</p>
                            )}
                          </div>
                        )}
                    </div>
                  );
                })}
              </div>
            )}

            {/* Recent chat history in current room */}
            {customerRoomChats.length > 0 && (
              <div className="border-t border-zinc-200/80 pt-4">
                <p className="text-xs font-medium text-zinc-700">
                  Recent chat in this room ({customerRoomChats.length})
                </p>
                <div className="mt-2 space-y-1.5">
                  {customerRoomChats.slice(-5).map((msg) => (
                    <div
                      key={msg.id}
                      className="flex items-baseline justify-between gap-3 rounded-lg bg-[#FAF9F7] px-3 py-2 text-xs text-zinc-700"
                    >
                      <span className="break-words">{msg.text}</span>
                      <span className="shrink-0 font-mono text-[10px] tabular-nums text-zinc-400">
                        {formatTime(msg.createdAt)}
                      </span>
                    </div>
                  ))}
                </div>
              </div>
            )}
          </div>
        ) : (
          /* Private 1-on-1 Message Thread */
          <div className="flex flex-1 flex-col overflow-hidden bg-[#EAE7E1]">
            <div className="flex-1 overflow-y-auto px-4 py-4 space-y-3.5">
              <div className="flex items-center justify-center gap-1.5 text-[11px] text-zinc-600">
                <Lock className="h-3 w-3" aria-hidden="true" />
                <span>Private chat visible only to you and {customer.displayName}</span>
              </div>

              {messagesLoading ? (
                <p className="py-8 text-center text-xs text-zinc-500">
                  Loading private messages...
                </p>
              ) : directMessages.length === 0 ? (
                <div className="rounded-xl border border-zinc-300/70 bg-white/80 px-4 py-6 text-center">
                  <p className="text-sm font-medium text-zinc-800">
                    Start a private conversation
                  </p>
                  <p className="mt-1 text-xs text-zinc-500">
                    Send payment links, shipping updates, or bundle offers directly to {customer.displayName}.
                  </p>
                </div>
              ) : (
                directMessages.map((msg) => {
                  const isFromAdmin = msg.senderRole === 'admin';
                  return (
                    <div
                      key={msg.id}
                      className={`group flex flex-col ${
                        isFromAdmin ? 'items-end' : 'items-start'
                      }`}
                    >
                      <div className="mb-1 flex items-center gap-2 px-1 text-[11px] text-zinc-600">
                        <span className="font-medium text-zinc-800">
                          {isFromAdmin ? 'You (Host)' : msg.senderName}
                        </span>
                        <span aria-hidden="true">·</span>
                        <span className="tabular-nums text-zinc-500">
                          {formatTime(msg.createdAt)}
                        </span>
                        <button
                          type="button"
                          disabled={deletingMessageId === msg.id}
                          onClick={() => void onDeletePrivateMessage(msg.id)}
                          className="text-[11px] text-zinc-400 hover:text-red-700 sm:opacity-0 sm:group-hover:opacity-100"
                        >
                          {deletingMessageId === msg.id ? '...' : 'Delete'}
                        </button>
                      </div>
                      <p
                        className={`w-fit max-w-[85%] rounded-2xl border px-3.5 py-2 text-sm leading-relaxed text-zinc-800 break-words ${
                          isFromAdmin
                            ? 'rounded-tr-sm border-amber-300/85 border-r-[3px] border-r-amber-500/90 bg-gradient-to-br from-[#FFFDF8] via-[#FFF9EA] to-[#FDF1D6] shadow-[0_2px_10px_-3px_rgba(180,83,9,0.16)]'
                            : 'rounded-tl-sm border-zinc-200/95 border-l-[3px] border-l-zinc-400/75 bg-white shadow-[0_2px_10px_-3px_rgba(24,24,27,0.10)]'
                        }`}
                      >
                        {msg.text}
                      </p>
                    </div>
                  );
                })
              )}
              <div ref={messagesEndRef} />
            </div>

            {/* Composer */}
            <form
              onSubmit={handleSend}
              className="border-t border-zinc-300/75 bg-[#E3DFD7] px-4 py-3"
            >
              <div className="flex items-center gap-2">
                <label htmlFor="admin-private-msg-input" className="sr-only">
                  Private message to {customer.displayName}
                </label>
                <input
                  id="admin-private-msg-input"
                  type="text"
                  value={draftText}
                  maxLength={MAX_MESSAGE_LENGTH}
                  disabled={sendingMessage}
                  onChange={(e) => {
                    setDraftText(e.target.value);
                    if (sendError) setSendError(null);
                  }}
                  placeholder={`Message ${customer.displayName} privately...`}
                  className="min-h-10 flex-1 rounded-xl border border-zinc-200/90 bg-white px-3.5 text-sm text-zinc-900 placeholder:text-zinc-400 focus:border-zinc-900 focus:outline-none disabled:opacity-60"
                />
                <button
                  type="submit"
                  disabled={sendingMessage || !draftText.trim()}
                  className="inline-flex min-h-10 items-center gap-1 rounded-xl bg-zinc-900 px-3.5 py-2 text-xs font-medium text-white transition-colors hover:bg-zinc-800 disabled:opacity-50 whitespace-nowrap"
                >
                  <span>{sendingMessage ? 'Sending...' : 'Send'}</span>
                  <ArrowUp className="h-3.5 w-3.5" aria-hidden="true" />
                </button>
              </div>
              {sendError && (
                <p role="alert" className="mt-1.5 text-xs text-red-700">
                  {sendError}
                </p>
              )}
            </form>
          </div>
        )}
      </div>
    </div>
  );
}
