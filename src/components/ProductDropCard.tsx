import { useEffect, useRef, useState, type FormEvent } from 'react';
import { BookOpen, ExternalLink, Film, Lock, MessageCircle } from 'lucide-react';
import {
  buildWhatsAppCartMessage,
  buildWhatsAppCartUrl,
  formatPrice,
  getHoldStatus,
  MAX_CONTACT_HANDLE_LENGTH,
  MAX_DELIVERY_NOTE_LENGTH,
  MAX_SHIPPING_ADDRESS_LENGTH,
  parseBookVideoSource,
  validateDeliveryDetailsInput,
  type DeliveryDetailsItem,
  type ProductDropItem,
  type UserRole,
  type WaitlistEntryItem,
} from '../shared/dropEngine';
import { formatTime } from '../utils/ephemeralCache';
import type { PendingBuyerAction, SavedDeliveryDefaults } from '../hooks/useLiveDropRoom';
import { ClaimCelebrationBurst } from './ClaimCelebrationBurst';

interface ProductDropCardProps {
  drop: ProductDropItem;
  groupName?: string;
  isNewArrival?: boolean;
  uploadedPhotoUrl?: string;
  uploadedVideoUrl?: string;
  waitlist: WaitlistEntryItem[];
  deliveryDetails?: DeliveryDetailsItem | null;
  deliveryDefaults?: SavedDeliveryDefaults;
  myClaimedDrops?: ProductDropItem[];
  userWhatsapp?: string;
  hostWhatsapp?: string;
  nowMs: number;
  isSignedIn: boolean;
  activeRole: UserRole;
  isRoomAdmin: boolean;
  clientId: string;
  buyerName: string;
  isClaiming: boolean;
  isReleasing?: boolean;
  isRemoving: boolean;
  isWaitlistBusy: boolean;
  isSavingDelivery?: boolean;
  onClaim: (drop: ProductDropItem, explicitBuyerName?: string) => Promise<boolean> | boolean;
  onReleaseClaim?: (drop: ProductDropItem) => Promise<boolean> | boolean;
  onOpenCheckout?: () => void;
  onJoinWaitlist: (drop: ProductDropItem, explicitBuyerName?: string) => Promise<boolean> | boolean;
  onLeaveWaitlist: (dropId: string) => void;
  onSaveDeliveryDetails?: (
    drop: ProductDropItem,
    input: { contactHandle: string; shippingAddress: string; deliveryNote: string }
  ) => Promise<{ ok: true } | { ok: false; error: string }>;
  onConfirmSale: (drop: ProductDropItem) => void;
  onPromoteNext: (drop: ProductDropItem) => void;
  onEdit: (drop: ProductDropItem) => void;
  onRelist: (dropId: string) => void;
  onRemove: (dropId: string, dropTitle?: string, photoId?: string, videoId?: string) => void;
  onSwitchToBuyerPreview: () => void;
  onRequireSignIn: (reason: string, pendingAction?: PendingBuyerAction) => void;
  onSelectCustomer?: (customer: {
    userId: string;
    displayName: string;
    initialTab?: 'history' | 'messages';
  }) => void;
}

export function ProductDropCard({
  drop,
  groupName = 'Book Store Drop',
  isNewArrival = false,
  uploadedPhotoUrl,
  uploadedVideoUrl,
  waitlist,
  deliveryDetails = null,
  deliveryDefaults,
  myClaimedDrops = [],
  userWhatsapp = '',
  hostWhatsapp = '',
  nowMs,
  isSignedIn,
  activeRole,
  isRoomAdmin,
  clientId,
  buyerName,
  isClaiming,
  isReleasing = false,
  isRemoving,
  isWaitlistBusy,
  isSavingDelivery = false,
  onClaim,
  onReleaseClaim,
  onOpenCheckout,
  onJoinWaitlist,
  onLeaveWaitlist,
  onSaveDeliveryDetails,
  onConfirmSale,
  onPromoteNext,
  onEdit,
  onRelist,
  onRemove,
  onSwitchToBuyerPreview,
  onRequireSignIn,
  onSelectCustomer,
}: ProductDropCardProps) {
  const [imgFailed, setImgFailed] = useState(false);
  const [videoFailed, setVideoFailed] = useState(false);
  const [namePromptAction, setNamePromptAction] = useState<'buy' | 'waitlist' | null>(null);
  const [confirmingRemove, setConfirmingRemove] = useState(false);
  const [confirmingRelease, setConfirmingRelease] = useState(false);
  const [inlineName, setInlineName] = useState(buyerName);
  const [nameError, setNameError] = useState<string | null>(null);
  const [justClaimed, setJustClaimed] = useState(false);
  const prevStatusRef = useRef<'available' | 'claimed'>(drop.status);

  useEffect(() => {
    const prev = prevStatusRef.current;
    prevStatusRef.current = drop.status;
    if (prev === 'available' && drop.status === 'claimed') {
      setJustClaimed(true);
      const timer = window.setTimeout(() => setJustClaimed(false), 1550);
      return () => window.clearTimeout(timer);
    }
  }, [drop.status]);

  const [deliveryFormOpen, setDeliveryFormOpen] = useState(false);
  const [contactHandle, setContactHandle] = useState('');
  const [shippingAddress, setShippingAddress] = useState('');
  const [deliveryNote, setDeliveryNote] = useState('');
  const [deliveryError, setDeliveryError] = useState<string | null>(null);

  const openDeliveryForm = () => {
    setContactHandle(
      deliveryDetails?.contactHandle ||
        deliveryDefaults?.contactHandle ||
        userWhatsapp ||
        ''
    );
    setShippingAddress(
      deliveryDetails?.shippingAddress || deliveryDefaults?.shippingAddress || ''
    );
    setDeliveryNote(
      deliveryDetails?.deliveryNote || deliveryDefaults?.deliveryNote || ''
    );
    setDeliveryError(null);
    setDeliveryFormOpen(true);
  };

  const handleDeliverySubmit = async (e: FormEvent) => {
    e.preventDefault();
    if (!onSaveDeliveryDetails || isSavingDelivery) return;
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
    const res = await onSaveDeliveryDetails(drop, {
      contactHandle: check.contactHandle,
      shippingAddress: check.shippingAddress,
      deliveryNote: check.deliveryNote,
    });
    if (!res.ok) {
      setDeliveryError(res.error);
      return;
    }
    setDeliveryFormOpen(false);
  };

  const displayImageUrl = uploadedPhotoUrl || drop.imageUrl;
  const activeVideoSource = uploadedVideoUrl || drop.videoUrl;
  const parsedVideo = parseBookVideoSource(activeVideoSource);

  useEffect(() => {
    setImgFailed(false);
  }, [displayImageUrl]);

  useEffect(() => {
    setVideoFailed(false);
  }, [activeVideoSource]);

  const isAvailable = drop.status === 'available';
  const isClaimedByMe =
    drop.status === 'claimed' && isSignedIn && drop.claimedById === clientId;

  const holdStatus = getHoldStatus(drop, nowMs);
  const myWaitlistIndex = isSignedIn
    ? waitlist.findIndex((entry) => entry.userId === clientId)
    : -1;
  const isOnWaitlist = myWaitlistIndex >= 0;
  const myWaitlistPosition = myWaitlistIndex + 1;
  const nextInWaitlist = waitlist[0] ?? null;

  const handleBuyClick = () => {
    if (isClaiming) return;
    if (!isSignedIn) {
      onRequireSignIn(`Sign in with Google to claim "${drop.title}" instantly.`, {
        type: 'claim',
        dropId: drop.id,
        dropTitle: drop.title,
      });
      return;
    }
    if (!buyerName.trim()) {
      setInlineName('');
      setNameError(null);
      setNamePromptAction('buy');
      return;
    }
    void onClaim(drop, buyerName);
  };

  const handleJoinWaitlistClick = () => {
    if (isWaitlistBusy) return;
    if (!isSignedIn) {
      onRequireSignIn(`Sign in with Google to join the waitlist for "${drop.title}".`, {
        type: 'waitlist',
        dropId: drop.id,
        dropTitle: drop.title,
      });
      return;
    }
    if (!buyerName.trim()) {
      setInlineName('');
      setNameError(null);
      setNamePromptAction('waitlist');
      return;
    }
    void onJoinWaitlist(drop, buyerName);
  };

  const handleInlineSubmit = async (e: FormEvent) => {
    e.preventDefault();
    const trimmed = inlineName.trim();
    if (!trimmed) {
      setNameError('Enter your name to continue.');
      return;
    }
    setNameError(null);
    const ok =
      namePromptAction === 'waitlist'
        ? await onJoinWaitlist(drop, trimmed)
        : await onClaim(drop, trimmed);
    if (ok) {
      setNamePromptAction(null);
    }
  };

  const canInspectCustomer =
    isRoomAdmin && activeRole === 'admin' && Boolean(onSelectCustomer);

  const renderCustomerName = (
    userId: string | undefined,
    name: string | undefined
  ) => {
    const label = name || 'Buyer';
    if (!canInspectCustomer || !userId || !onSelectCustomer) {
      return label;
    }
    return (
      <button
        type="button"
        onClick={() =>
          onSelectCustomer({
            userId,
            displayName: label,
            initialTab: 'history',
          })
        }
        title={`View ${label}'s purchase history & private chat`}
        className="underline decoration-dotted underline-offset-4 transition-colors hover:decoration-solid"
      >
        {label}
      </button>
    );
  };

  const renderStatusLabel = () => {
    if (isAvailable) {
      return <span className="font-medium text-zinc-900">Available</span>;
    }
    if (holdStatus.state === 'confirmed') {
      const stageSuffix =
        drop.fulfillmentStatus === 'shipped'
          ? drop.trackingCode
            ? ` · Shipped (${drop.courierName ? `${drop.courierName} ` : ''}${drop.trackingCode})`
            : ' · Shipped'
          : drop.fulfillmentStatus === 'packed'
            ? ' · Packed'
            : '';
      return (
        <span className="font-medium text-[#15803D]">
          {isClaimedByMe ? (
            <>Purchased by you{stageSuffix}</>
          ) : (
            <>
              Sold to {renderCustomerName(drop.claimedById, drop.claimedBy)}
              {stageSuffix}
            </>
          )}
        </span>
      );
    }
    if (holdStatus.state === 'expired') {
      return (
        <span className="font-medium text-amber-700">
          Hold expired ·{' '}
          {isClaimedByMe
            ? 'You'
            : renderCustomerName(drop.claimedById, drop.claimedBy)}
        </span>
      );
    }
    if (holdStatus.state === 'active') {
      return (
        <span className="font-medium text-[#15803D] tabular-nums">
          {isClaimedByMe ? (
            'Held for you'
          ) : (
            <>Held by {renderCustomerName(drop.claimedById, drop.claimedBy)}</>
          )}{' '}
          · {holdStatus.formatted} left
        </span>
      );
    }
    return (
      <span className="font-medium text-[#15803D]">
        {isClaimedByMe ? (
          'Claimed by you'
        ) : (
          <>Claimed by {renderCustomerName(drop.claimedById, drop.claimedBy)}</>
        )}
      </span>
    );
  };

  const cartItemsForWhatsApp =
    myClaimedDrops.length > 0 ? myClaimedDrops : [drop];
  const whatsappCartUrl = isClaimedByMe
    ? buildWhatsAppCartUrl({
        recipientPhone: hostWhatsapp,
        message: buildWhatsAppCartMessage({
          groupName,
          buyerName: buyerName || drop.claimedBy || 'Buyer',
          buyerWhatsapp:
            userWhatsapp ||
            deliveryDetails?.contactHandle ||
            deliveryDefaults?.contactHandle,
          shippingAddress:
            deliveryDetails?.shippingAddress || deliveryDefaults?.shippingAddress,
          deliveryNote:
            deliveryDetails?.deliveryNote || deliveryDefaults?.deliveryNote,
          items: cartItemsForWhatsApp,
        }),
      })
    : '';

  const animationClass = justClaimed
    ? 'animate-aire-drop-claimed'
    : isNewArrival
      ? 'animate-aire-feed-arrive'
      : '';

  return (
    <article
      id={`drop-${drop.id}`}
      data-testid={`product-drop-${drop.id}`}
      data-status={drop.status}
      data-anim={justClaimed ? 'claimed' : isNewArrival ? 'arriving' : 'idle'}
      className={`relative my-4 max-w-xl overflow-hidden rounded-xl border transition-[border-color,background-color,box-shadow,transform] duration-300 ${
        isClaimedByMe
          ? 'border-emerald-300/90 bg-white shadow-[0_1px_3px_rgba(24,24,27,0.06)]'
          : isAvailable
            ? 'border-zinc-200/90 bg-white shadow-[0_1px_3px_rgba(24,24,27,0.06)] hover:shadow-[0_8px_24px_-14px_rgba(24,24,27,0.16)]'
            : 'border-zinc-200/80 bg-[#FAF9F7] shadow-[0_1px_2px_rgba(24,24,27,0.04)]'
      } ${animationClass}`}
    >
      <ClaimCelebrationBurst active={justClaimed && isClaimedByMe} />

      {parsedVideo ? (
        <div
          data-testid="book-video-frame"
          className="relative overflow-hidden border-b border-zinc-200/70 bg-gradient-to-br from-[#2C2722] via-[#1F1C19] to-[#29241F]"
        >
          {parsedVideo.kind === 'native' ? (
            !videoFailed ? (
              <div className="relative px-3 py-3 sm:px-4 sm:py-3.5">
                <div
                  aria-hidden="true"
                  className="pointer-events-none absolute inset-0 bg-[radial-gradient(circle_at_50%_20%,rgba(255,246,232,0.10),transparent_70%)]"
                />
                <video
                  src={parsedVideo.src}
                  poster={displayImageUrl && !imgFailed ? displayImageUrl : undefined}
                  controls
                  playsInline
                  preload="metadata"
                  onError={() => setVideoFailed(true)}
                  className={`relative mx-auto block max-h-[400px] w-auto max-w-full rounded-lg bg-[#171412] object-contain shadow-[0_12px_30px_-10px_rgba(0,0,0,0.68)] ring-1 ring-white/12 transition-opacity duration-200 ${
                    isAvailable ? 'opacity-100' : 'opacity-85'
                  }`}
                />
              </div>
            ) : (
              <div className="flex aspect-video w-full flex-col items-center justify-center gap-2 bg-[#F4F3F1] p-6 text-center text-zinc-500">
                <Film className="h-6 w-6 stroke-[1.5]" aria-hidden="true" />
                <span className="text-xs font-medium text-zinc-700">{drop.title}</span>
                {parsedVideo.externalUrl && (
                  <a
                    href={parsedVideo.externalUrl}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="inline-flex items-center gap-1 text-xs font-medium text-zinc-800 underline decoration-zinc-300 underline-offset-4 hover:text-zinc-950"
                  >
                    <span>Open book video</span>
                    <ExternalLink className="h-3 w-3" aria-hidden="true" />
                  </a>
                )}
              </div>
            )
          ) : (
            <div className="bg-[#F4F3F1]">
              <div
                className={
                  parsedVideo.aspect === 'portrait'
                    ? 'relative bg-gradient-to-br from-[#2C2722] via-[#1F1C19] to-[#29241F] px-3 py-3 sm:py-3.5'
                    : 'bg-[#1F1C19]'
                }
              >
                <iframe
                  src={parsedVideo.embedUrl}
                  title={`${drop.title} video`}
                  allow="accelerometer; autoplay; clipboard-write; encrypted-media; gyroscope; picture-in-picture; web-share"
                  allowFullScreen
                  referrerPolicy="no-referrer"
                  className={
                    parsedVideo.aspect === 'portrait'
                      ? 'mx-auto aspect-[9/16] max-h-[400px] w-full max-w-[248px] rounded-lg border-0 shadow-[0_12px_30px_-10px_rgba(0,0,0,0.68)] ring-1 ring-white/12'
                      : 'aspect-video w-full border-0'
                  }
                />
              </div>
              <div className="flex items-center justify-between gap-3 border-t border-zinc-200/70 bg-white px-4 py-2 text-xs text-zinc-500">
                <span>Book flip-through · {parsedVideo.provider}</span>
                <a
                  href={parsedVideo.externalUrl}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="inline-flex items-center gap-1 font-medium text-zinc-700 underline decoration-zinc-300 underline-offset-4 hover:text-zinc-950 whitespace-nowrap"
                >
                  <span>Open on {parsedVideo.provider}</span>
                  <ExternalLink className="h-3 w-3" aria-hidden="true" />
                </a>
              </div>
            </div>
          )}
        </div>
      ) : displayImageUrl ? (
        <div className="relative aspect-[16/10] max-h-[340px] w-full overflow-hidden bg-[#F4F3F1]">
          {!imgFailed ? (
            <img
              src={displayImageUrl}
              alt={drop.title}
              referrerPolicy="no-referrer"
              onError={() => setImgFailed(true)}
              className={`h-full w-full object-cover transition-opacity duration-200 ${
                isAvailable ? 'opacity-100' : 'opacity-80'
              }`}
            />
          ) : (
            <div className="flex h-full w-full flex-col items-center justify-center gap-2 bg-gradient-to-br from-zinc-100 to-zinc-200/60 p-6 text-center text-zinc-500">
              <BookOpen className="h-6 w-6 stroke-[1.5]" aria-hidden="true" />
              <span className="text-xs font-medium">{drop.title}</span>
            </div>
          )}
        </div>
      ) : null}

      <div className="p-5 sm:p-6">
        {/* Clean unboxed inline metadata */}
        <div className="flex flex-wrap items-center gap-x-2 gap-y-1 text-xs text-zinc-500">
          <span className={justClaimed ? 'animate-aire-status-pop' : undefined}>
            {renderStatusLabel()}
          </span>
          {drop.ageGroup && (
            <>
              <span aria-hidden="true">·</span>
              <span className="font-medium text-zinc-700">{drop.ageGroup}</span>
            </>
          )}
          {drop.condition && (
            <>
              <span aria-hidden="true">·</span>
              <span>{drop.condition}</span>
            </>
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

        {/* Title, optional Author, and Tabular Price */}
        <div className="mt-2.5 flex items-baseline justify-between gap-4">
          <div className="min-w-0">
            <h3 className="font-display text-xl font-medium leading-snug text-zinc-900 text-balance">
              {drop.title}
            </h3>
            {drop.author && (
              <p className="mt-0.5 text-sm text-zinc-500">by {drop.author}</p>
            )}
          </div>
          <span className="font-mono text-lg font-medium tabular-nums text-zinc-900 whitespace-nowrap shrink-0">
            {formatPrice(drop.price, drop.currency)}
          </span>
        </div>

        {drop.note && (
          <p className="mt-2.5 text-sm leading-relaxed text-zinc-600">{drop.note}</p>
        )}

        {/* Action Footer */}
        <div className="mt-5 border-t border-zinc-100 pt-4">
          {namePromptAction ? (
            <form onSubmit={handleInlineSubmit} className="space-y-2.5">
              <label
                htmlFor={`buyer-name-${drop.id}`}
                className="block text-xs font-medium text-zinc-700"
              >
                {namePromptAction === 'waitlist'
                  ? 'Your name to join waitlist'
                  : 'Your name to claim'}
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
                    disabled={isClaiming || isWaitlistBusy}
                    className="min-h-10 rounded-lg bg-zinc-900 px-4 py-2 text-sm font-medium text-white transition-[background-color,transform] duration-150 hover:bg-zinc-800 active:scale-[0.97] whitespace-nowrap shrink-0"
                  >
                    {namePromptAction === 'waitlist'
                      ? isWaitlistBusy
                        ? 'Joining...'
                        : 'Join Waitlist'
                      : isClaiming
                        ? 'Claiming...'
                        : 'Confirm Buy'}
                  </button>
                  <button
                    type="button"
                    onClick={() => setNamePromptAction(null)}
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
          ) : isAvailable ? (
            activeRole === 'buyer' ? (
              <div className="flex items-center justify-between gap-4">
                <span className="text-xs text-zinc-500">
                  {drop.holdMinutes > 0
                    ? `First buyer holds for ${drop.holdMinutes} min`
                    : 'First buyer claims immediately'}
                </span>
                <button
                  type="button"
                  disabled={isClaiming}
                  onClick={handleBuyClick}
                  aria-label={`Buy ${drop.title} for ${formatPrice(drop.price, drop.currency)}`}
                  className="btn-aire-sheen min-h-10 rounded-lg bg-zinc-900 px-5 py-2 text-sm font-medium text-white shadow-xs transition-[background-color,transform,box-shadow] duration-150 hover:bg-zinc-800 hover:shadow-sm active:scale-[0.97] disabled:opacity-60 whitespace-nowrap shrink-0 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-zinc-900"
                >
                  {isClaiming ? 'Claiming...' : 'Buy Now'}
                </button>
              </div>
            ) : (
              <div className="flex flex-wrap items-center justify-between gap-3">
                <span className="text-xs text-zinc-500">
                  {drop.holdMinutes > 0
                    ? `Live · ${drop.holdMinutes} min hold on claim`
                    : 'Live · First buyer claims this book'}
                </span>
                {isRoomAdmin && (
                  <div className="flex flex-wrap items-center gap-x-4 gap-y-1">
                    {confirmingRemove ? (
                      <>
                        <button
                          type="button"
                          disabled={isRemoving}
                          onClick={() =>
                            onRemove(drop.id, drop.title, drop.photoId, drop.videoId)
                          }
                          aria-label={`Confirm remove ${drop.title}`}
                          className="min-h-10 text-xs font-medium text-red-700 underline decoration-red-300 underline-offset-4 hover:text-red-800 disabled:opacity-60 whitespace-nowrap shrink-0"
                        >
                          {isRemoving ? 'Removing...' : 'Confirm remove'}
                        </button>
                        <button
                          type="button"
                          disabled={isRemoving}
                          onClick={() => setConfirmingRemove(false)}
                          className="min-h-10 text-xs text-zinc-500 hover:text-zinc-900 whitespace-nowrap shrink-0"
                        >
                          Cancel
                        </button>
                      </>
                    ) : (
                      <>
                        <button
                          type="button"
                          onClick={() => onEdit(drop)}
                          aria-label={`Edit ${drop.title}`}
                          className="min-h-10 text-xs font-medium text-zinc-700 underline decoration-zinc-300 underline-offset-4 hover:text-zinc-900 hover:decoration-zinc-900 whitespace-nowrap shrink-0"
                        >
                          Edit
                        </button>
                        <button
                          type="button"
                          onClick={onSwitchToBuyerPreview}
                          className="min-h-10 text-xs text-zinc-600 hover:text-zinc-900 whitespace-nowrap shrink-0"
                        >
                          Preview as Buyer
                        </button>
                        <button
                          type="button"
                          onClick={() => setConfirmingRemove(true)}
                          aria-label={`Remove ${drop.title}`}
                          className="min-h-10 text-xs text-zinc-500 transition-colors hover:text-red-700 whitespace-nowrap shrink-0"
                        >
                          Remove
                        </button>
                      </>
                    )}
                  </div>
                )}
              </div>
            )
          ) : (
            <div className="space-y-3">
              <div className="flex flex-wrap items-center justify-between gap-3">
                <span className="text-xs text-zinc-600">
                  {isClaimedByMe
                    ? holdStatus.state === 'confirmed'
                      ? `Confirmed. Ref ${drop.claimCode} is locked in for you.`
                      : holdStatus.state === 'expired'
                        ? 'Your hold timer ended. Send on WhatsApp or wait for the host to confirm.'
                        : holdStatus.state === 'active'
                          ? `Reserved in your cart (${holdStatus.formatted} left). Send on WhatsApp to confirm.`
                          : `Reserved in your cart (Ref ${drop.claimCode}). Send on WhatsApp to confirm.`
                    : holdStatus.state === 'confirmed'
                      ? `Sold to ${drop.claimedBy}`
                      : waitlist.length > 0
                        ? isOnWaitlist
                          ? `You're #${myWaitlistPosition} of ${waitlist.length} in waitlist`
                          : `${waitlist.length} ${waitlist.length === 1 ? 'person' : 'people'} in waitlist`
                        : holdStatus.state === 'expired'
                          ? 'Hold expired. Host decides whether to confirm or unhold.'
                          : `Held by ${drop.claimedBy}`}
                </span>

                {/* Winning buyer self-release of accidental unconfirmed claim */}
                {isClaimedByMe && !drop.claimConfirmed && onReleaseClaim && (
                  <div className="flex items-center gap-3">
                    {confirmingRelease ? (
                      <>
                        <button
                          type="button"
                          disabled={isReleasing}
                          onClick={async () => {
                            const ok = await onReleaseClaim(drop);
                            if (ok) setConfirmingRelease(false);
                          }}
                          className="min-h-8 text-xs font-medium text-red-700 underline decoration-red-300 underline-offset-4 hover:text-red-800 disabled:opacity-60 whitespace-nowrap"
                        >
                          {isReleasing ? 'Releasing...' : 'Yes, release'}
                        </button>
                        <button
                          type="button"
                          disabled={isReleasing}
                          onClick={() => setConfirmingRelease(false)}
                          className="min-h-8 text-xs text-zinc-500 hover:text-zinc-900 whitespace-nowrap"
                        >
                          Keep
                        </button>
                      </>
                    ) : (
                      <button
                        type="button"
                        onClick={() => setConfirmingRelease(true)}
                        className="min-h-8 text-xs text-zinc-400 hover:text-red-700 whitespace-nowrap"
                      >
                        Release hold
                      </button>
                    )}
                  </div>
                )}

                {/* Buyer / Guest actions on claimed books */}
                {activeRole === 'buyer' && !drop.claimConfirmed && !isClaimedByMe && (
                  <div className="flex items-center gap-3">
                    {isOnWaitlist ? (
                      <button
                        type="button"
                        disabled={isWaitlistBusy}
                        onClick={() => onLeaveWaitlist(drop.id)}
                        aria-label={`Leave waitlist for ${drop.title}`}
                        className="min-h-10 text-xs font-medium text-zinc-600 underline decoration-zinc-300 underline-offset-4 hover:text-zinc-900 disabled:opacity-60 whitespace-nowrap shrink-0"
                      >
                        {isWaitlistBusy ? 'Updating...' : 'Leave Waitlist'}
                      </button>
                    ) : (
                      <button
                        type="button"
                        disabled={isWaitlistBusy}
                        onClick={handleJoinWaitlistClick}
                        aria-label={`Join waitlist for ${drop.title}`}
                        className="min-h-10 rounded-lg border border-zinc-300 bg-white px-3.5 py-2 text-xs font-medium text-zinc-800 transition-[border-color,color,transform] duration-150 hover:border-zinc-400 hover:text-zinc-900 active:scale-[0.97] disabled:opacity-60 whitespace-nowrap shrink-0"
                      >
                        {isWaitlistBusy ? 'Joining...' : 'Join Waitlist'}
                      </button>
                    )}
                  </div>
                )}

                {/* Admin actions on claimed books */}
                {activeRole === 'admin' && isRoomAdmin && (
                  <div className="flex flex-wrap items-center gap-x-4 gap-y-1">
                    {confirmingRemove ? (
                      <>
                        <button
                          type="button"
                          disabled={isRemoving}
                          onClick={() =>
                            onRemove(drop.id, drop.title, drop.photoId, drop.videoId)
                          }
                          aria-label={`Confirm remove ${drop.title}`}
                          className="min-h-10 text-xs font-medium text-red-700 underline decoration-red-300 underline-offset-4 hover:text-red-800 disabled:opacity-60 whitespace-nowrap shrink-0"
                        >
                          {isRemoving ? 'Removing...' : 'Confirm remove'}
                        </button>
                        <button
                          type="button"
                          disabled={isRemoving}
                          onClick={() => setConfirmingRemove(false)}
                          className="min-h-10 text-xs text-zinc-500 hover:text-zinc-900 whitespace-nowrap shrink-0"
                        >
                          Cancel
                        </button>
                      </>
                    ) : (
                      <>
                        {!drop.claimConfirmed && (
                          <button
                            type="button"
                            onClick={() => onConfirmSale(drop)}
                            aria-label={`Confirm paid for ${drop.title}`}
                            className="min-h-10 text-xs font-medium text-[#15803D] underline decoration-emerald-300 underline-offset-4 hover:text-emerald-900 whitespace-nowrap shrink-0"
                          >
                            Confirm Paid
                          </button>
                        )}
                        {!drop.claimConfirmed && nextInWaitlist && (
                          <button
                            type="button"
                            disabled={isWaitlistBusy}
                            onClick={() => onPromoteNext(drop)}
                            aria-label={`Pass ${drop.title} to ${nextInWaitlist.buyerName}`}
                            className="min-h-10 text-xs font-medium text-zinc-800 underline decoration-zinc-300 underline-offset-4 hover:text-zinc-900 disabled:opacity-60 whitespace-nowrap shrink-0"
                          >
                            Pass to {nextInWaitlist.buyerName}
                          </button>
                        )}
                        <button
                          type="button"
                          onClick={() => onEdit(drop)}
                          aria-label={`Edit ${drop.title}`}
                          className="min-h-10 text-xs text-zinc-600 hover:text-zinc-900 whitespace-nowrap shrink-0"
                        >
                          Edit
                        </button>
                        <button
                          type="button"
                          onClick={() => onRelist(drop.id)}
                          aria-label={
                            holdStatus.state === 'expired'
                              ? `Unhold and relist ${drop.title}`
                              : `Relist ${drop.title}`
                          }
                          className={`min-h-10 text-xs whitespace-nowrap shrink-0 ${
                            holdStatus.state === 'expired'
                              ? 'font-medium text-amber-800 underline decoration-amber-300 underline-offset-4 hover:text-amber-950'
                              : 'text-zinc-600 hover:text-zinc-900'
                          }`}
                        >
                          {holdStatus.state === 'expired' ? 'Unhold & Relist' : 'Relist'}
                        </button>
                        <button
                          type="button"
                          onClick={() => setConfirmingRemove(true)}
                          aria-label={`Remove ${drop.title}`}
                          className="min-h-10 text-xs text-zinc-500 transition-colors hover:text-red-700 whitespace-nowrap shrink-0"
                        >
                          Remove
                        </button>
                      </>
                    )}
                  </div>
                )}
              </div>

              {/* Quiet waitlist queue preview for Admin */}
              {activeRole === 'admin' &&
                isRoomAdmin &&
                !drop.claimConfirmed &&
                waitlist.length > 0 && (
                  <p className="text-xs text-zinc-500">
                    Waitlist:{' '}
                    {waitlist.slice(0, 4).map((entry, idx) => (
                      <span key={entry.id}>
                        {idx > 0 ? ' · ' : ''}
                        {idx + 1}.{' '}
                        {renderCustomerName(entry.userId, entry.buyerName)}
                      </span>
                    ))}
                    {waitlist.length > 4 ? ` +${waitlist.length - 4} more` : ''}
                  </p>
                )}

              {/* Private Buyer Delivery Details (Winning buyer submits/edits; Admin reads privately) */}
              {isClaimedByMe && onSaveDeliveryDetails && (
                <div className="border-t border-zinc-200/70 pt-3">
                  {deliveryFormOpen ? (
                    <form
                      onSubmit={handleDeliverySubmit}
                      noValidate
                      className="space-y-2.5 rounded-lg border border-zinc-200/80 bg-white p-3.5"
                    >
                      <div className="flex items-center gap-1.5 text-xs font-medium text-zinc-800">
                        <Lock className="h-3.5 w-3.5 text-zinc-500" aria-hidden="true" />
                        <span>Private delivery details · visible only to host</span>
                      </div>

                      <div>
                        <label
                          htmlFor={`contact-${drop.id}`}
                          className="block text-[11px] font-medium text-zinc-600"
                        >
                          Contact handle or phone (Instagram, WhatsApp, or phone)
                        </label>
                        <input
                          id={`contact-${drop.id}`}
                          type="text"
                          required
                          maxLength={MAX_CONTACT_HANDLE_LENGTH}
                          value={contactHandle}
                          onChange={(e) => {
                            setContactHandle(e.target.value);
                            if (deliveryError) setDeliveryError(null);
                          }}
                          placeholder="e.g. @clara.reads or +1 555-0192"
                          className="mt-1 min-h-9 w-full rounded-lg border border-zinc-300 bg-white px-3 text-xs text-zinc-900 placeholder:text-zinc-400 focus:border-zinc-900 focus:outline-none"
                        />
                      </div>

                      <div>
                        <label
                          htmlFor={`address-${drop.id}`}
                          className="block text-[11px] font-medium text-zinc-600"
                        >
                          Shipping address or pickup preference (optional)
                        </label>
                        <textarea
                          id={`address-${drop.id}`}
                          rows={2}
                          maxLength={MAX_SHIPPING_ADDRESS_LENGTH}
                          value={shippingAddress}
                          onChange={(e) => {
                            setShippingAddress(e.target.value);
                            if (deliveryError) setDeliveryError(null);
                          }}
                          placeholder="Street address, city, postal code, or local pickup"
                          className="mt-1 w-full resize-none rounded-lg border border-zinc-300 bg-white px-3 py-2 text-xs text-zinc-900 placeholder:text-zinc-400 focus:border-zinc-900 focus:outline-none"
                        />
                      </div>

                      <div>
                        <label
                          htmlFor={`delivery-note-${drop.id}`}
                          className="block text-[11px] font-medium text-zinc-600"
                        >
                          Note for host (optional)
                        </label>
                        <input
                          id={`delivery-note-${drop.id}`}
                          type="text"
                          maxLength={MAX_DELIVERY_NOTE_LENGTH}
                          value={deliveryNote}
                          onChange={(e) => setDeliveryNote(e.target.value)}
                          placeholder="e.g. Bundle with my other book"
                          className="mt-1 min-h-9 w-full rounded-lg border border-zinc-300 bg-white px-3 text-xs text-zinc-900 placeholder:text-zinc-400 focus:border-zinc-900 focus:outline-none"
                        />
                      </div>

                      {deliveryError && (
                        <p role="alert" className="text-xs text-red-700">
                          {deliveryError}
                        </p>
                      )}

                      <div className="flex items-center justify-end gap-2 pt-1">
                        <button
                          type="button"
                          disabled={isSavingDelivery}
                          onClick={() => setDeliveryFormOpen(false)}
                          className="min-h-8 px-3 py-1 text-xs text-zinc-500 hover:text-zinc-900"
                        >
                          Cancel
                        </button>
                        <button
                          type="submit"
                          disabled={isSavingDelivery}
                          className="min-h-8 rounded-lg bg-zinc-900 px-3.5 py-1.5 text-xs font-medium text-white transition-colors hover:bg-zinc-800 disabled:opacity-60 whitespace-nowrap"
                        >
                          {isSavingDelivery ? 'Saving...' : 'Save Privately'}
                        </button>
                      </div>
                    </form>
                  ) : deliveryDetails ? (
                    <div className="rounded-lg border border-zinc-200/80 bg-white px-3.5 py-2.5 text-xs">
                      <div className="flex items-center justify-between gap-2">
                        <span className="inline-flex items-center gap-1.5 font-medium text-zinc-800">
                          <Lock className="h-3 w-3 text-[#15803D]" aria-hidden="true" />
                          <span>Delivery details sent privately to host</span>
                        </span>
                        <button
                          type="button"
                          onClick={openDeliveryForm}
                          className="text-xs text-zinc-600 underline decoration-zinc-300 underline-offset-4 hover:text-zinc-900"
                        >
                          Edit
                        </button>
                      </div>
                      <p className="mt-1.5 text-zinc-600">
                        <span className="font-medium text-zinc-800">Contact:</span>{' '}
                        {deliveryDetails.contactHandle}
                      </p>
                      {deliveryDetails.shippingAddress && (
                        <p className="mt-0.5 text-zinc-600 whitespace-pre-line">
                          <span className="font-medium text-zinc-800">Address:</span>{' '}
                          {deliveryDetails.shippingAddress}
                        </p>
                      )}
                      {deliveryDetails.deliveryNote && (
                        <p className="mt-0.5 text-zinc-500">
                          Note: {deliveryDetails.deliveryNote}
                        </p>
                      )}
                    </div>
                  ) : (
                    <div className="flex flex-wrap items-center justify-between gap-3">
                      <span className="inline-flex items-center gap-1.5 text-xs text-zinc-600">
                        <Lock className="h-3.5 w-3.5 text-zinc-400" aria-hidden="true" />
                        <span>Share your shipping info or send your cart on WhatsApp</span>
                      </span>
                      <div className="flex flex-wrap items-center gap-2">
                        <a
                          href={whatsappCartUrl}
                          target="_blank"
                          rel="noopener noreferrer"
                          className="inline-flex min-h-9 items-center gap-1.5 rounded-lg bg-[#15803D] px-3.5 py-1.5 text-xs font-medium text-white transition-[background-color,transform] duration-150 hover:bg-emerald-800 active:scale-[0.97] whitespace-nowrap shrink-0"
                        >
                          <MessageCircle className="h-3.5 w-3.5" aria-hidden="true" />
                          <span>
                            {cartItemsForWhatsApp.length > 1
                              ? `Send Cart (${cartItemsForWhatsApp.length}) on WhatsApp`
                              : 'Send on WhatsApp'}
                          </span>
                        </a>
                        {onOpenCheckout ? (
                          <button
                            type="button"
                            onClick={onOpenCheckout}
                            className="min-h-9 rounded-lg border border-zinc-300 bg-white px-3.5 py-1.5 text-xs font-medium text-zinc-800 transition-[border-color,color,transform] duration-150 hover:border-zinc-400 hover:text-zinc-900 active:scale-[0.97] whitespace-nowrap shrink-0"
                          >
                            {cartItemsForWhatsApp.length > 1
                              ? 'Quick Checkout'
                              : 'Delivery & Checkout'}
                          </button>
                        ) : (
                          <button
                            type="button"
                            onClick={openDeliveryForm}
                            className="min-h-9 rounded-lg border border-zinc-300 bg-white px-3.5 py-1.5 text-xs font-medium text-zinc-800 transition-[border-color,color,transform] duration-150 hover:border-zinc-400 hover:text-zinc-900 active:scale-[0.97] whitespace-nowrap shrink-0"
                          >
                            Add Delivery Details
                          </button>
                        )}
                      </div>
                    </div>
                  )}
                  {deliveryDetails && !deliveryFormOpen && (
                    <div className="mt-2.5 flex justify-end">
                      <a
                        href={whatsappCartUrl}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="inline-flex min-h-9 items-center gap-1.5 rounded-lg bg-[#15803D] px-3.5 py-1.5 text-xs font-medium text-white transition-[background-color,transform] duration-150 hover:bg-emerald-800 active:scale-[0.97] whitespace-nowrap shrink-0"
                      >
                        <MessageCircle className="h-3.5 w-3.5" aria-hidden="true" />
                        <span>
                          {cartItemsForWhatsApp.length > 1
                            ? `Send Cart (${cartItemsForWhatsApp.length}) on WhatsApp`
                            : 'Send Cart on WhatsApp'}
                        </span>
                      </a>
                    </div>
                  )}
                </div>
              )}

              {activeRole === 'admin' && isRoomAdmin && !isClaimedByMe && (
                <div className="border-t border-zinc-200/70 pt-3">
                  {deliveryDetails ? (
                    <div className="rounded-lg border border-zinc-200/80 bg-white px-3.5 py-2.5 text-xs">
                      <div className="flex flex-wrap items-center justify-between gap-2">
                        <div className="flex items-center gap-1.5 font-medium text-zinc-800">
                          <Lock className="h-3 w-3 text-zinc-500" aria-hidden="true" />
                          <span>Private buyer delivery details</span>
                        </div>
                        {onSelectCustomer && drop.claimedById && (
                          <div className="flex items-center gap-3 text-[11px]">
                            <button
                              type="button"
                              onClick={() =>
                                onSelectCustomer({
                                  userId: drop.claimedById!,
                                  displayName: drop.claimedBy || 'Buyer',
                                  initialTab: 'history',
                                })
                              }
                              className="font-medium text-zinc-700 underline decoration-zinc-300 underline-offset-4 hover:text-zinc-950"
                            >
                              History
                            </button>
                            <button
                              type="button"
                              onClick={() =>
                                onSelectCustomer({
                                  userId: drop.claimedById!,
                                  displayName: drop.claimedBy || 'Buyer',
                                  initialTab: 'messages',
                                })
                              }
                              className="font-medium text-[#15803D] underline decoration-emerald-300 underline-offset-4 hover:text-emerald-900"
                            >
                              Message
                            </button>
                          </div>
                        )}
                      </div>
                      <p className="mt-1.5 text-zinc-700">
                        <span className="font-medium text-zinc-900">Contact:</span>{' '}
                        {deliveryDetails.contactHandle}
                      </p>
                      {deliveryDetails.shippingAddress && (
                        <p className="mt-0.5 text-zinc-700 whitespace-pre-line">
                          <span className="font-medium text-zinc-900">Address:</span>{' '}
                          {deliveryDetails.shippingAddress}
                        </p>
                      )}
                      {deliveryDetails.deliveryNote && (
                        <p className="mt-0.5 text-zinc-500">
                          Note: {deliveryDetails.deliveryNote}
                        </p>
                      )}
                    </div>
                  ) : (
                    <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
                      <p className="inline-flex items-center gap-1.5 text-zinc-400">
                        <Lock className="h-3 w-3" aria-hidden="true" />
                        <span>
                          Waiting for {renderCustomerName(drop.claimedById, drop.claimedBy)} to share delivery details
                        </span>
                      </p>
                      {onSelectCustomer && drop.claimedById && (
                        <button
                          type="button"
                          onClick={() =>
                            onSelectCustomer({
                              userId: drop.claimedById!,
                              displayName: drop.claimedBy || 'Buyer',
                              initialTab: 'messages',
                            })
                          }
                          className="text-[11px] font-medium text-[#15803D] underline decoration-emerald-300 underline-offset-4 hover:text-emerald-900 whitespace-nowrap"
                        >
                          Message {drop.claimedBy}
                        </button>
                      )}
                    </div>
                  )}
                </div>
              )}
            </div>
          )}
        </div>
      </div>
    </article>
  );
}
