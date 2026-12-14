import { MessageCircle, ShoppingBag } from 'lucide-react';
import {
  buildWhatsAppCartMessage,
  buildWhatsAppCartUrl,
  getCartTotalsByCurrency,
  getHoldStatus,
  type ProductDropItem,
} from '../shared/dropEngine';
import type { SavedDeliveryDefaults } from '../hooks/useLiveDropRoom';

interface StickyCartBarProps {
  groupName: string;
  buyerName: string;
  userWhatsapp: string;
  hostWhatsapp: string;
  deliveryDefaults: SavedDeliveryDefaults;
  claimedDrops: ProductDropItem[];
  nowMs: number;
  onOpenCheckout: () => void;
}

export function StickyCartBar({
  groupName,
  buyerName,
  userWhatsapp,
  hostWhatsapp,
  deliveryDefaults,
  claimedDrops,
  nowMs,
  onOpenCheckout,
}: StickyCartBarProps) {
  if (claimedDrops.length === 0) return null;

  const totals = getCartTotalsByCurrency(claimedDrops);
  const totalText = totals.map((t) => t.formatted).join(' + ');

  // Find shortest active unconfirmed hold countdown to gently keep buyer aware
  let soonestHoldLabel: string | null = null;
  let soonestMs = Infinity;
  for (const drop of claimedDrops) {
    const status = getHoldStatus(drop, nowMs);
    if (status.state === 'active' && status.remainingMs < soonestMs) {
      soonestMs = status.remainingMs;
      soonestHoldLabel = status.formatted;
    }
  }

  const cartMessage = buildWhatsAppCartMessage({
    groupName,
    buyerName: buyerName || 'Buyer',
    buyerWhatsapp: userWhatsapp || deliveryDefaults.contactHandle,
    shippingAddress: deliveryDefaults.shippingAddress,
    deliveryNote: deliveryDefaults.deliveryNote,
    items: claimedDrops,
  });

  const whatsAppUrl = buildWhatsAppCartUrl({
    recipientPhone: hostWhatsapp,
    message: cartMessage,
  });

  return (
    <div
      data-testid="sticky-cart-bar"
      className="sticky bottom-[76px] z-20 mx-3 sm:mx-5 mb-2.5 animate-aire-chat-arrive rounded-xl border border-emerald-200/90 bg-white/95 px-3.5 py-2.5 shadow-sm shadow-zinc-950/10 backdrop-blur-sm"
    >
      <div className="flex items-center justify-between gap-3">
        <button
          type="button"
          onClick={onOpenCheckout}
          className="flex min-w-0 flex-1 items-center gap-2.5 text-left"
        >
          <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg bg-emerald-50 text-[#15803D]">
            <ShoppingBag className="h-4 w-4" aria-hidden="true" />
          </span>
          <div className="min-w-0">
            <div className="flex items-baseline gap-2">
              <span className="truncate text-xs sm:text-sm font-medium text-zinc-900">
                {claimedDrops.length}{' '}
                {claimedDrops.length === 1 ? 'book in cart' : 'books in cart'}
              </span>
              {totalText && (
                <span className="font-mono text-xs sm:text-sm font-medium tabular-nums text-zinc-900 shrink-0">
                  {totalText}
                </span>
              )}
            </div>
            <p className="truncate text-[11px] text-zinc-500 tabular-nums">
              {soonestHoldLabel
                ? `Hold expires in ${soonestHoldLabel} · Tap to review`
                : 'Tap to add delivery details or send on WhatsApp'}
            </p>
          </div>
        </button>

        <div className="flex items-center gap-1.5 shrink-0">
          <button
            type="button"
            onClick={onOpenCheckout}
            className="min-h-9 rounded-lg border border-zinc-200 bg-white px-3 py-1.5 text-xs font-medium text-zinc-800 transition-[border-color,color,transform] duration-150 hover:border-zinc-300 hover:text-zinc-950 active:scale-[0.97] whitespace-nowrap"
          >
            Checkout
          </button>
          <a
            href={whatsAppUrl}
            target="_blank"
            rel="noopener noreferrer"
            aria-label="Send cart on WhatsApp"
            className="inline-flex min-h-9 items-center gap-1.5 rounded-lg bg-[#15803D] px-3 py-1.5 text-xs font-medium text-white transition-[background-color,transform] duration-150 hover:bg-emerald-800 active:scale-[0.97] whitespace-nowrap"
          >
            <MessageCircle className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
            <span className="hidden sm:inline">WhatsApp</span>
          </a>
        </div>
      </div>
    </div>
  );
}
