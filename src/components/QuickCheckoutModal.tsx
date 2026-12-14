import { useEffect, useState, type FormEvent } from 'react';
import { Check, Copy, Lock, MessageCircle, ShoppingBag, X } from 'lucide-react';
import {
  buildWhatsAppCartMessage,
  buildWhatsAppCartUrl,
  formatPrice,
  getCartTotalsByCurrency,
  getHoldStatus,
  MAX_CONTACT_HANDLE_LENGTH,
  MAX_DELIVERY_NOTE_LENGTH,
  MAX_SHIPPING_ADDRESS_LENGTH,
  validateDeliveryDetailsInput,
  type DeliveryDetailsItem,
  type ProductDropItem,
} from '../shared/dropEngine';
import type { SavedDeliveryDefaults } from '../hooks/useLiveDropRoom';

interface QuickCheckoutModalProps {
  open: boolean;
  groupName: string;
  buyerName: string;
  userWhatsapp: string;
  hostWhatsapp: string;
  claimedDrops: ProductDropItem[];
  deliveries: DeliveryDetailsItem[];
  deliveryDefaults: SavedDeliveryDefaults;
  nowMs: number;
  savingCartDelivery: boolean;
  releasingDropId: string | null;
  onSaveCartDelivery: (
    drops: ProductDropItem[],
    input: { contactHandle: string; shippingAddress: string; deliveryNote: string }
  ) => Promise<{ ok: true } | { ok: false; error: string }>;
  onReleaseClaim: (drop: ProductDropItem) => Promise<boolean>;
  onClose: () => void;
}

export function QuickCheckoutModal({
  open,
  groupName,
  buyerName,
  userWhatsapp,
  hostWhatsapp,
  claimedDrops,
  deliveries,
  deliveryDefaults,
  nowMs,
  savingCartDelivery,
  releasingDropId,
  onSaveCartDelivery,
  onReleaseClaim,
  onClose,
}: QuickCheckoutModalProps) {
  const [contactHandle, setContactHandle] = useState('');
  const [shippingAddress, setShippingAddress] = useState('');
  const [deliveryNote, setDeliveryNote] = useState('');
  const [editingDelivery, setEditingDelivery] = useState(false);
  const [deliveryError, setDeliveryError] = useState<string | null>(null);
  const [confirmReleaseId, setConfirmReleaseId] = useState<string | null>(null);
  const [copiedCart, setCopiedCart] = useState(false);

  const allDeliveriesSaved =
    claimedDrops.length > 0 &&
    claimedDrops.every((drop) =>
      deliveries.some(
        (d) => d.dropId === drop.id && d.buyerId === drop.claimedById
      )
    );

  useEffect(() => {
    if (!open) return;
    setContactHandle(deliveryDefaults.contactHandle || userWhatsapp || '');
    setShippingAddress(deliveryDefaults.shippingAddress || '');
    setDeliveryNote(deliveryDefaults.deliveryNote || '');
    setEditingDelivery(!allDeliveriesSaved);
    setDeliveryError(null);
    setConfirmReleaseId(null);
  }, [open, deliveryDefaults, userWhatsapp, allDeliveriesSaved]);

  useEffect(() => {
    if (!open) return;
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape' && !savingCartDelivery) {
        onClose();
      }
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [open, savingCartDelivery, onClose]);

  if (!open) return null;

  const totals = getCartTotalsByCurrency(claimedDrops);
  const effectiveContact = contactHandle.trim() || deliveryDefaults.contactHandle || userWhatsapp;
  const effectiveAddress = shippingAddress.trim() || deliveryDefaults.shippingAddress;
  const effectiveNote = deliveryNote.trim() || deliveryDefaults.deliveryNote;

  const cartMessage =
    claimedDrops.length > 0
      ? buildWhatsAppCartMessage({
          groupName,
          buyerName: buyerName || 'Buyer',
          buyerWhatsapp: userWhatsapp || effectiveContact,
          shippingAddress: effectiveAddress,
          deliveryNote: effectiveNote,
          items: claimedDrops,
        })
      : '';

  const cartWhatsAppUrl =
    claimedDrops.length > 0
      ? buildWhatsAppCartUrl({
          recipientPhone: hostWhatsapp,
          message: cartMessage,
        })
      : '';

  const handleSaveDeliverySubmit = async (e: FormEvent) => {
    e.preventDefault();
    if (savingCartDelivery) return;
    const check = validateDeliveryDetailsInput({
      contactHandle,
      shippingAddress,
      deliveryNote,
    });
    if (!check.valid) {
      setDeliveryError(check.error);
      return;
    }
    setDeliveryError(null);
    const res = await onSaveCartDelivery(claimedDrops, {
      contactHandle: check.contactHandle,
      shippingAddress: check.shippingAddress,
      deliveryNote: check.deliveryNote,
    });
    if (!res.ok) {
      setDeliveryError(res.error);
      return;
    }
    setEditingDelivery(false);
  };

  const handleCopyCart = async () => {
    if (!cartMessage) return;
    try {
      await navigator.clipboard.writeText(cartMessage);
    } catch {
      // ignore clipboard errors in restricted frames
    }
    setCopiedCart(true);
    window.setTimeout(() => setCopiedCart(false), 2400);
  };

  return (
    <div
      className="animate-aire-backdrop fixed inset-0 z-50 flex items-end justify-center bg-zinc-950/30 p-0 sm:items-center sm:p-4 backdrop-blur-[2px]"
      onMouseDown={(e) => {
        if (e.target === e.currentTarget && !savingCartDelivery) {
          onClose();
        }
      }}
    >
      <div
        role="dialog"
        aria-modal="true"
        aria-labelledby="quick-checkout-title"
        data-testid="quick-checkout-modal"
        className="animate-aire-sheet flex max-h-[92vh] w-full max-w-lg flex-col overflow-hidden rounded-t-2xl border border-zinc-200 bg-white shadow-xl shadow-zinc-950/10 sm:rounded-2xl"
      >
        {/* Header */}
        <div className="flex items-start justify-between gap-4 border-b border-zinc-200/80 px-5 py-4 sm:px-6 sm:py-5">
          <div>
            <div className="flex items-center gap-2">
              <ShoppingBag className="h-4 w-4 text-zinc-700" aria-hidden="true" />
              <h2
                id="quick-checkout-title"
                className="font-display text-xl sm:text-2xl font-medium tracking-tight text-zinc-900"
              >
                Quick Checkout
              </h2>
            </div>
            <p className="mt-0.5 text-xs text-zinc-500">
              {groupName} · {claimedDrops.length}{' '}
              {claimedDrops.length === 1 ? 'book reserved' : 'books reserved'}
            </p>
          </div>
          <button
            type="button"
            disabled={savingCartDelivery}
            onClick={onClose}
            aria-label="Close checkout"
            className="flex h-9 w-9 items-center justify-center rounded-lg text-zinc-400 transition-colors hover:bg-zinc-100 hover:text-zinc-900"
          >
            <X className="h-4 w-4" aria-hidden="true" />
          </button>
        </div>

        {/* Scrollable body */}
        <div className="flex-1 space-y-5 overflow-y-auto px-5 py-5 sm:px-6">
          {claimedDrops.length === 0 ? (
            <div className="py-10 text-center">
              <p className="font-display text-lg font-medium text-zinc-900">
                Your cart is empty
              </p>
              <p className="mt-1.5 text-sm text-zinc-500">
                Tap Buy Now on any available book in the feed to reserve it instantly.
              </p>
            </div>
          ) : (
            <>
              {/* Reserved Books Summary */}
              <section aria-label="Reserved books">
                <ul className="divide-y divide-zinc-100 rounded-xl border border-zinc-200/80 bg-[#FBFBFB]">
                  {claimedDrops.map((drop) => {
                    const hold = getHoldStatus(drop, nowMs);
                    const isConfirmingRelease = confirmReleaseId === drop.id;
                    const isReleasing = releasingDropId === drop.id;

                    return (
                      <li key={drop.id} className="px-4 py-3">
                        <div className="flex items-baseline justify-between gap-3">
                          <div className="min-w-0">
                            <p className="truncate text-sm font-medium text-zinc-900">
                              {drop.title}
                            </p>
                            <div className="mt-0.5 flex flex-wrap items-center gap-x-2 gap-y-0.5 text-[11px] text-zinc-500">
                              {drop.claimCode && (
                                <span className="font-mono tabular-nums text-zinc-700">
                                  Ref {drop.claimCode}
                                </span>
                              )}
                              {drop.ageGroup && (
                                <>
                                  <span aria-hidden="true">·</span>
                                  <span>{drop.ageGroup}</span>
                                </>
                              )}
                              <span aria-hidden="true">·</span>
                              {hold.state === 'confirmed' ? (
                                <span className="font-medium text-[#15803D]">Confirmed</span>
                              ) : hold.state === 'active' ? (
                                <span className="font-medium tabular-nums text-[#15803D]">
                                  {hold.formatted} hold left
                                </span>
                              ) : hold.state === 'expired' ? (
                                <span className="font-medium text-amber-700">Hold expired</span>
                              ) : (
                                <span className="font-medium text-[#15803D]">Reserved</span>
                              )}
                            </div>
                          </div>

                          <span className="font-mono text-sm font-medium tabular-nums text-zinc-900 shrink-0">
                            {formatPrice(drop.price, drop.currency)}
                          </span>
                        </div>

                        {!drop.claimConfirmed && (
                          <div className="mt-2 flex items-center justify-end gap-3">
                            {isConfirmingRelease ? (
                              <>
                                <button
                                  type="button"
                                  disabled={isReleasing}
                                  onClick={async () => {
                                    const ok = await onReleaseClaim(drop);
                                    if (ok) setConfirmReleaseId(null);
                                  }}
                                  className="text-[11px] font-medium text-red-700 underline decoration-red-300 underline-offset-4 hover:text-red-800 disabled:opacity-60"
                                >
                                  {isReleasing ? 'Releasing...' : 'Yes, release book'}
                                </button>
                                <button
                                  type="button"
                                  disabled={isReleasing}
                                  onClick={() => setConfirmReleaseId(null)}
                                  className="text-[11px] text-zinc-500 hover:text-zinc-900"
                                >
                                  Keep
                                </button>
                              </>
                            ) : (
                              <button
                                type="button"
                                onClick={() => setConfirmReleaseId(drop.id)}
                                className="text-[11px] text-zinc-400 hover:text-red-700"
                              >
                                Release hold
                              </button>
                            )}
                          </div>
                        )}
                      </li>
                    );
                  })}
                </ul>

                {totals.length > 0 && (
                  <div className="mt-3 flex items-baseline justify-between px-1 text-sm">
                    <span className="text-zinc-500">Order total</span>
                    <span className="font-mono text-base font-medium tabular-nums text-zinc-900">
                      {totals.map((t) => t.formatted).join(' + ')}
                    </span>
                  </div>
                )}
              </section>

              {/* Single-Entry Delivery Info for All Books */}
              <section
                aria-label="Delivery details"
                className="border-t border-zinc-200/70 pt-5"
              >
                <div className="flex items-center justify-between gap-2">
                  <span className="inline-flex items-center gap-1.5 text-xs font-medium text-zinc-800">
                    <Lock className="h-3.5 w-3.5 text-zinc-400" aria-hidden="true" />
                    <span>
                      Delivery details (applies to{' '}
                      {claimedDrops.length === 1
                        ? 'your book'
                        : `all ${claimedDrops.length} books`}
                      )
                    </span>
                  </span>
                  {allDeliveriesSaved && !editingDelivery && (
                    <button
                      type="button"
                      onClick={() => setEditingDelivery(true)}
                      className="text-xs text-zinc-600 underline decoration-zinc-300 underline-offset-4 hover:text-zinc-900"
                    >
                      Edit
                    </button>
                  )}
                </div>

                {allDeliveriesSaved && !editingDelivery ? (
                  <div className="mt-2.5 rounded-xl border border-emerald-200/80 bg-emerald-50/40 px-4 py-3 text-xs">
                    <p className="inline-flex items-center gap-1.5 font-medium text-[#15803D]">
                      <Check className="h-3.5 w-3.5" aria-hidden="true" />
                      <span>Saved privately with host and included in WhatsApp message</span>
                    </p>
                    <p className="mt-1.5 text-zinc-700">
                      <span className="font-medium text-zinc-900">Contact:</span>{' '}
                      {effectiveContact}
                    </p>
                    {effectiveAddress && (
                      <p className="mt-0.5 text-zinc-700 whitespace-pre-line">
                        <span className="font-medium text-zinc-900">Address:</span>{' '}
                        {effectiveAddress}
                      </p>
                    )}
                    {effectiveNote && (
                      <p className="mt-0.5 text-zinc-500">Note: {effectiveNote}</p>
                    )}
                  </div>
                ) : (
                  <form
                    onSubmit={handleSaveDeliverySubmit}
                    noValidate
                    className="mt-3 space-y-3"
                  >
                    <div>
                      <label
                        htmlFor="checkout-contact"
                        className="block text-[11px] font-medium text-zinc-600"
                      >
                        WhatsApp or phone number
                      </label>
                      <input
                        id="checkout-contact"
                        type="text"
                        required
                        maxLength={MAX_CONTACT_HANDLE_LENGTH}
                        value={contactHandle}
                        onChange={(e) => {
                          setContactHandle(e.target.value);
                          if (deliveryError) setDeliveryError(null);
                        }}
                        placeholder="e.g. +91 98765 43210 or @handle"
                        className="mt-1 min-h-10 w-full rounded-lg border border-zinc-300 bg-white px-3 text-sm text-zinc-900 placeholder:text-zinc-400 focus:border-zinc-900 focus:outline-none"
                      />
                    </div>

                    <div>
                      <label
                        htmlFor="checkout-address"
                        className="block text-[11px] font-medium text-zinc-600"
                      >
                        Shipping address or pickup preference (optional)
                      </label>
                      <textarea
                        id="checkout-address"
                        rows={2}
                        maxLength={MAX_SHIPPING_ADDRESS_LENGTH}
                        value={shippingAddress}
                        onChange={(e) => {
                          setShippingAddress(e.target.value);
                          if (deliveryError) setDeliveryError(null);
                        }}
                        placeholder="House/flat, street, city, pincode, or local pickup"
                        className="mt-1 w-full resize-none rounded-lg border border-zinc-300 bg-white px-3 py-2 text-sm text-zinc-900 placeholder:text-zinc-400 focus:border-zinc-900 focus:outline-none"
                      />
                    </div>

                    <div>
                      <label
                        htmlFor="checkout-note"
                        className="block text-[11px] font-medium text-zinc-600"
                      >
                        Note for host (optional)
                      </label>
                      <input
                        id="checkout-note"
                        type="text"
                        maxLength={MAX_DELIVERY_NOTE_LENGTH}
                        value={deliveryNote}
                        onChange={(e) => setDeliveryNote(e.target.value)}
                        placeholder="e.g. Please bundle with my Friday drop"
                        className="mt-1 min-h-10 w-full rounded-lg border border-zinc-300 bg-white px-3 text-sm text-zinc-900 placeholder:text-zinc-400 focus:border-zinc-900 focus:outline-none"
                      />
                    </div>

                    {deliveryError && (
                      <p role="alert" className="text-xs text-red-700">
                        {deliveryError}
                      </p>
                    )}

                    <div className="flex items-center justify-between gap-2 pt-0.5">
                      <span className="text-[11px] text-zinc-400">
                        Remembered automatically next time
                      </span>
                      <div className="flex items-center gap-2">
                        {allDeliveriesSaved && (
                          <button
                            type="button"
                            disabled={savingCartDelivery}
                            onClick={() => setEditingDelivery(false)}
                            className="min-h-9 px-2.5 text-xs text-zinc-500 hover:text-zinc-900"
                          >
                            Cancel
                          </button>
                        )}
                        <button
                          type="submit"
                          disabled={savingCartDelivery}
                          className="min-h-9 rounded-lg border border-zinc-300 bg-white px-3.5 py-1.5 text-xs font-medium text-zinc-900 transition-colors hover:border-zinc-400 disabled:opacity-60 whitespace-nowrap"
                        >
                          {savingCartDelivery
                            ? 'Saving...'
                            : claimedDrops.length === 1
                              ? 'Save Details'
                              : `Save for All ${claimedDrops.length} Books`}
                        </button>
                      </div>
                    </div>
                  </form>
                )}
              </section>
            </>
          )}
        </div>

        {/* Sticky Checkout Actions Footer */}
        {claimedDrops.length > 0 && (
          <div className="border-t border-zinc-200/80 bg-[#FBFBFB] px-5 py-4 sm:px-6">
            <div className="flex flex-col gap-2 sm:flex-row">
              <a
                href={cartWhatsAppUrl}
                target="_blank"
                rel="noopener noreferrer"
                data-testid="checkout-whatsapp-btn"
                className="inline-flex min-h-11 flex-1 items-center justify-center gap-2 rounded-xl bg-[#15803D] px-5 py-2.5 text-sm font-medium text-white transition-[background-color,transform] duration-150 hover:bg-emerald-800 active:scale-[0.98] whitespace-nowrap focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#15803D]"
              >
                <MessageCircle className="h-4 w-4 shrink-0" aria-hidden="true" />
                <span>Send Cart on WhatsApp</span>
              </a>
              <button
                type="button"
                onClick={handleCopyCart}
                className="inline-flex min-h-11 items-center justify-center gap-1.5 rounded-xl border border-zinc-300 bg-white px-4 py-2.5 text-sm font-medium text-zinc-700 transition-[border-color,color,transform] duration-150 hover:border-zinc-400 hover:text-zinc-900 active:scale-[0.97] whitespace-nowrap"
              >
                {copiedCart ? (
                  <>
                    <Check className="h-4 w-4 text-[#15803D]" aria-hidden="true" />
                    <span>Copied</span>
                  </>
                ) : (
                  <>
                    <Copy className="h-4 w-4" aria-hidden="true" />
                    <span>Copy</span>
                  </>
                )}
              </button>
            </div>
          </div>
        )}
      </div>
    </div>
  );
}
