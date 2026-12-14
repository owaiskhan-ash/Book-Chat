import { useState, type FormEvent } from 'react';
import { Package } from 'lucide-react';
import {
  formatPrice,
  type ProductDropItem,
  type UserRole,
} from '../shared/dropEngine';
import { formatTime } from '../utils/ephemeralCache';

interface ProductDropCardProps {
  drop: ProductDropItem;
  activeRole: UserRole;
  isRoomAdmin: boolean;
  clientId: string;
  buyerName: string;
  isClaiming: boolean;
  onClaim: (drop: ProductDropItem, explicitBuyerName?: string) => Promise<boolean> | boolean;
  onRelist: (dropId: string) => void;
  onSwitchToBuyerPreview: () => void;
}

export function ProductDropCard({
  drop,
  activeRole,
  isRoomAdmin,
  clientId,
  buyerName,
  isClaiming,
  onClaim,
  onRelist,
  onSwitchToBuyerPreview,
}: ProductDropCardProps) {
  const [imgFailed, setImgFailed] = useState(false);
  const [askingName, setAskingName] = useState(false);
  const [inlineName, setInlineName] = useState(buyerName);
  const [nameError, setNameError] = useState<string | null>(null);

  const isAvailable = drop.status === 'available';
  const isClaimedByMe =
    drop.status === 'claimed' && drop.claimedById === clientId;

  const handleBuyClick = () => {
    if (!isAvailable || isClaiming) return;
    if (!buyerName.trim()) {
      setInlineName('');
      setNameError(null);
      setAskingName(true);
      return;
    }
    void onClaim(drop, buyerName);
  };

  const handleInlineSubmit = async (e: FormEvent) => {
    e.preventDefault();
    const trimmed = inlineName.trim();
    if (!trimmed) {
      setNameError('Enter your name to claim this piece.');
      return;
    }
    setNameError(null);
    const ok = await onClaim(drop, trimmed);
    if (ok) {
      setAskingName(false);
    }
  };

  return (
    <article
      id={`drop-${drop.id}`}
      data-testid={`product-drop-${drop.id}`}
      data-status={drop.status}
      className={`my-4 max-w-xl overflow-hidden rounded-xl border bg-white transition-colors duration-150 ${
        isAvailable ? 'border-zinc-200/90' : 'border-zinc-200/60 bg-zinc-50/40'
      }`}
    >
      {drop.imageUrl && (
        <div className="relative aspect-[16/10] max-h-[340px] w-full overflow-hidden bg-[#F4F3F1]">
          {!imgFailed ? (
            <img
              src={drop.imageUrl}
              alt={drop.title}
              referrerPolicy="no-referrer"
              onError={() => setImgFailed(true)}
              className={`h-full w-full object-cover transition-opacity duration-200 ${
                isAvailable ? 'opacity-100' : 'opacity-80'
              }`}
            />
          ) : (
            <div className="flex h-full w-full flex-col items-center justify-center gap-2 bg-gradient-to-br from-zinc-100 to-zinc-200/60 p-6 text-center text-zinc-500">
              <Package className="h-6 w-6 stroke-[1.5]" aria-hidden="true" />
              <span className="text-xs font-medium">{drop.title}</span>
            </div>
          )}
        </div>
      )}

      <div className="p-5 sm:p-6">
        <div className="flex flex-wrap items-center gap-x-2 gap-y-1 text-xs text-zinc-500">
          {isAvailable ? (
            <span className="font-medium text-zinc-900">Available</span>
          ) : (
            <span className="font-medium text-[#15803D]">
              {isClaimedByMe ? 'Claimed by you' : `Claimed by ${drop.claimedBy}`}
            </span>
          )}
          <span aria-hidden="true">·</span>
          <span>{drop.postedBy}</span>
          <span aria-hidden="true">·</span>
          <span className="tabular-nums">{formatTime(drop.createdAt)}</span>
          {drop.claimCode && (
            <>
              <span aria-hidden="true">·</span>
              <span className="font-mono tabular-nums text-zinc-700">
                Ref {drop.claimCode}
              </span>
            </>
          )}
        </div>

        <div className="mt-2.5 flex items-baseline justify-between gap-4">
          <h3 className="font-display text-xl font-medium leading-snug text-zinc-900 text-balance">
            {drop.title}
          </h3>
          <span className="font-mono text-lg font-medium tabular-nums text-zinc-900 whitespace-nowrap shrink-0">
            {formatPrice(drop.price, drop.currency)}
          </span>
        </div>

        {drop.note && (
          <p className="mt-2 text-sm leading-relaxed text-zinc-600">{drop.note}</p>
        )}

        <div className="mt-5 border-t border-zinc-100 pt-4">
          {isAvailable ? (
            activeRole === 'buyer' ? (
              askingName ? (
                <form onSubmit={handleInlineSubmit} className="space-y-2.5">
                  <label
                    htmlFor={`buyer-name-${drop.id}`}
                    className="block text-xs font-medium text-zinc-700"
                  >
                    Your name to claim
                  </label>
                  <div className="flex flex-col gap-2 sm:flex-row">
                    <input
                      id={`buyer-name-${drop.id}`}
                      type="text"
                      value={inlineName}
                      onChange={(e) => {
                        setInlineName(e.target.value);
                        if (nameError) setNameError(null);
                      }}
                      placeholder="e.g. Clara"
                      autoFocus
                      maxLength={32}
                      className="min-h-10 flex-1 rounded-lg border border-zinc-300 bg-white px-3 text-sm text-zinc-900 placeholder:text-zinc-400 focus:border-zinc-900 focus:outline-none"
                    />
                    <div className="flex items-center gap-2">
                      <button
                        type="submit"
                        disabled={isClaiming}
                        className="min-h-10 rounded-lg bg-zinc-900 px-4 py-2 text-sm font-medium text-white transition-colors hover:bg-zinc-800 whitespace-nowrap shrink-0"
                      >
                        {isClaiming ? 'Claiming...' : 'Confirm Buy'}
                      </button>
                      <button
                        type="button"
                        onClick={() => setAskingName(false)}
                        className="min-h-10 px-3 py-2 text-sm text-zinc-500 hover:text-zinc-900 whitespace-nowrap shrink-0"
                      >
                        Cancel
                      </button>
                    </div>
                  </div>
                  {nameError && (
                    <p role="alert" className="text-xs text-red-700">
                      {nameError}
                    </p>
                  )}
                </form>
              ) : (
                <div className="flex items-center justify-between gap-4">
                  <span className="text-xs text-zinc-500">
                    First buyer claims immediately
                  </span>
                  <button
                    type="button"
                    disabled={isClaiming}
                    onClick={handleBuyClick}
                    aria-label={`Buy ${drop.title} for ${formatPrice(drop.price, drop.currency)}`}
                    className="min-h-10 rounded-lg bg-zinc-900 px-5 py-2 text-sm font-medium text-white transition-colors duration-150 hover:bg-zinc-800 disabled:opacity-60 whitespace-nowrap shrink-0 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-zinc-900"
                  >
                    {isClaiming ? 'Claiming...' : 'Buy Now'}
                  </button>
                </div>
              )
            ) : (
              <div className="flex items-center justify-between gap-4">
                <span className="text-xs text-zinc-500">
                  Live in chat · First buyer claims this piece
                </span>
                {isRoomAdmin && (
                  <button
                    type="button"
                    onClick={onSwitchToBuyerPreview}
                    className="min-h-10 text-xs font-medium text-zinc-700 underline decoration-zinc-300 underline-offset-4 hover:text-zinc-900 hover:decoration-zinc-900 whitespace-nowrap shrink-0"
                  >
                    Preview as Buyer
                  </button>
                )}
              </div>
            )
          ) : (
            <div className="flex items-center justify-between gap-4">
              <span className="text-xs text-zinc-600">
                {isClaimedByMe
                  ? `Reserved for you. Mention Ref ${drop.claimCode} in chat to arrange pickup or shipping.`
                  : `Sold to ${drop.claimedBy}`}
              </span>
              {activeRole === 'admin' && isRoomAdmin && (
                <button
                  type="button"
                  onClick={() => onRelist(drop.id)}
                  aria-label={`Relist ${drop.title}`}
                  className="min-h-10 text-xs font-medium text-zinc-600 underline decoration-zinc-300 underline-offset-4 hover:text-zinc-900 hover:decoration-zinc-900 whitespace-nowrap shrink-0"
                >
                  Relist
                </button>
              )}
            </div>
          )}
        </div>
      </div>
    </article>
  );
}
