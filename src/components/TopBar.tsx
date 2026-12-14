import type { FeedFilter, UserRole } from '../shared/dropEngine';

interface TopBarProps {
  filter: FeedFilter;
  onFilterChange: (filter: FeedFilter) => void;
  availableCount: number;
  claimedCount: number;
  isSignedIn: boolean;
  isRoomAdmin: boolean;
  activeRole: UserRole;
  buyerName: string;
  onOpenDropModal: () => void;
  onReturnToAdmin: () => void;
  onFocusName: () => void;
  onOpenSignIn: () => void;
}

export function TopBar({
  filter,
  onFilterChange,
  availableCount,
  claimedCount,
  isSignedIn,
  isRoomAdmin,
  activeRole,
  buyerName,
  onOpenDropModal,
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
    onFocusName();
  };

  const primaryLabel = !isSignedIn
    ? 'Sign In'
    : activeRole === 'admin'
      ? 'Drop Book'
      : isRoomAdmin
        ? 'Back to Admin'
        : buyerName.trim()
          ? buyerName.trim()
          : 'Set Name';

  const mobilePrimaryLabel = !isSignedIn
    ? 'Sign In'
    : activeRole === 'admin'
      ? 'Drop'
      : isRoomAdmin
        ? 'Admin'
        : buyerName.trim()
          ? buyerName.trim()
          : 'Name';

  return (
    <header className="sticky top-0 z-30 h-14 sm:h-16 border-b border-zinc-200/80 bg-[#FBFBFB]/92 backdrop-blur-sm">
      <div className="mx-auto flex h-full max-w-5xl items-center justify-between gap-3 sm:gap-8 px-4 sm:px-8">
        {/* Zone 1: Single text wordmark */}
        <a
          href={isRoomAdmin ? '/' : '/?role=buyer'}
          onClick={(e) => {
            e.preventDefault();
            onFilterChange('all');
          }}
          className="font-display text-xl sm:text-2xl font-medium tracking-tight text-zinc-900 whitespace-nowrap shrink-0 focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-zinc-900"
        >
          Aire
        </a>

        {/* Zone 2: Concise single-line navigation links */}
        <nav
          aria-label="Feed filters"
          className="flex items-center gap-3.5 sm:gap-7"
        >
          {navItems.map((item) => {
            const isActive = filter === item.id;
            return (
              <button
                key={item.id}
                type="button"
                onClick={() => onFilterChange(item.id)}
                aria-current={isActive ? 'page' : undefined}
                className={`relative py-2 text-[13px] sm:text-sm transition-colors duration-150 whitespace-nowrap shrink-0 focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-zinc-900 ${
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

        {/* Zone 3: Single primary action */}
        <div className="flex items-center shrink-0">
          <button
            type="button"
            onClick={handlePrimaryAction}
            className="min-h-10 rounded-lg bg-zinc-900 px-3.5 sm:px-4 py-2 text-xs sm:text-sm font-medium text-white transition-colors duration-150 hover:bg-zinc-800 whitespace-nowrap shrink-0 max-w-[104px] sm:max-w-[150px] truncate focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-zinc-900"
          >
            <span className="sm:hidden">{mobilePrimaryLabel}</span>
            <span className="hidden sm:inline">{primaryLabel}</span>
          </button>
        </div>
      </div>
    </header>
  );
}
