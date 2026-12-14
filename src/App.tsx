import { useEffect, useMemo, useRef, useState } from 'react';
import { X } from 'lucide-react';
import {
  filterFeedItems,
  getDropWaitlist,
  getHoldStatus,
  getProductCounts,
  type FeedFilter,
  type ProductDropItem,
} from './shared/dropEngine';
import { useLiveDropRoom, type BookDropPayload } from './hooks/useLiveDropRoom';
import { TopBar } from './components/TopBar';
import { ProductDropCard } from './components/ProductDropCard';
import { DropProductModal } from './components/DropProductModal';
import { RightRail } from './components/RightRail';
import { ChatComposer } from './components/ChatComposer';
import { SignInModal } from './components/SignInModal';
import { formatTime } from './utils/ephemeralCache';

export default function App() {
  const {
    authReady,
    user,
    signingIn,
    authError,
    signInModalOpen,
    authPromptReason,
    openSignInModal,
    closeSignInModal,
    handleSignIn,
    handleSignOut,
    items,
    drops,
    waitlist,
    photoCache,
    clientId,
    isRoomAdmin,
    activeRole,
    currentDisplayName,
    buyerName,
    preferredCurrency,
    roomActive,
    hasHydrated,
    feedback,
    claimingDropId,
    removingDropId,
    waitlistBusyDropId,
    deletingMessageId,
    dismissFeedback,
    updateDisplayName,
    switchViewRole,
    sendChat,
    deleteMessage,
    dropProduct,
    editProduct,
    claimProduct,
    confirmSale,
    joinWaitlist,
    leaveWaitlist,
    promoteWaitlistNext,
    relistProduct,
    removeProduct,
    clearLiveRoom,
  } = useLiveDropRoom();

  const isSignedIn = Boolean(user);

  const [filter, setFilter] = useState<FeedFilter>('all');
  const [dropModalOpen, setDropModalOpen] = useState(false);
  const [editingDrop, setEditingDrop] = useState<ProductDropItem | null>(null);
  const [mobileDrawerOpen, setMobileDrawerOpen] = useState(false);
  const [confirmDeleteMsgId, setConfirmDeleteMsgId] = useState<string | null>(null);
  const [nowMs, setNowMs] = useState(() => Date.now());

  const feedEndRef = useRef<HTMLDivElement | null>(null);
  const desktopNameRef = useRef<HTMLInputElement | null>(null);
  const mobileNameRef = useRef<HTMLInputElement | null>(null);
  const prevItemCountRef = useRef<number>(items.length);

  // Only tick a 1-second clock while at least one unconfirmed hold timer is actively counting down
  const hasActiveHoldTimer = useMemo(
    () =>
      drops.some(
        (d) =>
          d.status === 'claimed' &&
          !d.claimConfirmed &&
          d.holdMinutes > 0 &&
          getHoldStatus(d, nowMs).state === 'active'
      ),
    [drops, nowMs]
  );

  useEffect(() => {
    if (!hasActiveHoldTimer) return;
    const interval = window.setInterval(() => {
      setNowMs(Date.now());
    }, 1000);
    return () => window.clearInterval(interval);
  }, [hasActiveHoldTimer]);

  const counts = useMemo(() => getProductCounts(items), [items]);
  const visibleItems = useMemo(
    () => filterFeedItems(items, filter),
    [items, filter]
  );

  const availableDrops = useMemo(
    () =>
      items.filter(
        (item): item is ProductDropItem =>
          item.kind === 'product' && item.status === 'available'
      ),
    [items]
  );

  useEffect(() => {
    if (items.length > prevItemCountRef.current && filter === 'all') {
      feedEndRef.current?.scrollIntoView({ behavior: 'smooth', block: 'end' });
    }
    prevItemCountRef.current = items.length;
  }, [items.length, filter]);

  const handleJumpToDrop = (dropId: string) => {
    setMobileDrawerOpen(false);
    if (filter === 'claimed') {
      setFilter('all');
    }
    window.setTimeout(() => {
      document
        .getElementById(`drop-${dropId}`)
        ?.scrollIntoView({ behavior: 'smooth', block: 'center' });
    }, 60);
  };

  const handleFocusName = () => {
    if (window.innerWidth >= 1024) {
      desktopNameRef.current?.focus();
    } else {
      setMobileDrawerOpen(true);
      window.setTimeout(() => mobileNameRef.current?.focus(), 60);
    }
  };

  const handleOpenCreateModal = () => {
    setEditingDrop(null);
    setDropModalOpen(true);
  };

  const handleOpenEditModal = (drop: ProductDropItem) => {
    setEditingDrop(drop);
    setDropModalOpen(true);
  };

  const handleCloseDropModal = () => {
    setDropModalOpen(false);
    setEditingDrop(null);
  };

  const handleSubmitBookModal = async (payload: BookDropPayload) => {
    if (editingDrop) {
      return editProduct(editingDrop, payload);
    }
    return dropProduct(payload);
  };

  if (!authReady) {
    return (
      <div className="flex min-h-screen items-center justify-center bg-[#FBFBFB] text-sm text-zinc-400">
        Opening Aire...
      </div>
    );
  }

  return (
    <div className="flex min-h-screen flex-col bg-[#FBFBFB] text-[#18181B]">
      <TopBar
        filter={filter}
        onFilterChange={setFilter}
        availableCount={counts.available}
        claimedCount={counts.claimed}
        isSignedIn={isSignedIn}
        isRoomAdmin={isRoomAdmin}
        activeRole={activeRole}
        buyerName={buyerName}
        onOpenDropModal={handleOpenCreateModal}
        onReturnToAdmin={() => switchViewRole('admin')}
        onFocusName={handleFocusName}
        onOpenSignIn={() => openSignInModal()}
      />

      <div className="mx-auto flex w-full max-w-5xl flex-1 gap-10 px-4 sm:px-8">
        {/* Main Airy Live Chat & Book Stream */}
        <main className="flex min-w-0 flex-1 flex-col">
          {/* Quiet non-sticky mobile utility line */}
          <div className="flex items-center justify-between border-b border-zinc-200/60 py-2.5 text-xs text-zinc-500 lg:hidden">
            <span>
              {!isSignedIn
                ? 'Guest · Read-only'
                : activeRole === 'admin'
                  ? 'Admin · Live sync'
                  : 'Buyer · Live sync'}
            </span>
            <button
              type="button"
              onClick={() => setMobileDrawerOpen(true)}
              className="font-medium text-zinc-800 underline decoration-zinc-300 underline-offset-4 hover:text-zinc-900 whitespace-nowrap"
            >
              Room &amp; Account
            </button>
          </div>

          {/* Subtle non-blocking feedback notice */}
          {feedback && (
            <div
              role="status"
              aria-live="polite"
              className={`mt-5 flex items-center justify-between gap-4 rounded-xl border px-4 py-3 text-sm ${
                feedback.tone === 'error'
                  ? 'border-red-200 bg-red-50/70 text-red-800'
                  : feedback.tone === 'success'
                    ? 'border-emerald-200 bg-emerald-50/70 text-[#15803D]'
                    : 'border-zinc-200 bg-white text-zinc-700'
              }`}
            >
              <span>{feedback.message}</span>
              <button
                type="button"
                onClick={dismissFeedback}
                aria-label="Dismiss notification"
                className="flex h-8 w-8 items-center justify-center rounded-md opacity-70 hover:opacity-100"
              >
                <X className="h-3.5 w-3.5" aria-hidden="true" />
              </button>
            </div>
          )}

          {/* Feed Stream */}
          <div data-testid="live-feed" className="flex-1 py-6 sm:py-8">
            {!hasHydrated ? (
              <div className="flex min-h-[42vh] items-center justify-center py-16">
                <p className="text-sm text-zinc-400">Opening live room...</p>
              </div>
            ) : !roomActive ? (
              <div className="flex min-h-[46vh] flex-col items-center justify-center py-16 text-center">
                <h1 className="font-display text-2xl font-medium text-zinc-900 text-balance">
                  Waiting for the host to open the room
                </h1>
                <p className="mt-2 max-w-sm text-sm leading-relaxed text-zinc-500">
                  As soon as the admin signs in and starts the drop, books and live chat will appear here.
                </p>
                {!isSignedIn && (
                  <button
                    type="button"
                    onClick={() =>
                      openSignInModal('Sign in with Google to open the room as host or join as a buyer.')
                    }
                    className="mt-6 min-h-10 rounded-lg bg-zinc-900 px-5 py-2 text-sm font-medium text-white transition-colors hover:bg-zinc-800"
                  >
                    Sign in with Google
                  </button>
                )}
              </div>
            ) : visibleItems.length === 0 ? (
              <div className="flex min-h-[46vh] flex-col items-center justify-center py-16 text-center">
                <h1 className="font-display text-2xl font-medium text-zinc-900 text-balance">
                  {filter === 'available'
                    ? 'No available books right now'
                    : filter === 'claimed'
                      ? 'No claimed books yet'
                      : 'The room is clear'}
                </h1>
                <p className="mt-2 max-w-sm text-sm leading-relaxed text-zinc-500">
                  {filter === 'all'
                    ? activeRole === 'admin'
                      ? 'Post a book live into chat or start a conversation. Guests can browse immediately.'
                      : 'Stay tuned—live books posted by the host will appear here. First buyer to click Buy Now claims the book.'
                    : 'Switch back to Live Feed to follow the conversation and upcoming drops.'}
                </p>

                <div className="mt-6 flex flex-wrap items-center justify-center gap-3">
                  {filter !== 'all' ? (
                    <button
                      type="button"
                      onClick={() => setFilter('all')}
                      className="min-h-10 rounded-lg border border-zinc-300 bg-white px-4 py-2 text-sm font-medium text-zinc-800 hover:border-zinc-400"
                    >
                      Back to Live Feed
                    </button>
                  ) : activeRole === 'admin' ? (
                    <button
                      type="button"
                      onClick={handleOpenCreateModal}
                      className="min-h-10 rounded-lg bg-zinc-900 px-5 py-2 text-sm font-medium text-white hover:bg-zinc-800"
                    >
                      Drop First Book
                    </button>
                  ) : null}
                </div>
              </div>
            ) : (
              <div className="space-y-5">
                {visibleItems.map((item) => {
                  if (item.kind === 'product') {
                    const dropWaitlist = getDropWaitlist(waitlist, item.id);
                    const uploadedPhotoUrl = item.photoId
                      ? photoCache[item.photoId]
                      : undefined;

                    return (
                      <ProductDropCard
                        key={item.id}
                        drop={item}
                        uploadedPhotoUrl={uploadedPhotoUrl}
                        waitlist={dropWaitlist}
                        nowMs={nowMs}
                        isSignedIn={isSignedIn}
                        activeRole={activeRole}
                        isRoomAdmin={isRoomAdmin}
                        clientId={clientId}
                        buyerName={buyerName}
                        isClaiming={claimingDropId === item.id}
                        isRemoving={removingDropId === item.id}
                        isWaitlistBusy={waitlistBusyDropId === item.id}
                        onClaim={claimProduct}
                        onJoinWaitlist={joinWaitlist}
                        onLeaveWaitlist={leaveWaitlist}
                        onConfirmSale={confirmSale}
                        onPromoteNext={promoteWaitlistNext}
                        onEdit={handleOpenEditModal}
                        onRelist={relistProduct}
                        onRemove={removeProduct}
                        onSwitchToBuyerPreview={() => switchViewRole('buyer')}
                        onRequireSignIn={(reason) => openSignInModal(reason)}
                      />
                    );
                  }

                  if (item.kind === 'notice') {
                    return (
                      <div
                        key={item.id}
                        className="flex items-center gap-3 py-1 text-xs text-zinc-500"
                      >
                        <span
                          className="h-px flex-1 bg-zinc-200/80"
                          aria-hidden="true"
                        />
                        <span className="text-center">{item.text}</span>
                        <span
                          className="h-px flex-1 bg-zinc-200/80"
                          aria-hidden="true"
                        />
                      </div>
                    );
                  }

                  const isMine = isSignedIn && item.authorId === clientId;
                  const canDeleteMsg =
                    isSignedIn &&
                    ((activeRole === 'admin' && isRoomAdmin) || isMine);
                  const isConfirmingMsgDelete = confirmDeleteMsgId === item.id;
                  const isDeletingMsg = deletingMessageId === item.id;

                  return (
                    <div
                      key={item.id}
                      data-testid="chat-message"
                      className="group max-w-xl"
                    >
                      <div className="flex flex-wrap items-baseline justify-between gap-2 text-xs text-zinc-500">
                        <div className="flex items-baseline gap-2">
                          <span className="font-medium text-zinc-900">
                            {item.authorName}
                          </span>
                          {item.authorRole === 'admin' && (
                            <>
                              <span aria-hidden="true">·</span>
                              <span>Admin</span>
                            </>
                          )}
                          {isMine && (
                            <>
                              <span aria-hidden="true">·</span>
                              <span>You</span>
                            </>
                          )}
                          <span aria-hidden="true">·</span>
                          <span className="tabular-nums">
                            {formatTime(item.createdAt)}
                          </span>
                        </div>

                        {canDeleteMsg && (
                          <div className="flex items-center gap-3">
                            {isConfirmingMsgDelete ? (
                              <>
                                <button
                                  type="button"
                                  disabled={isDeletingMsg}
                                  onClick={() => {
                                    setConfirmDeleteMsgId(null);
                                    void deleteMessage(item.id);
                                  }}
                                  aria-label={`Confirm delete message from ${item.authorName}`}
                                  className="text-xs font-medium text-red-700 underline decoration-red-300 underline-offset-4 hover:text-red-800 disabled:opacity-60"
                                >
                                  {isDeletingMsg ? 'Removing...' : 'Remove'}
                                </button>
                                <button
                                  type="button"
                                  disabled={isDeletingMsg}
                                  onClick={() => setConfirmDeleteMsgId(null)}
                                  className="text-xs text-zinc-500 hover:text-zinc-900"
                                >
                                  Cancel
                                </button>
                              </>
                            ) : (
                              <button
                                type="button"
                                onClick={() => setConfirmDeleteMsgId(item.id)}
                                aria-label={`Delete message from ${item.authorName}`}
                                className="text-xs text-zinc-400 transition-opacity hover:text-red-700 sm:opacity-0 sm:group-hover:opacity-100 sm:focus-visible:opacity-100"
                              >
                                Delete
                              </button>
                            )}
                          </div>
                        )}
                      </div>
                      <p className="mt-1 text-[15px] leading-relaxed text-zinc-700 break-words">
                        {item.text}
                      </p>
                    </div>
                  );
                })}
                <div ref={feedEndRef} className="h-4 scroll-mb-24" />
              </div>
            )}
          </div>

          <ChatComposer
            disabled={!roomActive}
            isSignedIn={isSignedIn}
            onRequireSignIn={() =>
              openSignInModal('Sign in with Google to send messages in chat.')
            }
            placeholder={
              activeRole === 'admin'
                ? 'Write a message to the room...'
                : 'Ask about a book or say hello...'
            }
            onSendMessage={sendChat}
          />
        </main>

        {/* Quiet Desktop Architectural Right Rail */}
        <aside
          aria-label="Room controls and available books"
          className="hidden w-[290px] shrink-0 border-l border-zinc-200/70 py-8 pl-8 lg:block"
        >
          <div className="sticky top-24">
            <RightRail
              isSignedIn={isSignedIn}
              signingIn={signingIn}
              isRoomAdmin={isRoomAdmin}
              activeRole={activeRole}
              displayName={currentDisplayName}
              availableDrops={availableDrops}
              nameInputRef={desktopNameRef}
              onDisplayNameChange={updateDisplayName}
              onSwitchRole={switchViewRole}
              onJumpToDrop={handleJumpToDrop}
              onClearLiveRoom={clearLiveRoom}
              onSignIn={handleSignIn}
              onSignOut={handleSignOut}
            />
          </div>
        </aside>
      </div>

      {/* Mobile Room Drawer */}
      {mobileDrawerOpen && (
        <div
          className="fixed inset-0 z-50 flex justify-end bg-zinc-950/25 backdrop-blur-[2px] lg:hidden"
          onMouseDown={(e) => {
            if (e.target === e.currentTarget) {
              setMobileDrawerOpen(false);
            }
          }}
        >
          <div
            role="dialog"
            aria-modal="true"
            aria-label="Room details"
            className="h-full w-full max-w-xs overflow-y-auto bg-[#FBFBFB] p-6 shadow-xl"
          >
            <div className="mb-6 flex items-center justify-between border-b border-zinc-200/70 pb-4">
              <span className="font-display text-xl font-medium text-zinc-900">
                Room
              </span>
              <button
                type="button"
                onClick={() => setMobileDrawerOpen(false)}
                aria-label="Close room panel"
                className="flex h-10 w-10 items-center justify-center rounded-lg text-zinc-500 hover:bg-zinc-200/60 hover:text-zinc-900"
              >
                <X className="h-4 w-4" aria-hidden="true" />
              </button>
            </div>
            <RightRail
              isSignedIn={isSignedIn}
              signingIn={signingIn}
              isRoomAdmin={isRoomAdmin}
              activeRole={activeRole}
              displayName={currentDisplayName}
              availableDrops={availableDrops}
              nameInputRef={mobileNameRef}
              onDisplayNameChange={updateDisplayName}
              onSwitchRole={switchViewRole}
              onJumpToDrop={handleJumpToDrop}
              onClearLiveRoom={() => {
                void clearLiveRoom();
                setMobileDrawerOpen(false);
              }}
              onSignIn={() => {
                setMobileDrawerOpen(false);
                void handleSignIn();
              }}
              onSignOut={() => {
                setMobileDrawerOpen(false);
                void handleSignOut();
              }}
            />
          </div>
        </div>
      )}

      {/* Admin Drop / Edit Book Modal */}
      <DropProductModal
        open={dropModalOpen}
        editingDrop={editingDrop}
        existingPhotoUrl={
          editingDrop?.photoId ? photoCache[editingDrop.photoId] : undefined
        }
        defaultCurrency={preferredCurrency}
        onClose={handleCloseDropModal}
        onSubmitDrop={handleSubmitBookModal}
      />

      {/* Lightweight Guest Sign-In Modal */}
      <SignInModal
        open={signInModalOpen}
        reason={authPromptReason}
        signingIn={signingIn}
        error={authError}
        onSignIn={handleSignIn}
        onClose={closeSignInModal}
      />
    </div>
  );
}
