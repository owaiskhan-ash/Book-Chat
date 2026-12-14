import { Mail, Package, ShoppingBag, Volume2, VolumeX } from 'lucide-react';
import { BrandMark } from './BrandMark';
import type { FeedFilter, UserRole } from '../shared/dropEngine';
import type { ScheduledDropCountdown } from '../shared/dropSchedule';

interface TopBarProps {
  filter: FeedFilter;
  onFilterChange: (filter: FeedFilter) => void;
  availableCount: number;
  claimedCount: number;
  cartCount?: number;
  unreadDmCount?: number;
  adminUnreadInboxCount?: number;
  isSignedIn: boolean;
  isRoomAdmin: boolean;
  activeRole: UserRole;
  buyerName: string;
  countdown: ScheduledDropCountdown;
  soundEnabled: boolean;
  onToggleSound: () => void;
  onGoHome: () => void;
  onOpenDropModal: () => void;
  onOpenCheckout?: () => void;
  onOpenMessages?: () => void;
  onOpenAdminInbox?: () => void;
  onOpenAdminOrders?: () => void;
  onReturnToAdmin: () => void;
  onFocusName: () => void;
  onOpenSignIn: () => void;
}

export function TopBar({
  filter,
  onFilterChange,
  availableCount,
  claimedCount,
  cartCount = 0,
  unreadDmCount = 0,
  adminUnreadInboxCount = 0,
  isSignedIn,
  isRoomAdmin,
  activeRole,
  buyerName,
  countdown,
  soundEnabled,
  onToggleSound,
  onGoHome,
  onOpenDropModal,
  onOpenCheckout,
  onOpenMessages,
  onOpenAdminInbox,
  onOpenAdminOrders,
  onReturnToAdmin,
  onFocusName,
  onOpenSignIn,
}: TopBarProps) {
  const navItems: {
    id: FeedFilter;
    label: string;
    mobileLabel: string;
    count?: number;
  }[] = [
    { id: 'all', label: 'Live Feed', mobileLabel: 'Feed' },
    { id: 'available', label: 'Available', mobileLabel: 'Available', count: availableCount },
    { id: 'claimed', label: 'Claimed', mobileLabel: 'Claimed', count: claimedCount },
  ];

  const showBuyerCartAction =
    isSignedIn && activeRole === 'buyer' && !isRoomAdmin && cartCount > 0 && Boolean(onOpenCheckout);

  const handlePrimaryAction = () => {
    if (!isSignedIn) {
      onOpenSignIn();
      return;
    }
    if (activeRole === 'admin') {
      onOpenDropModal();
      return;
    }
    if (isRoomAdmin) {
      onReturnToAdmin();
      return;
    }
    if (cartCount > 0 && onOpenCheckout) {
      onOpenCheckout();
      return;
    }
    onFocusName();
  };

  const primaryLabel = !isSignedIn
    ? 'Sign In'
    : activeRole === 'admin'
      ? 'Drop Book'
      : isRoomAdmin
        ? 'Back to Admin'
        : cartCount > 0
          ? `Cart (${cartCount})`
          : buyerName.trim()
            ? 'Account'
            : 'Set Name';

  const mobilePrimaryLabel = !isSignedIn
    ? 'Sign In'
    : activeRole === 'admin'
      ? 'Drop'
      : isRoomAdmin
        ? 'Admin'
        : cartCount > 0
          ? `Cart (${cartCount})`
          : 'Account';

  const isQuietAccountButton =
    isSignedIn && activeRole === 'buyer' && !isRoomAdmin && cartCount === 0;

  return (
    <header className="sticky top-0 z-30 border-b border-zinc-200/80 bg-[#FBFBFB]/92 backdrop-blur-sm">
      <div className="mx-auto flex h-12 md:h-16 max-w-5xl items-center justify-between gap-2.5 sm:gap-6 px-4 sm:px-8">
        {/* Zone 1: Brand wordmark */}
        <a
          href="/"
          onClick={(e) => {
            e.preventDefault();
            onGoHome();
          }}
          aria-label="Book Store for tiny reader, all drop groups"
          className="inline-flex items-center shrink-0 focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-zinc-900"
        >
          <BrandMark />
        </a>

        {/* Zone 2: Concise single-line navigation links */}
        <nav
          aria-label="Feed filters"
          className="flex items-center gap-3.5 sm:gap-6"
        >
          {navItems.map((item) => {
            const isActive = filter === item.id;
            return (
              <button
                key={item.id}
                type="button"
                onClick={() => onFilterChange(item.id)}
                aria-current={isActive ? 'page' : undefined}
                className={`relative py-1.5 md:py-2 text-[13px] sm:text-sm transition-colors duration-150 whitespace-nowrap shrink-0 focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-zinc-900 ${
                  isActive
                    ? 'font-medium text-zinc-900'
                    : 'font-normal text-zinc-500 hover:text-zinc-900'
                }`}
              >
                <span className="sm:hidden">{item.mobileLabel}</span>
                <span className="hidden sm:inline">{item.label}</span>
                {typeof item.count === 'number' && (
                  <span className="ml-1 sm:ml-1.5 font-mono text-[11px] sm:text-xs tabular-nums text-zinc-400">
                    {item.count}
                  </span>
                )}
                {isActive && (
                  <span
                    aria-hidden="true"
                    className="absolute inset-x-0 bottom-0 h-[1.5px] bg-zinc-900"
                  />
                )}
              </button>
            );
          })}
        </nav>

        {/* Zone 3: Live countdown, quiet sound toggle, and primary action */}
        <div className="flex items-center gap-3 md:gap-4 shrink-0">
          <div
            data-testid="header-countdown-desktop"
            aria-live="off"
            className={`hidden md:flex items-center gap-1.5 font-mono text-xs tabular-nums whitespace-nowrap shrink-0 ${
              countdown.isLiveWindow
                ? 'font-medium text-[#15803D]'
                : 'text-zinc-500'
            }`}
          >
            {countdown.isLiveWindow && (
              <span
                aria-hidden="true"
                className="animate-aire-live-pulse h-1.5 w-1.5 rounded-full bg-[#15803D] text-[#15803D]"
              />
            )}
            <span>{countdown.compactLabel}</span>
          </div>

          <button
            type="button"
            onClick={onToggleSound}
            aria-pressed={soundEnabled}
            aria-label={
              soundEnabled ? 'Mute drop sound alerts' : 'Enable drop sound alerts'
            }
            title={soundEnabled ? 'Drop sound on' : 'Drop sound muted'}
            className="hidden md:inline-flex h-9 w-9 items-center justify-center rounded-lg text-zinc-500 transition-colors hover:bg-zinc-200/60 hover:text-zinc-900 shrink-0 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-zinc-900"
          >
            {soundEnabled ? (
              <Volume2 className="h-4 w-4 text-zinc-800" aria-hidden="true" />
            ) : (
              <VolumeX className="h-4 w-4 text-zinc-400" aria-hidden="true" />
            )}
          </button>

          {isSignedIn && isRoomAdmin && activeRole === 'admin' && (
            <div className="flex items-center gap-1.5 sm:gap-2">
              {onOpenAdminOrders && (
                <button
                  type="button"
                  onClick={onOpenAdminOrders}
                  data-testid="admin-orders-button"
                  aria-label="Orders and fulfillment board"
                  title="Orders & fulfillment"
                  className="inline-flex h-8 w-8 md:h-9 md:w-9 items-center justify-center rounded-lg border border-zinc-200/90 bg-white text-zinc-700 transition-[border-color,color,transform] duration-150 hover:border-zinc-300 hover:text-zinc-950 active:scale-[0.96] shrink-0 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-zinc-900"
                >
                  <Package className="h-4 w-4" aria-hidden="true" />
                </button>
              )}
              {onOpenAdminInbox && (
                <button
                  type="button"
                  onClick={onOpenAdminInbox}
                  data-testid="admin-inbox-button"
                  aria-label={
                    adminUnreadInboxCount > 0
                      ? `Private inbox (${adminUnreadInboxCount} unread)`
                      : 'Private customer inbox'
                  }
                  title="Private customer inbox"
                  className="relative inline-flex h-8 w-8 md:h-9 md:w-9 items-center justify-center rounded-lg border border-zinc-200/90 bg-white text-zinc-700 transition-[border-color,color,transform] duration-150 hover:border-zinc-300 hover:text-zinc-950 active:scale-[0.96] shrink-0 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-zinc-900"
                >
                  <Mail className="h-4 w-4" aria-hidden="true" />
                  {adminUnreadInboxCount > 0 && (
                    <span className="animate-aire-live-pulse absolute -right-1 -top-1 flex h-4 min-w-4 items-center justify-center rounded-full bg-[#15803D] px-1 font-mono text-[10px] font-semibold leading-none text-white">
                      {adminUnreadInboxCount > 9 ? '9+' : adminUnreadInboxCount}
                    </span>
                  )}
                </button>
              )}
            </div>
          )}

          {isSignedIn && activeRole === 'buyer' && onOpenMessages && (
            <button
              type="button"
              onClick={onOpenMessages}
              data-testid="buyer-messages-button"
              aria-label={
                unreadDmCount > 0
                  ? `Private messages (${unreadDmCount} unread)`
                  : 'Private messages with host'
              }
              title="Private messages with host"
              className="relative inline-flex h-8 w-8 md:h-9 md:w-9 items-center justify-center rounded-lg border border-zinc-200/90 bg-white text-zinc-700 transition-[border-color,color,transform] duration-150 hover:border-zinc-300 hover:text-zinc-950 active:scale-[0.96] shrink-0 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-zinc-900"
            >
              <Mail className="h-4 w-4" aria-hidden="true" />
              {unreadDmCount > 0 && (
                <span className="animate-aire-live-pulse absolute -right-1 -top-1 flex h-4 min-w-4 items-center justify-center rounded-full bg-[#15803D] px-1 font-mono text-[10px] font-semibold leading-none text-white">
                  {unreadDmCount > 9 ? '9+' : unreadDmCount}
                </span>
              )}
            </button>
          )}

          <button
            type="button"
            onClick={handlePrimaryAction}
            className={`inline-flex min-h-8 md:min-h-10 items-center gap-1.5 rounded-lg px-3 sm:px-4 py-1 md:py-2 text-xs sm:text-sm font-medium transition-[background-color,border-color,color,transform] duration-150 active:scale-[0.97] whitespace-nowrap shrink-0 max-w-[118px] sm:max-w-[160px] truncate focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-zinc-900 ${
              showBuyerCartAction
                ? 'bg-[#15803D] text-white hover:bg-emerald-800'
                : isQuietAccountButton
                  ? 'border border-zinc-300 bg-white text-zinc-800 hover:border-zinc-400 hover:text-zinc-900'
                  : 'bg-zinc-900 text-white hover:bg-zinc-800'
            }`}
          >
            {showBuyerCartAction && (
              <ShoppingBag className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
            )}
            <span className="sm:hidden">{mobilePrimaryLabel}</span>
            <span className="hidden sm:inline">{primaryLabel}</span>
          </button>
        </div>
      </div>

      {/* Mobile compact countdown + sound strip */}
      <div className="flex h-7 items-center justify-between gap-3 border-t border-zinc-200/60 px-4 md:hidden">
        <div
          data-testid="header-countdown-mobile"
          aria-live="off"
          className={`flex items-center gap-1.5 font-mono text-[11px] tabular-nums whitespace-nowrap ${
            countdown.isLiveWindow
              ? 'font-medium text-[#15803D]'
              : 'text-zinc-500'
          }`}
        >
          {countdown.isLiveWindow && (
            <span
              aria-hidden="true"
              className="animate-aire-live-pulse h-1.5 w-1.5 rounded-full bg-[#15803D] text-[#15803D]"
            />
          )}
          <span>{countdown.compactLabel}</span>
        </div>

        <button
          type="button"
          onClick={onToggleSound}
          aria-pressed={soundEnabled}
          aria-label={
            soundEnabled ? 'Mute drop sound alerts' : 'Enable drop sound alerts'
          }
          className="inline-flex items-center gap-1 text-[11px] text-zinc-500 transition-colors hover:text-zinc-900 whitespace-nowrap shrink-0"
        >
          {soundEnabled ? (
            <>
              <Volume2 className="h-3.5 w-3.5 text-zinc-700" aria-hidden="true" />
              <span>Sound on</span>
            </>
          ) : (
            <>
              <VolumeX className="h-3.5 w-3.5 text-zinc-400" aria-hidden="true" />
              <span>Muted</span>
            </>
          )}
        </button>
      </div>
    </header>
  );
}
