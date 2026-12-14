import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { ArrowLeft, Bell, BellRing, CalendarPlus, Check, Pin, Search, X } from 'lucide-react';
import {
  AGE_GROUPS,
  AGE_GROUP_LABELS,
  DROP_GROUPS,
  filterFeedItems,
  findContextualDropForMessage,
  formatPrice,
  getDropGroupById,
  getDropWaitlist,
  getProductCounts,
  MAX_PINNED_NOTE_LENGTH,
  parseGroupFromSearch,
  type AgeGroupFilter,
  type BookDraftItem,
  type DropGroupId,
  type FeedFilter,
  type ProductDropItem,
} from './shared/dropEngine';
import { getNextScheduledDrop, pickDefaultDropGroup } from './shared/dropSchedule';
import { useLiveDropRoom, type BookDropPayload } from './hooks/useLiveDropRoom';
import { usePWAInstall } from './hooks/usePWAInstall';
import {
  downloadDropCalendarReminder,
  useDropNotifications,
} from './hooks/useDropNotifications';
import {
  useAdminCustomerInspector,
  useAdminInbox,
  useBuyerDirectMessages,
  type SelectedCustomer,
} from './hooks/useCustomerMessaging';
import { useAdminOrders } from './hooks/useAdminOrders';
import { TopBar } from './components/TopBar';
import { GroupsHome } from './components/GroupsHome';
import { ProductDropCard } from './components/ProductDropCard';
import { DropProductModal } from './components/DropProductModal';
import { RightRail } from './components/RightRail';
import { ChatComposer } from './components/ChatComposer';
import { SignInModal } from './components/SignInModal';
import { WhatsAppRegistrationModal } from './components/WhatsAppRegistrationModal';
import { StickyCartBar } from './components/StickyCartBar';
import { QuickCheckoutModal } from './components/QuickCheckoutModal';
import { CustomerProfileModal } from './components/CustomerProfileModal';
import { BuyerMessagesModal } from './components/BuyerMessagesModal';
import { AdminInboxModal } from './components/AdminInboxModal';
import { AdminOrdersModal } from './components/AdminOrdersModal';
import { AppBootSkeleton, FeedLoadingSkeleton } from './components/LoadingSkeletons';
import { OfflineIndicator, PWAInstallBanner } from './components/PWAInstallBanner';
import { formatTime } from './utils/ephemeralCache';

export default function App() {
  const [explicitHome, setExplicitHome] = useState<boolean>(() => {
    if (typeof window === 'undefined') return false;
    return new URLSearchParams(window.location.search).get('groups') === 'all';
  });

  const [activeGroupId, setActiveGroupId] = useState<DropGroupId | null>(() =>
    typeof window !== 'undefined' ? parseGroupFromSearch(window.location.search) : null
  );

  const activeGroup = useMemo(
    () => getDropGroupById(activeGroupId),
    [activeGroupId]
  );

  const pwa = usePWAInstall();
  const dropAlerts = useDropNotifications({
    isIOS: pwa.isIOS,
    isInstalled: pwa.isInstalled,
  });
  const {
    enabled: dropAlertsEnabled,
    notifyDropEvent,
    toggleAlerts: toggleDropAlertsAction,
  } = dropAlerts;
  const [alertNotice, setAlertNotice] = useState<string | null>(null);

  const {
    authReady,
    user,
    signingIn,
    authError,
    signInModalOpen,
    authPromptReason,
    pendingBuyerAction,
    openSignInModal,
    closeSignInModal,
    handleSignIn,
    handleSignOut,
    groupStats,
    statsLoading,
    items,
    drops,
    drafts,
    deliveries,
    effectiveDeliveryDefaults,
    waitlist,
    photoCache,
    videoCache,
    pinnedNote,
    hostWhatsapp,
    userWhatsapp,
    whatsAppModalOpen,
    savingUserWhatsapp,
    savingHostWhatsapp,
    clientId,
    isRoomAdmin,
    activeRole,
    currentDisplayName,
    buyerName,
    preferredCurrency,
    soundEnabled,
    toggleSound,
    roomActive,
    hasHydrated,
    feedback,
    claimingDropId,
    assigningDropId,
    releasingDropId,
    removingDropId,
    waitlistBusyDropId,
    deletingMessageId,
    publishingDraftId,
    savingDeliveryDropId,
    savingCartDelivery,
    savingPinnedNote,
    dismissFeedback,
    openWhatsAppModal,
    closeWhatsAppModal,
    saveUserWhatsapp,
    saveHostWhatsapp,
    updateDisplayName,
    switchViewRole,
    sendChat,
    deleteMessage,
    dropProduct,
    editProduct,
    savePinnedNote,
    saveDraft,
    updateDraft,
    deleteDraft,
    publishDraft,
    saveDeliveryDetails,
    saveCartDeliveryDetails,
    claimProduct,
    assignDropToUser,
    releaseOwnClaim,
    confirmSale,
    joinWaitlist,
    leaveWaitlist,
    promoteWaitlistNext,
    relistProduct,
    removeProduct,
    clearLiveRoom,
  } = useLiveDropRoom(activeGroupId);

  const isSignedIn = Boolean(user);

  const [filter, setFilter] = useState<FeedFilter>('all');
  const [ageGroupFilter, setAgeGroupFilter] = useState<AgeGroupFilter>('all');
  const [searchQuery, setSearchQuery] = useState('');
  const [editingPinnedNote, setEditingPinnedNote] = useState(false);
  const [pinnedNoteDraft, setPinnedNoteDraft] = useState('');
  const [pinnedNoteError, setPinnedNoteError] = useState<string | null>(null);
  const [dropModalOpen, setDropModalOpen] = useState(false);
  const [checkoutModalOpen, setCheckoutModalOpen] = useState(false);
  const [editingDrop, setEditingDrop] = useState<ProductDropItem | null>(null);
  const [editingDraft, setEditingDraft] = useState<BookDraftItem | null>(null);
  const [defaultSaveAsDraft, setDefaultSaveAsDraft] = useState(false);
  const [mobileDrawerOpen, setMobileDrawerOpen] = useState(false);
  const [confirmDeleteMsgId, setConfirmDeleteMsgId] = useState<string | null>(null);
  const [assigningMsgId, setAssigningMsgId] = useState<string | null>(null);
  const [assignSelectedDropId, setAssignSelectedDropId] = useState<string>('');
  const [selectedCustomer, setSelectedCustomer] = useState<SelectedCustomer | null>(null);
  const [buyerMessagesOpen, setBuyerMessagesOpen] = useState(false);
  const [adminInboxOpen, setAdminInboxOpen] = useState(false);
  const [adminOrdersOpen, setAdminOrdersOpen] = useState(false);
  const [nowMs, setNowMs] = useState(() => Date.now());
  const [arrivingIds, setArrivingIds] = useState<Set<string>>(() => new Set());

  const buyerDirectMessages = useBuyerDirectMessages({
    user,
    displayName: buyerName || currentDisplayName,
    enabled: isSignedIn && activeRole === 'buyer',
  });

  const adminInbox = useAdminInbox({
    isRoomAdmin,
    adminUser: user,
  });

  const adminOrders = useAdminOrders({
    open: adminOrdersOpen,
    isRoomAdmin,
    adminUser: user,
  });

  const adminCustomerInspector = useAdminCustomerInspector({
    selectedCustomer,
    isRoomAdmin,
    adminUser: user,
    adminDisplayName: currentDisplayName,
  });

  const handleOpenCustomerProfile = useCallback(
    (customer: SelectedCustomer) => {
      setSelectedCustomer(customer);
      if (customer.initialTab === 'messages') {
        void adminInbox.markThreadRead(customer.userId);
      }
    },
    [adminInbox]
  );

  const roomChatMessages = useMemo(
    () => items.filter((item): item is Extract<typeof item, { kind: 'chat' }> => item.kind === 'chat'),
    [items]
  );

  const feedEndRef = useRef<HTMLDivElement | null>(null);
  const desktopNameRef = useRef<HTMLInputElement | null>(null);
  const mobileNameRef = useRef<HTMLInputElement | null>(null);
  const prevItemCountRef = useRef<number>(items.length);
  const knownFeedIdsRef = useRef<Set<string>>(new Set());
  const feedSeededForGroupRef = useRef<string | null>(null);
  const prevRoomActiveRef = useRef<boolean>(false);

  const syncUrlGroup = useCallback((nextGroupId: DropGroupId | null, showAllGroups = false) => {
    if (typeof window === 'undefined') return;
    const url = new URL(window.location.href);
    if (nextGroupId) {
      url.searchParams.set('group', nextGroupId);
      url.searchParams.delete('groups');
    } else {
      url.searchParams.delete('group');
      if (showAllGroups) {
        url.searchParams.set('groups', 'all');
      } else {
        url.searchParams.delete('groups');
      }
    }
    window.history.replaceState({}, '', `${url.pathname}${url.search}`);
  }, []);

  // Auto-open the currently live or most active drop room on root visits (skip the extra group-picker click)
  useEffect(() => {
    if (!authReady || activeGroupId || explicitHome || statsLoading) return;
    const bestGroupId = pickDefaultDropGroup(Date.now(), groupStats);
    setActiveGroupId(bestGroupId);
    syncUrlGroup(bestGroupId);
  }, [activeGroupId, authReady, explicitHome, groupStats, statsLoading, syncUrlGroup]);

  const handleSelectGroup = useCallback(
    (groupId: DropGroupId) => {
      setExplicitHome(false);
      setActiveGroupId(groupId);
      setFilter('all');
      setAgeGroupFilter('all');
      setSearchQuery('');
      setEditingPinnedNote(false);
      setMobileDrawerOpen(false);
      syncUrlGroup(groupId);
    },
    [syncUrlGroup]
  );

  const handleGoHome = useCallback(() => {
    setExplicitHome(true);
    setActiveGroupId(null);
    setFilter('all');
    setAgeGroupFilter('all');
    setSearchQuery('');
    setEditingPinnedNote(false);
    setMobileDrawerOpen(false);
    setDropModalOpen(false);
    setCheckoutModalOpen(false);
    setEditingDrop(null);
    setEditingDraft(null);
    setDefaultSaveAsDraft(false);
    syncUrlGroup(null, true);
  }, [syncUrlGroup]);

  const handleToggleDropAlerts = useCallback(async () => {
    const res = await toggleDropAlertsAction();
    setAlertNotice(res.message);
  }, [toggleDropAlertsAction]);

  const handleDownloadCalendar = useCallback((groupId: DropGroupId) => {
    downloadDropCalendarReminder(groupId);
    const group = getDropGroupById(groupId);
    setAlertNotice(
      `Calendar reminder downloaded for ${group?.name ?? 'this drop'} (Mon, Wed & Fri with direct room link).`
    );
  }, []);

  useEffect(() => {
    if (!alertNotice) return;
    const timer = window.setTimeout(() => setAlertNotice(null), 5000);
    return () => window.clearTimeout(timer);
  }, [alertNotice]);

  // Lightweight 1-second clock powering both the live header drop countdown and active claim hold timers
  useEffect(() => {
    const interval = window.setInterval(() => {
      setNowMs(Date.now());
    }, 1000);
    return () => window.clearInterval(interval);
  }, []);

  const nextDropCountdown = useMemo(
    () => getNextScheduledDrop(nowMs, activeGroupId),
    [nowMs, activeGroupId]
  );

  const counts = useMemo(() => getProductCounts(items), [items]);
  const visibleItems = useMemo(
    () => filterFeedItems(items, filter, searchQuery, ageGroupFilter),
    [items, filter, searchQuery, ageGroupFilter]
  );

  const availableDrops = useMemo(
    () =>
      items.filter(
        (item): item is ProductDropItem =>
          item.kind === 'product' && item.status === 'available'
      ),
    [items]
  );

  const myClaimedDrops = useMemo(
    () =>
      isSignedIn && clientId
        ? drops.filter(
            (drop) => drop.status === 'claimed' && drop.claimedById === clientId
          )
        : [],
    [clientId, drops, isSignedIn]
  );

  // Track newly arriving live feed items after initial room hydration for smooth entrance animations
  useEffect(() => {
    if (!activeGroupId) {
      knownFeedIdsRef.current.clear();
      feedSeededForGroupRef.current = null;
      setArrivingIds((prev) => (prev.size === 0 ? prev : new Set()));
      return;
    }
    if (!hasHydrated) return;

    if (feedSeededForGroupRef.current !== activeGroupId) {
      knownFeedIdsRef.current = new Set(items.map((item) => item.id));
      feedSeededForGroupRef.current = activeGroupId;
      setArrivingIds((prev) => (prev.size === 0 ? prev : new Set()));
      return;
    }

    const newlyAdded: string[] = [];
    const newlyDroppedBooks: ProductDropItem[] = [];
    for (const item of items) {
      if (!knownFeedIdsRef.current.has(item.id)) {
        knownFeedIdsRef.current.add(item.id);
        newlyAdded.push(item.id);
        if (item.kind === 'product' && item.status === 'available') {
          newlyDroppedBooks.push(item);
        }
      }
    }

    if (newlyAdded.length === 0) return;

    if (newlyDroppedBooks.length > 0 && dropAlertsEnabled && activeGroup) {
      const latest = newlyDroppedBooks[newlyDroppedBooks.length - 1];
      void notifyDropEvent({
        title: `New Book in ${activeGroup.name}`,
        body: `${latest.title} (${formatPrice(latest.price, latest.currency)}) is available now. Tap to claim first.`,
        tag: `drop-${latest.id}`,
      });
    }

    setArrivingIds((prev) => {
      const next = new Set(prev);
      for (const id of newlyAdded) next.add(id);
      return next;
    });

    const timer = window.setTimeout(() => {
      setArrivingIds((prev) => {
        const next = new Set(prev);
        for (const id of newlyAdded) next.delete(id);
        return next;
      });
    }, 1200);

    return () => window.clearTimeout(timer);
  }, [activeGroup, activeGroupId, dropAlertsEnabled, hasHydrated, items, notifyDropEvent]);

  // Fire a browser alert when the current room opens live while alerts are enabled
  useEffect(() => {
    const wasActive = prevRoomActiveRef.current;
    prevRoomActiveRef.current = roomActive;
    if (!hasHydrated || !activeGroup) return;
    if (!wasActive && roomActive && dropAlertsEnabled) {
      void notifyDropEvent({
        title: `${activeGroup.name} is Live!`,
        body: 'The host just opened the room. Jump in to browse and claim books first.',
        tag: `room-open-${activeGroup.id}`,
      });
    }
  }, [activeGroup, dropAlertsEnabled, hasHydrated, notifyDropEvent, roomActive]);

  useEffect(() => {
    if (
      items.length > prevItemCountRef.current &&
      filter === 'all' &&
      ageGroupFilter === 'all' &&
      !searchQuery.trim()
    ) {
      feedEndRef.current?.scrollIntoView({ behavior: 'smooth', block: 'end' });
    }
    prevItemCountRef.current = items.length;
  }, [items.length, filter, ageGroupFilter, searchQuery]);

  const handleJumpToDrop = (dropId: string) => {
    setMobileDrawerOpen(false);
    if (searchQuery.trim()) {
      setSearchQuery('');
    }
    if (ageGroupFilter !== 'all') {
      setAgeGroupFilter('all');
    }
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
    setEditingDraft(null);
    setDefaultSaveAsDraft(false);
    setDropModalOpen(true);
  };

  const handleOpenAddDraftModal = () => {
    setMobileDrawerOpen(false);
    setEditingDrop(null);
    setEditingDraft(null);
    setDefaultSaveAsDraft(true);
    setDropModalOpen(true);
  };

  const handleOpenEditModal = (drop: ProductDropItem) => {
    setEditingDraft(null);
    setDefaultSaveAsDraft(false);
    setEditingDrop(drop);
    setDropModalOpen(true);
  };

  const handleOpenEditDraftModal = (draft: BookDraftItem) => {
    setMobileDrawerOpen(false);
    setEditingDrop(null);
    setDefaultSaveAsDraft(true);
    setEditingDraft(draft);
    setDropModalOpen(true);
  };

  const handleCloseDropModal = useCallback(() => {
    setDropModalOpen(false);
    setEditingDrop(null);
    setEditingDraft(null);
    setDefaultSaveAsDraft(false);
  }, []);

  const handleSubmitBookModal = async (payload: BookDropPayload) => {
    if (editingDrop) {
      return editProduct(editingDrop, payload);
    }
    return dropProduct(payload);
  };

  const handleSaveDraftModal = async (payload: BookDropPayload) => {
    if (editingDraft) {
      return updateDraft(editingDraft, payload);
    }
    return saveDraft(payload);
  };

  const handlePublishEditedDraft = async (payload: BookDropPayload) => {
    if (!editingDraft) {
      return dropProduct(payload);
    }
    const updated = await updateDraft(editingDraft, payload);
    if (!updated.ok) return updated;
    const ok = await publishDraft(updated.draft);
    return ok
      ? { ok: true as const }
      : { ok: false as const, error: 'Could not drop draft live.' };
  };

  const handleOpenPinnedEditor = () => {
    setPinnedNoteDraft(pinnedNote);
    setPinnedNoteError(null);
    setEditingPinnedNote(true);
  };

  const handleSavePinnedNote = async (noteText: string) => {
    const res = await savePinnedNote(noteText);
    if (!res.ok) {
      setPinnedNoteError(res.error);
      return;
    }
    setPinnedNoteError(null);
    setEditingPinnedNote(false);
  };

  if (!authReady || (!activeGroup && !explicitHome && statsLoading)) {
    return <AppBootSkeleton />;
  }

  if (!activeGroup) {
    return (
      <>
        <GroupsHome
          isSignedIn={isSignedIn}
          isRoomAdmin={isRoomAdmin}
          signingIn={signingIn}
          groupStats={groupStats}
          statsLoading={statsLoading}
          countdown={nextDropCountdown}
          soundEnabled={soundEnabled}
          pwaInstalled={pwa.isInstalled}
          pwaInstallable={pwa.isInstallable}
          pwaIsIOS={pwa.isIOS}
          pwaBannerDismissed={pwa.bannerDismissed}
          onInstallPWA={pwa.install}
          onDismissPWABanner={pwa.dismissBanner}
          onDownloadCalendar={handleDownloadCalendar}
          onToggleSound={toggleSound}
          onSelectGroup={handleSelectGroup}
          onOpenSignIn={() => openSignInModal()}
          onSignOut={() => void handleSignOut()}
        />
        <OfflineIndicator />
        <SignInModal
          open={signInModalOpen}
          reason={authPromptReason}
          pendingAction={pendingBuyerAction}
          signingIn={signingIn}
          error={authError}
          onSignIn={handleSignIn}
          onClose={closeSignInModal}
        />
        <WhatsAppRegistrationModal
          open={whatsAppModalOpen}
          initialNumber={userWhatsapp}
          saving={savingUserWhatsapp}
          onSave={saveUserWhatsapp}
          onSkip={closeWhatsAppModal}
        />
      </>
    );
  }

  return (
    <div className="flex min-h-screen flex-col bg-[#FBFBFB] text-[#18181B]">
      <TopBar
        filter={filter}
        onFilterChange={setFilter}
        availableCount={counts.available}
        claimedCount={counts.claimed}
        cartCount={myClaimedDrops.length}
        unreadDmCount={buyerDirectMessages.unreadCount}
        adminUnreadInboxCount={adminInbox.unreadCount}
        isSignedIn={isSignedIn}
        isRoomAdmin={isRoomAdmin}
        activeRole={activeRole}
        buyerName={buyerName}
        countdown={nextDropCountdown}
        soundEnabled={soundEnabled}
        onToggleSound={toggleSound}
        onGoHome={handleGoHome}
        onOpenDropModal={handleOpenCreateModal}
        onOpenCheckout={() => setCheckoutModalOpen(true)}
        onOpenMessages={() => setBuyerMessagesOpen(true)}
        onOpenAdminInbox={() => setAdminInboxOpen(true)}
        onOpenAdminOrders={() => setAdminOrdersOpen(true)}
        onReturnToAdmin={() => switchViewRole('admin')}
        onFocusName={handleFocusName}
        onOpenSignIn={() => openSignInModal()}
      />

      <PWAInstallBanner
        isInstalled={pwa.isInstalled}
        isInstallable={pwa.isInstallable}
        isIOS={pwa.isIOS}
        dismissed={pwa.bannerDismissed}
        onInstall={pwa.install}
        onDismiss={pwa.dismissBanner}
      />

      <div className="mx-auto flex w-full max-w-5xl flex-1 gap-10 px-4 sm:px-8">
        {/* Main Airy Live Chat & Book Stream */}
        <main className="flex min-w-0 flex-1 flex-col">
          {/* Quiet non-sticky group context bar with 1-tap room switch & alert controls */}
          <div className="flex flex-wrap items-center justify-between gap-2.5 border-b border-zinc-200/60 py-2.5 text-xs text-zinc-500">
            <div className="flex flex-wrap items-center gap-2">
              <button
                type="button"
                onClick={handleGoHome}
                data-testid="back-to-groups-btn"
                className="inline-flex items-center gap-1 font-medium text-zinc-700 transition-colors hover:text-zinc-900 whitespace-nowrap"
              >
                <ArrowLeft className="h-3.5 w-3.5" aria-hidden="true" />
                <span>Groups</span>
              </button>
              <span aria-hidden="true">·</span>
              <div
                role="group"
                aria-label="Quick switch drop room"
                data-testid="inline-room-switcher"
                className="inline-flex items-center gap-1"
              >
                {DROP_GROUPS.map((group) => {
                  const isCurrent = group.id === activeGroup.id;
                  return (
                    <button
                      key={group.id}
                      type="button"
                      aria-pressed={isCurrent}
                      onClick={() => handleSelectGroup(group.id)}
                      className={`rounded-md px-2 py-0.5 text-xs transition-colors whitespace-nowrap ${
                        isCurrent
                          ? 'bg-zinc-900 font-medium text-white'
                          : 'text-zinc-600 hover:bg-zinc-200/70 hover:text-zinc-900'
                      }`}
                    >
                      {group.shortLabel}
                    </button>
                  );
                })}
              </div>
              <span aria-hidden="true" className="hidden sm:inline">
                ·
              </span>
              <span className="hidden sm:inline">{activeGroup.daysLabel}</span>
              {isSignedIn && isRoomAdmin && activeRole === 'admin' && !pinnedNote && !editingPinnedNote && (
                <>
                  <span aria-hidden="true">·</span>
                  <button
                    type="button"
                    onClick={handleOpenPinnedEditor}
                    className="inline-flex items-center gap-1 font-medium text-zinc-700 underline decoration-zinc-300 underline-offset-4 hover:text-zinc-900 whitespace-nowrap"
                  >
                    <Pin className="h-3 w-3" aria-hidden="true" />
                    <span>Pin rules</span>
                  </button>
                </>
              )}
            </div>

            <div className="flex items-center gap-2.5">
              <button
                type="button"
                onClick={() => void handleToggleDropAlerts()}
                aria-pressed={dropAlerts.enabled}
                data-testid="context-drop-alerts-btn"
                title={dropAlerts.enabled ? 'Drop alerts enabled' : 'Notify me when drops start'}
                className={`inline-flex items-center gap-1 rounded-md px-2 py-1 text-xs font-medium transition-colors whitespace-nowrap ${
                  dropAlerts.enabled
                    ? 'bg-emerald-50 text-[#15803D]'
                    : 'text-zinc-600 hover:bg-zinc-100 hover:text-zinc-900'
                }`}
              >
                {dropAlerts.enabled ? (
                  <BellRing className="h-3.5 w-3.5" aria-hidden="true" />
                ) : (
                  <Bell className="h-3.5 w-3.5" aria-hidden="true" />
                )}
                <span>{dropAlerts.enabled ? 'Alerts On' : 'Alerts'}</span>
              </button>

              <button
                type="button"
                onClick={() => handleDownloadCalendar(activeGroup.id)}
                data-testid="context-calendar-btn"
                title="Add Mon/Wed/Fri drop reminder to Calendar"
                className="hidden sm:inline-flex items-center gap-1 rounded-md px-2 py-1 text-xs text-zinc-600 transition-colors hover:bg-zinc-100 hover:text-zinc-900 whitespace-nowrap"
              >
                <CalendarPlus className="h-3.5 w-3.5" aria-hidden="true" />
                <span>Remind</span>
              </button>

              <button
                type="button"
                onClick={() => setMobileDrawerOpen(true)}
                className="font-medium text-zinc-800 underline decoration-zinc-300 underline-offset-4 hover:text-zinc-900 whitespace-nowrap lg:hidden"
              >
                Room &amp; Account
              </button>
            </div>
          </div>

          {/* Pinned Room Rules / Host Announcement */}
          {editingPinnedNote ? (
            <form
              onSubmit={(e) => {
                e.preventDefault();
                void handleSavePinnedNote(pinnedNoteDraft);
              }}
              className="border-b border-zinc-200/70 py-3.5"
            >
              <label
                htmlFor="pinned-room-note"
                className="flex items-center gap-1.5 text-xs font-medium text-zinc-700"
              >
                <Pin className="h-3.5 w-3.5 text-zinc-500" aria-hidden="true" />
                <span>Pinned room rules for {activeGroup.name}</span>
              </label>
              <textarea
                id="pinned-room-note"
                rows={2}
                maxLength={MAX_PINNED_NOTE_LENGTH}
                value={pinnedNoteDraft}
                onChange={(e) => {
                  setPinnedNoteDraft(e.target.value);
                  if (pinnedNoteError) setPinnedNoteError(null);
                }}
                placeholder="e.g. Flat shipping $5 · Claims hold for 15 mins · Bundle up to 4 books"
                className="mt-2 w-full resize-none rounded-lg border border-zinc-300 bg-white px-3 py-2 text-sm text-zinc-900 placeholder:text-zinc-400 focus:border-zinc-900 focus:outline-none"
              />
              {pinnedNoteError && (
                <p role="alert" className="mt-1.5 text-xs text-red-700">
                  {pinnedNoteError}
                </p>
              )}
              <div className="mt-2 flex items-center justify-between gap-3">
                <span className="font-mono text-[11px] tabular-nums text-zinc-400">
                  {pinnedNoteDraft.length}/{MAX_PINNED_NOTE_LENGTH}
                </span>
                <div className="flex items-center gap-2.5">
                  {pinnedNote && (
                    <button
                      type="button"
                      disabled={savingPinnedNote}
                      onClick={() => void handleSavePinnedNote('')}
                      className="min-h-8 text-xs text-zinc-500 hover:text-red-700"
                    >
                      Clear
                    </button>
                  )}
                  <button
                    type="button"
                    disabled={savingPinnedNote}
                    onClick={() => setEditingPinnedNote(false)}
                    className="min-h-8 px-2 text-xs text-zinc-500 hover:text-zinc-900"
                  >
                    Cancel
                  </button>
                  <button
                    type="submit"
                    disabled={savingPinnedNote}
                    className="min-h-8 rounded-lg bg-zinc-900 px-3.5 py-1 text-xs font-medium text-white transition-colors hover:bg-zinc-800 disabled:opacity-60"
                  >
                    {savingPinnedNote ? 'Saving...' : 'Save Note'}
                  </button>
                </div>
              </div>
            </form>
          ) : pinnedNote ? (
            <div
              data-testid="pinned-room-note"
              className="flex items-start justify-between gap-4 border-b border-zinc-200/70 bg-white/75 py-3"
            >
              <div className="flex min-w-0 items-start gap-2.5">
                <Pin
                  className="mt-0.5 h-3.5 w-3.5 shrink-0 text-zinc-400"
                  aria-hidden="true"
                />
                <p className="text-xs sm:text-[13px] leading-relaxed text-zinc-700 whitespace-pre-line break-words">
                  {pinnedNote}
                </p>
              </div>
              {isSignedIn && isRoomAdmin && activeRole === 'admin' && (
                <button
                  type="button"
                  onClick={handleOpenPinnedEditor}
                  className="text-xs text-zinc-500 underline decoration-zinc-300 underline-offset-4 hover:text-zinc-900 whitespace-nowrap shrink-0"
                >
                  Edit
                </button>
              )}
            </div>
          ) : null}

          {/* Clean Hairline Book Search Bar & Age Group Filter (non-sticky) */}
          {hasHydrated && roomActive && (
            <>
              <div className="flex items-center gap-2.5 border-b border-zinc-200/60 py-2">
                <Search className="h-3.5 w-3.5 shrink-0 text-zinc-400" aria-hidden="true" />
                <label htmlFor="book-search-input" className="sr-only">
                  Search books by title, author, or age group
                </label>
                <input
                  id="book-search-input"
                  type="search"
                  value={searchQuery}
                  onChange={(e) => setSearchQuery(e.target.value)}
                  placeholder="Search books by title, author, or age..."
                  className="min-h-8 w-full bg-transparent text-xs sm:text-sm text-zinc-900 placeholder:text-zinc-400 focus:outline-none"
                />
                {searchQuery.trim() && (
                  <div className="flex items-center gap-2 shrink-0">
                    <span className="font-mono text-[11px] tabular-nums text-zinc-400 whitespace-nowrap">
                      {visibleItems.length} {visibleItems.length === 1 ? 'match' : 'matches'}
                    </span>
                    <button
                      type="button"
                      onClick={() => setSearchQuery('')}
                      aria-label="Clear book search"
                      className="flex h-7 w-7 items-center justify-center rounded-md text-zinc-400 hover:bg-zinc-100 hover:text-zinc-900"
                    >
                      <X className="h-3.5 w-3.5" aria-hidden="true" />
                    </button>
                  </div>
                )}
              </div>

              <div
                role="group"
                aria-label="Filter books by age group"
                data-testid="age-filter-bar"
                className="flex items-center gap-1 overflow-x-auto border-b border-zinc-200/60 py-2"
              >
                <span className="mr-1.5 text-[11px] font-medium text-zinc-400 whitespace-nowrap shrink-0">
                  Age:
                </span>
                {(['all', ...AGE_GROUPS.filter((g): g is Exclude<typeof g, ''> => Boolean(g))] as AgeGroupFilter[]).map(
                  (option) => {
                    const isSelected = ageGroupFilter === option;
                    return (
                      <button
                        key={option}
                        type="button"
                        aria-pressed={isSelected}
                        data-testid={`age-filter-${option}`}
                        onClick={() => setAgeGroupFilter(option)}
                        className={`min-h-8 rounded-md px-2.5 py-1 text-xs transition-colors whitespace-nowrap shrink-0 ${
                          isSelected
                            ? 'bg-zinc-900 font-medium text-white'
                            : 'text-zinc-600 hover:bg-zinc-100 hover:text-zinc-900'
                        }`}
                      >
                        {option === 'all' ? 'All ages' : AGE_GROUP_LABELS[option].short}
                      </button>
                    );
                  }
                )}
              </div>
            </>
          )}

          {/* Subtle non-blocking feedback notice */}
          {(feedback || alertNotice) && (
            <div
              role="status"
              aria-live="polite"
              className={`mt-5 flex items-center justify-between gap-4 rounded-xl border px-4 py-3 text-sm ${
                feedback?.tone === 'error'
                  ? 'border-red-200 bg-red-50/70 text-red-800'
                  : feedback?.tone === 'success'
                    ? 'border-emerald-200 bg-emerald-50/70 text-[#15803D]'
                    : 'border-zinc-200 bg-white text-zinc-700'
              }`}
            >
              <span>{feedback ? feedback.message : alertNotice}</span>
              <button
                type="button"
                onClick={() => {
                  if (feedback) dismissFeedback();
                  if (alertNotice) setAlertNotice(null);
                }}
                aria-label="Dismiss notification"
                className="flex h-8 w-8 items-center justify-center rounded-md opacity-70 hover:opacity-100"
              >
                <X className="h-3.5 w-3.5" aria-hidden="true" />
              </button>
            </div>
          )}

          {/* Darker Recessed Chat Viewport (visually distinct from page background) */}
          <section
            aria-label="Live drop chat"
            data-testid="chat-viewport"
            className="mt-4 mb-4 sm:mb-6 flex flex-1 flex-col rounded-2xl border border-zinc-300/75 bg-[#EAE7E1] shadow-[inset_0_1px_2px_rgba(24,24,27,0.04)]"
          >
            {/* Feed Stream */}
            <div data-testid="live-feed" className="flex-1 px-3 py-5 sm:px-5 sm:py-6">
              {!hasHydrated ? (
                <FeedLoadingSkeleton groupName={activeGroup.name} />
            ) : !roomActive ? (
              <div className="flex min-h-[46vh] flex-col items-center justify-center py-16 text-center">
                <p className="text-xs text-zinc-500">
                  {activeGroup.name} · {activeGroup.daysLabel}
                </p>
                <h1 className="mt-2 font-display text-2xl font-medium text-zinc-900 text-balance">
                  Waiting for the host to open {activeGroup.name}
                </h1>
                <p className="mt-2 max-w-sm text-sm leading-relaxed text-zinc-500">
                  As soon as the admin signs in and opens this group, live books and chat will appear here.
                </p>
                {!isSignedIn && (
                  <button
                    type="button"
                    onClick={() =>
                      openSignInModal(
                        `Sign in with Google to open ${activeGroup.name} as host or join as a buyer.`
                      )
                    }
                    className="mt-6 min-h-10 rounded-lg bg-zinc-900 px-5 py-2 text-sm font-medium text-white transition-colors hover:bg-zinc-800"
                  >
                    Sign in with Google
                  </button>
                )}
              </div>
            ) : visibleItems.length === 0 ? (
              <div className="flex min-h-[46vh] flex-col items-center justify-center py-16 text-center">
                <p className="text-xs text-zinc-500">
                  {activeGroup.name} · {activeGroup.daysLabel}
                </p>
                <h1 className="mt-2 font-display text-2xl font-medium text-zinc-900 text-balance">
                  {searchQuery.trim()
                    ? `No books matching "${searchQuery.trim()}"`
                    : ageGroupFilter !== 'all'
                      ? `No ${ageGroupFilter} books right now`
                      : filter === 'available'
                        ? 'No available books right now'
                        : filter === 'claimed'
                          ? 'No claimed books yet'
                          : `${activeGroup.name} is ready`}
                </h1>
                <p className="mt-2 max-w-sm text-sm leading-relaxed text-zinc-500">
                  {searchQuery.trim() || ageGroupFilter !== 'all'
                    ? 'Try another age group or clear your filters to view every book in the room.'
                    : filter === 'all'
                      ? activeRole === 'admin'
                        ? 'Post a book live into chat or prepare drafts in the right rail ahead of the drop.'
                        : 'Stay tuned. Live books posted by the host will appear here. First buyer to click Buy Now claims the book.'
                      : 'Switch back to Live Feed to follow the conversation and upcoming drops.'}
                </p>

                <div className="mt-6 flex flex-wrap items-center justify-center gap-3">
                  {searchQuery.trim() || ageGroupFilter !== 'all' ? (
                    <button
                      type="button"
                      onClick={() => {
                        setSearchQuery('');
                        setAgeGroupFilter('all');
                      }}
                      className="min-h-10 rounded-lg border border-zinc-300 bg-white px-4 py-2 text-sm font-medium text-zinc-800 hover:border-zinc-400"
                    >
                      {searchQuery.trim() && ageGroupFilter !== 'all'
                        ? 'Clear Filters'
                        : ageGroupFilter !== 'all'
                          ? 'Show All Ages'
                          : 'Clear Search'}
                    </button>
                  ) : filter !== 'all' ? (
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
                    const uploadedVideoUrl = item.videoId
                      ? videoCache[item.videoId]
                      : undefined;
                    const dropDelivery =
                      item.status === 'claimed' && item.claimedById
                        ? deliveries.find(
                            (d) =>
                              d.dropId === item.id &&
                              d.buyerId === item.claimedById
                          ) ?? null
                        : null;

                    return (
                      <ProductDropCard
                        key={item.id}
                        drop={item}
                        groupName={activeGroup.name}
                        isNewArrival={arrivingIds.has(item.id)}
                        uploadedPhotoUrl={uploadedPhotoUrl}
                        uploadedVideoUrl={uploadedVideoUrl}
                        waitlist={dropWaitlist}
                        deliveryDetails={dropDelivery}
                        deliveryDefaults={effectiveDeliveryDefaults}
                        myClaimedDrops={myClaimedDrops}
                        userWhatsapp={userWhatsapp}
                        hostWhatsapp={hostWhatsapp}
                        nowMs={nowMs}
                        isSignedIn={isSignedIn}
                        activeRole={activeRole}
                        isRoomAdmin={isRoomAdmin}
                        clientId={clientId}
                        buyerName={buyerName}
                        isClaiming={claimingDropId === item.id}
                        isReleasing={releasingDropId === item.id}
                        isRemoving={removingDropId === item.id}
                        isWaitlistBusy={waitlistBusyDropId === item.id}
                        isSavingDelivery={savingDeliveryDropId === item.id}
                        onClaim={claimProduct}
                        onReleaseClaim={releaseOwnClaim}
                        onOpenCheckout={() => setCheckoutModalOpen(true)}
                        onJoinWaitlist={joinWaitlist}
                        onLeaveWaitlist={leaveWaitlist}
                        onSaveDeliveryDetails={saveDeliveryDetails}
                        onConfirmSale={confirmSale}
                        onPromoteNext={promoteWaitlistNext}
                        onEdit={handleOpenEditModal}
                        onRelist={relistProduct}
                        onRemove={removeProduct}
                        onSwitchToBuyerPreview={() => switchViewRole('buyer')}
                        onRequireSignIn={(reason, pending) =>
                          openSignInModal(reason, pending)
                        }
                        onSelectCustomer={handleOpenCustomerProfile}
                      />
                    );
                  }

                  if (item.kind === 'notice') {
                    const isNoticeArriving = arrivingIds.has(item.id);
                    return (
                      <div
                        key={item.id}
                        data-anim={isNoticeArriving ? 'arriving' : 'idle'}
                        className={`flex items-center gap-3 px-2 py-1 text-xs text-zinc-600 ${
                          isNoticeArriving ? 'animate-aire-chat-arrive' : ''
                        }`}
                      >
                        <span
                          className="h-px flex-1 bg-zinc-300/90"
                          aria-hidden="true"
                        />
                        <span className="text-center">{item.text}</span>
                        <span
                          className="h-px flex-1 bg-zinc-300/90"
                          aria-hidden="true"
                        />
                      </div>
                    );
                  }

                  const isMine = isSignedIn && item.authorId === clientId;
                  const isAdminMsg = item.authorRole === 'admin';
                  const canDeleteMsg =
                    isSignedIn &&
                    ((activeRole === 'admin' && isRoomAdmin) || isMine);
                  const isConfirmingMsgDelete = confirmDeleteMsgId === item.id;
                  const isDeletingMsg = deletingMessageId === item.id;
                  const isMsgArriving = arrivingIds.has(item.id);
                  const contextualDrop =
                    isSignedIn && isRoomAdmin && activeRole === 'admin'
                      ? findContextualDropForMessage(items, item.id)
                      : null;
                  const canAdminAssign =
                    isSignedIn &&
                    isRoomAdmin &&
                    activeRole === 'admin' &&
                    availableDrops.length > 0 &&
                    Boolean(item.authorId);
                  const isAssignPickerOpen = assigningMsgId === item.id && canAdminAssign;
                  const selectedAssignDrop =
                    availableDrops.find((d) => d.id === assignSelectedDropId) ??
                    contextualDrop ??
                    availableDrops[availableDrops.length - 1] ??
                    null;

                  const bubbleSurfaceClass = isAdminMsg
                    ? `border-amber-300/85 bg-gradient-to-br from-[#FFFDF8] via-[#FFF9EA] to-[#FDF1D6] shadow-[0_3px_12px_-3px_rgba(180,83,9,0.16),inset_0_1px_0_rgba(255,255,255,0.95)] hover:shadow-[0_6px_18px_-4px_rgba(180,83,9,0.22),inset_0_1px_0_rgba(255,255,255,0.95)] ${
                        isMine
                          ? 'border-r-[3px] border-r-amber-500/90'
                          : 'border-l-[3px] border-l-amber-500/90'
                      }`
                    : isMine
                      ? 'border-emerald-300/80 border-r-[3px] border-r-emerald-600/80 bg-gradient-to-br from-[#FAFFFC] via-[#F2FBF5] to-[#E8F6ED] shadow-[0_3px_12px_-3px_rgba(21,128,61,0.13),inset_0_1px_0_rgba(255,255,255,0.95)] hover:shadow-[0_6px_18px_-4px_rgba(21,128,61,0.18),inset_0_1px_0_rgba(255,255,255,0.95)]'
                      : 'border-zinc-200/95 border-l-[3px] border-l-zinc-400/75 bg-gradient-to-br from-white via-white to-[#FAF8F4] shadow-[0_3px_12px_-3px_rgba(24,24,27,0.10),inset_0_1px_0_rgba(255,255,255,1)] hover:shadow-[0_6px_18px_-4px_rgba(24,24,27,0.14),inset_0_1px_0_rgba(255,255,255,1)]';

                  return (
                    <div
                      key={item.id}
                      data-testid="chat-message"
                      data-role={item.authorRole}
                      className={`group flex max-w-xl flex-col ${isMine ? 'items-end' : 'items-start'}`}
                    >
                      {/* Unboxed author metadata sits cleanly above the message text bubble */}
                      <div className="mb-1 flex flex-wrap items-center gap-x-2 gap-y-0.5 px-1 text-[11px] text-zinc-600">
                        {isSignedIn && isRoomAdmin && activeRole === 'admin' && item.authorId ? (
                          <button
                            type="button"
                            data-testid="clickable-customer-name"
                            onClick={() =>
                              handleOpenCustomerProfile({
                                userId: item.authorId,
                                displayName: item.authorName,
                                initialTab: 'history',
                              })
                            }
                            title={`View ${item.authorName}'s purchase history & send private message`}
                            className="font-semibold text-zinc-900 underline decoration-zinc-400/70 decoration-dotted underline-offset-4 transition-colors hover:text-zinc-950 hover:decoration-zinc-900 hover:decoration-solid"
                          >
                            {item.authorName}
                          </button>
                        ) : (
                          <span className="font-semibold text-zinc-900">
                            {item.authorName}
                          </span>
                        )}
                        {isAdminMsg && (
                          <>
                            <span aria-hidden="true">·</span>
                            <span className="font-medium text-amber-800">Admin</span>
                          </>
                        )}
                        {isMine && (
                          <>
                            <span aria-hidden="true">·</span>
                            <span className={isAdminMsg ? 'font-medium text-amber-700' : 'font-medium text-[#15803D]'}>
                              You
                            </span>
                          </>
                        )}
                        <span aria-hidden="true">·</span>
                        <span className="tabular-nums text-zinc-500">
                          {formatTime(item.createdAt)}
                        </span>

                        {canDeleteMsg && (
                          <span className="inline-flex items-center gap-2.5 pl-1">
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
                                  className="text-[11px] font-medium text-red-700 underline decoration-red-300 underline-offset-4 hover:text-red-800 disabled:opacity-60"
                                >
                                  {isDeletingMsg ? 'Removing...' : 'Remove'}
                                </button>
                                <button
                                  type="button"
                                  disabled={isDeletingMsg}
                                  onClick={() => setConfirmDeleteMsgId(null)}
                                  className="text-[11px] text-zinc-500 hover:text-zinc-900"
                                >
                                  Cancel
                                </button>
                              </>
                            ) : (
                              <button
                                type="button"
                                onClick={() => setConfirmDeleteMsgId(item.id)}
                                aria-label={`Delete message from ${item.authorName}`}
                                className="text-[11px] text-zinc-500 transition-opacity hover:text-red-700 sm:opacity-0 sm:group-hover:opacity-100 sm:focus-visible:opacity-100"
                              >
                                Delete
                              </button>
                            )}
                          </span>
                        )}
                      </div>

                      {/* Luminous highlight wraps ONLY the message text + tiny admin assign tick beside it */}
                      <div
                        className={`flex max-w-full items-center gap-1.5 ${
                          isMine ? 'flex-row-reverse' : 'flex-row'
                        }`}
                      >
                        <p
                          data-testid="chat-message-bubble"
                          data-anim={isMsgArriving ? 'arriving' : 'idle'}
                          className={`w-fit max-w-[85vw] sm:max-w-[440px] rounded-2xl border px-3.5 py-2 text-[15px] leading-relaxed text-zinc-800 break-words transition-[transform,box-shadow,border-color] duration-200 hover:-translate-y-px ${
                            isMine ? 'rounded-tr-sm' : 'rounded-tl-sm'
                          } ${bubbleSurfaceClass} ${
                            isMsgArriving ? 'animate-aire-chat-arrive' : ''
                          }`}
                        >
                          {item.text}
                        </p>

                        {canAdminAssign && (
                          <button
                            type="button"
                            data-testid="admin-assign-tick"
                            onClick={() => {
                              if (isAssignPickerOpen) {
                                setAssigningMsgId(null);
                                return;
                              }
                              const defaultDrop =
                                contextualDrop ??
                                availableDrops[availableDrops.length - 1];
                              setAssignSelectedDropId(defaultDrop?.id ?? '');
                              setAssigningMsgId(item.id);
                            }}
                            title={
                              contextualDrop
                                ? `Assign "${contextualDrop.title}" to ${item.authorName}`
                                : `Assign a book to ${item.authorName}`
                            }
                            aria-label={`Assign book to ${item.authorName}`}
                            aria-expanded={isAssignPickerOpen}
                            className={`flex h-5 w-5 shrink-0 items-center justify-center rounded-full border transition-colors ${
                              isAssignPickerOpen
                                ? 'border-[#15803D] bg-[#15803D] text-white'
                                : 'border-emerald-300/90 bg-white/90 text-[#15803D] hover:border-[#15803D] hover:bg-[#15803D] hover:text-white'
                            }`}
                          >
                            <Check className="h-3 w-3 stroke-[2.5]" aria-hidden="true" />
                          </button>
                        )}
                      </div>

                      {/* Compact inline admin book-assignment confirm bar */}
                      {isAssignPickerOpen && selectedAssignDrop && (
                        <div
                          data-testid="admin-assign-popover"
                          className="mt-1.5 flex flex-wrap items-center gap-2 rounded-xl border border-emerald-200/90 bg-white px-2.5 py-1.5 text-xs shadow-sm"
                        >
                          {availableDrops.length === 1 ? (
                            <span className="text-zinc-700">
                              Assign <span className="font-medium text-zinc-900">{selectedAssignDrop.title}</span> to{' '}
                              <span className="font-medium text-zinc-900">{item.authorName}</span>?
                            </span>
                          ) : (
                            <label className="flex items-center gap-1.5 text-zinc-600">
                              <span className="whitespace-nowrap">Assign to {item.authorName}:</span>
                              <select
                                value={selectedAssignDrop.id}
                                onChange={(e) => setAssignSelectedDropId(e.target.value)}
                                className="max-w-[180px] rounded-md border border-zinc-200 bg-zinc-50 px-1.5 py-0.5 text-xs font-medium text-zinc-900 focus:border-zinc-900 focus:outline-none"
                              >
                                {availableDrops.map((d) => (
                                  <option key={d.id} value={d.id}>
                                    {d.title} ({formatPrice(d.price, d.currency)})
                                  </option>
                                ))}
                              </select>
                            </label>
                          )}

                          <div className="flex items-center gap-1.5">
                            <button
                              type="button"
                              disabled={assigningDropId === selectedAssignDrop.id}
                              onClick={async () => {
                                const ok = await assignDropToUser({
                                  drop: selectedAssignDrop,
                                  targetUserId: item.authorId,
                                  targetUserName: item.authorName,
                                });
                                if (ok) {
                                  setAssigningMsgId(null);
                                }
                              }}
                              className="inline-flex items-center gap-1 rounded-md bg-[#15803D] px-2 py-0.5 text-[11px] font-medium text-white transition-colors hover:bg-emerald-800 disabled:opacity-60 whitespace-nowrap"
                            >
                              <Check className="h-3 w-3" aria-hidden="true" />
                              <span>
                                {assigningDropId === selectedAssignDrop.id
                                  ? 'Assigning...'
                                  : 'Assign'}
                              </span>
                            </button>
                            <button
                              type="button"
                              onClick={() => setAssigningMsgId(null)}
                              className="px-1 py-0.5 text-[11px] text-zinc-500 hover:text-zinc-900"
                            >
                              Cancel
                            </button>
                          </div>
                        </div>
                      )}
                    </div>
                  );
                })}
                <div ref={feedEndRef} className="h-4 scroll-mb-24" />
              </div>
            )}
          </div>

          {/* Persistent 1-tap Sticky Cart Bar whenever buyer has reserved books */}
          {roomActive && isSignedIn && myClaimedDrops.length > 0 && (
            <StickyCartBar
              groupName={activeGroup.name}
              buyerName={buyerName || currentDisplayName}
              userWhatsapp={userWhatsapp}
              hostWhatsapp={hostWhatsapp}
              deliveryDefaults={effectiveDeliveryDefaults}
              claimedDrops={myClaimedDrops}
              nowMs={nowMs}
              onOpenCheckout={() => setCheckoutModalOpen(true)}
            />
          )}

          <ChatComposer
            disabled={!roomActive}
            isSignedIn={isSignedIn}
            onRequireSignIn={() =>
              openSignInModal('Sign in with Google to send messages in chat.')
            }
            placeholder={
              activeRole === 'admin'
                ? `Write a message to ${activeGroup.name}...`
                : 'Ask about a book or say hello...'
            }
            onSendMessage={sendChat}
          />
          </section>
        </main>

        {/* Quiet Desktop Architectural Right Rail */}
        <aside
          aria-label="Room controls and available books"
          className="hidden w-[290px] shrink-0 border-l border-zinc-200/70 py-8 pl-8 lg:block"
        >
          <div className="sticky top-24">
            <RightRail
              activeGroup={activeGroup}
              isSignedIn={isSignedIn}
              signingIn={signingIn}
              isRoomAdmin={isRoomAdmin}
              activeRole={activeRole}
              displayName={currentDisplayName}
              userWhatsapp={userWhatsapp}
              hostWhatsapp={hostWhatsapp}
              deliveryDefaults={effectiveDeliveryDefaults}
              savingUserWhatsapp={savingUserWhatsapp}
              savingHostWhatsapp={savingHostWhatsapp}
              availableDrops={availableDrops}
              myClaimedDrops={myClaimedDrops}
              drafts={drafts}
              publishingDraftId={publishingDraftId}
              adminUnreadInboxCount={adminInbox.unreadCount}
              dropAlertsEnabled={dropAlerts.enabled}
              pwaInstalled={pwa.isInstalled}
              pwaInstallable={pwa.isInstallable}
              pwaIsIOS={pwa.isIOS}
              nameInputRef={desktopNameRef}
              onSelectGroup={handleSelectGroup}
              onGoHome={handleGoHome}
              onToggleDropAlerts={() => void handleToggleDropAlerts()}
              onDownloadCalendar={handleDownloadCalendar}
              onInstallPWA={pwa.install}
              onDisplayNameChange={updateDisplayName}
              onSaveUserWhatsapp={saveUserWhatsapp}
              onSaveHostWhatsapp={saveHostWhatsapp}
              onOpenWhatsAppModal={openWhatsAppModal}
              onOpenCheckout={() => setCheckoutModalOpen(true)}
              onOpenAdminInbox={() => setAdminInboxOpen(true)}
              onOpenAdminOrders={() => setAdminOrdersOpen(true)}
              onSwitchRole={switchViewRole}
              onJumpToDrop={handleJumpToDrop}
              onOpenAddDraft={handleOpenAddDraftModal}
              onEditDraft={handleOpenEditDraftModal}
              onPublishDraft={(draft) => void publishDraft(draft)}
              onDeleteDraft={(draft) => void deleteDraft(draft)}
              onClearLiveRoom={clearLiveRoom}
              onSignIn={() => openSignInModal()}
              onSignOut={handleSignOut}
            />
          </div>
        </aside>
      </div>

      {/* Mobile Room Drawer */}
      {mobileDrawerOpen && (
        <div
          className="animate-aire-backdrop fixed inset-0 z-50 flex justify-end bg-zinc-950/25 backdrop-blur-[2px] lg:hidden"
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
            className="animate-aire-drawer-right h-full w-full max-w-xs overflow-y-auto bg-[#FBFBFB] p-6 shadow-xl"
          >
            <div className="mb-6 flex items-center justify-between border-b border-zinc-200/70 pb-4">
              <span className="font-display text-xl font-medium text-zinc-900">
                {activeGroup.name}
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
              activeGroup={activeGroup}
              isSignedIn={isSignedIn}
              signingIn={signingIn}
              isRoomAdmin={isRoomAdmin}
              activeRole={activeRole}
              displayName={currentDisplayName}
              userWhatsapp={userWhatsapp}
              hostWhatsapp={hostWhatsapp}
              deliveryDefaults={effectiveDeliveryDefaults}
              savingUserWhatsapp={savingUserWhatsapp}
              savingHostWhatsapp={savingHostWhatsapp}
              availableDrops={availableDrops}
              myClaimedDrops={myClaimedDrops}
              drafts={drafts}
              publishingDraftId={publishingDraftId}
              adminUnreadInboxCount={adminInbox.unreadCount}
              dropAlertsEnabled={dropAlerts.enabled}
              pwaInstalled={pwa.isInstalled}
              pwaInstallable={pwa.isInstallable}
              pwaIsIOS={pwa.isIOS}
              nameInputRef={mobileNameRef}
              onSelectGroup={handleSelectGroup}
              onGoHome={handleGoHome}
              onToggleDropAlerts={() => void handleToggleDropAlerts()}
              onDownloadCalendar={handleDownloadCalendar}
              onInstallPWA={pwa.install}
              onDisplayNameChange={updateDisplayName}
              onSaveUserWhatsapp={saveUserWhatsapp}
              onSaveHostWhatsapp={saveHostWhatsapp}
              onOpenWhatsAppModal={() => {
                setMobileDrawerOpen(false);
                openWhatsAppModal();
              }}
              onOpenCheckout={() => {
                setMobileDrawerOpen(false);
                setCheckoutModalOpen(true);
              }}
              onOpenAdminInbox={() => {
                setMobileDrawerOpen(false);
                setAdminInboxOpen(true);
              }}
              onOpenAdminOrders={() => {
                setMobileDrawerOpen(false);
                setAdminOrdersOpen(true);
              }}
              onSwitchRole={switchViewRole}
              onJumpToDrop={handleJumpToDrop}
              onOpenAddDraft={handleOpenAddDraftModal}
              onEditDraft={handleOpenEditDraftModal}
              onPublishDraft={(draft) => {
                setMobileDrawerOpen(false);
                void publishDraft(draft);
              }}
              onDeleteDraft={(draft) => void deleteDraft(draft)}
              onClearLiveRoom={() => {
                void clearLiveRoom();
                setMobileDrawerOpen(false);
              }}
              onSignIn={() => {
                setMobileDrawerOpen(false);
                openSignInModal();
              }}
              onSignOut={() => {
                setMobileDrawerOpen(false);
                void handleSignOut();
              }}
            />
          </div>
        </div>
      )}

      {/* Admin Drop / Draft / Edit Book Modal */}
      <DropProductModal
        open={dropModalOpen}
        editingDrop={editingDrop}
        editingDraft={editingDraft}
        defaultSaveAsDraft={defaultSaveAsDraft}
        existingPhotoUrl={
          editingDrop?.photoId
            ? photoCache[editingDrop.photoId]
            : editingDraft?.photoId
              ? photoCache[editingDraft.photoId]
              : undefined
        }
        existingVideoUrl={
          editingDrop?.videoId
            ? videoCache[editingDrop.videoId]
            : editingDraft?.videoId
              ? videoCache[editingDraft.videoId]
              : undefined
        }
        defaultCurrency={preferredCurrency}
        onClose={handleCloseDropModal}
        onSubmitDrop={handleSubmitBookModal}
        onSaveDraft={handleSaveDraftModal}
        onPublishEditedDraft={handlePublishEditedDraft}
      />

      {/* Lightweight Guest Sign-In & Instant Claim Modal */}
      <SignInModal
        open={signInModalOpen}
        reason={authPromptReason}
        pendingAction={pendingBuyerAction}
        signingIn={signingIn}
        error={authError}
        onSignIn={handleSignIn}
        onClose={closeSignInModal}
      />

      {/* Unified Multi-Book Quick Checkout & WhatsApp Modal */}
      <QuickCheckoutModal
        open={checkoutModalOpen}
        groupName={activeGroup.name}
        buyerName={buyerName || currentDisplayName}
        userWhatsapp={userWhatsapp}
        hostWhatsapp={hostWhatsapp}
        claimedDrops={myClaimedDrops}
        deliveries={deliveries}
        deliveryDefaults={effectiveDeliveryDefaults}
        nowMs={nowMs}
        savingCartDelivery={savingCartDelivery}
        releasingDropId={releasingDropId}
        onSaveCartDelivery={saveCartDeliveryDetails}
        onReleaseClaim={releaseOwnClaim}
        onClose={() => setCheckoutModalOpen(false)}
      />

      {/* Post-Login WhatsApp Registration Completion Modal */}
      <WhatsAppRegistrationModal
        open={whatsAppModalOpen}
        initialNumber={userWhatsapp}
        saving={savingUserWhatsapp}
        onSave={saveUserWhatsapp}
        onSkip={closeWhatsAppModal}
      />

      {/* Admin Customer Purchase History & Private Chat Drawer */}
      <CustomerProfileModal
        customer={selectedCustomer}
        historyLoading={adminCustomerInspector.historyLoading}
        historyError={adminCustomerInspector.historyError}
        summary={adminCustomerInspector.summary}
        customerWhatsapp={adminCustomerInspector.customerWhatsapp}
        latestDelivery={adminCustomerInspector.latestDelivery}
        roomChatMessages={roomChatMessages}
        directMessages={adminCustomerInspector.directMessages}
        messagesLoading={adminCustomerInspector.messagesLoading}
        sendingMessage={adminCustomerInspector.sendingMessage}
        deletingMessageId={adminCustomerInspector.deletingMessageId}
        nowMs={nowMs}
        onSendPrivateMessage={adminCustomerInspector.sendPrivateMessage}
        onDeletePrivateMessage={adminCustomerInspector.deletePrivateMessage}
        onOpenMessagesTab={adminInbox.markThreadRead}
        onClose={() => setSelectedCustomer(null)}
      />

      {/* Buyer Private Messages Inbox with Host */}
      <BuyerMessagesModal
        open={buyerMessagesOpen}
        messages={buyerDirectMessages.messages}
        loading={buyerDirectMessages.loading}
        sending={buyerDirectMessages.sending}
        onMarkAsRead={buyerDirectMessages.markAsRead}
        onSendMessage={buyerDirectMessages.sendMessage}
        onClose={() => setBuyerMessagesOpen(false)}
      />

      {/* Admin Central Private Inbox */}
      <AdminInboxModal
        open={adminInboxOpen}
        threads={adminInbox.threads}
        loading={adminInbox.loading}
        unreadCount={adminInbox.unreadCount}
        onSelectThread={(thread) => {
          setAdminInboxOpen(false);
          handleOpenCustomerProfile({
            userId: thread.customerId,
            displayName: thread.customerName,
            initialTab: 'messages',
          });
        }}
        onClose={() => setAdminInboxOpen(false)}
      />

      {/* Admin Orders & Fulfillment Board */}
      <AdminOrdersModal
        open={adminOrdersOpen}
        orders={adminOrders.orders}
        loading={adminOrders.loading}
        error={adminOrders.error}
        busyKey={adminOrders.busyKey}
        onRefresh={adminOrders.refresh}
        onUpdateItemFulfillment={adminOrders.updateItemFulfillment}
        onBulkUpdateCustomerOrder={adminOrders.bulkUpdateOrderFulfillment}
        onRelistOrderItem={adminOrders.relistOrderItem}
        onSelectCustomer={handleOpenCustomerProfile}
        onClose={() => setAdminOrdersOpen(false)}
      />

      <OfflineIndicator />
    </div>
  );
}
