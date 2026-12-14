import { ArrowRight, Volume2, VolumeX } from 'lucide-react';
import {
  DROP_GROUPS,
  type DropGroupConfig,
  type DropGroupId,
} from '../shared/dropEngine';
import type { ScheduledDropCountdown } from '../shared/dropSchedule';

export interface GroupSummaryStats {
  active: boolean;
  availableCount: number;
  totalCount: number;
}

interface GroupsHomeProps {
  isSignedIn: boolean;
  isRoomAdmin: boolean;
  signingIn: boolean;
  groupStats: Record<DropGroupId, GroupSummaryStats>;
  statsLoading: boolean;
  countdown: ScheduledDropCountdown;
  soundEnabled: boolean;
  onToggleSound: () => void;
  onSelectGroup: (groupId: DropGroupId) => void;
  onOpenSignIn: () => void;
  onSignOut: () => void;
}

export function GroupsHome({
  isSignedIn,
  isRoomAdmin,
  signingIn,
  groupStats,
  statsLoading,
  countdown,
  soundEnabled,
  onToggleSound,
  onSelectGroup,
  onOpenSignIn,
  onSignOut,
}: GroupsHomeProps) {
  return (
    <div className="flex min-h-screen flex-col bg-[#FBFBFB] text-[#18181B]">
      {/* Airy Top Bar with Live Countdown & Sound Toggle */}
      <header className="sticky top-0 z-30 border-b border-zinc-200/80 bg-[#FBFBFB]/92 backdrop-blur-sm">
        <div className="mx-auto flex h-12 md:h-16 max-w-5xl items-center justify-between gap-4 sm:gap-8 px-4 sm:px-8">
          <span className="font-display text-xl sm:text-2xl font-medium tracking-tight text-zinc-900 whitespace-nowrap shrink-0">
            Aire
          </span>

          <nav
            aria-label="Drop groups"
            className="flex items-center gap-4 sm:gap-7"
          >
            {DROP_GROUPS.map((group) => (
              <button
                key={group.id}
                type="button"
                onClick={() => onSelectGroup(group.id)}
                className="py-2 text-[13px] sm:text-sm text-zinc-600 transition-colors duration-150 hover:text-zinc-900 whitespace-nowrap shrink-0 focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-zinc-900"
              >
                <span className="sm:hidden">{group.shortLabel}</span>
                <span className="hidden sm:inline">{group.name}</span>
              </button>
            ))}
          </nav>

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
                  className="h-1.5 w-1.5 rounded-full bg-[#15803D]"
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

            {isSignedIn ? (
              <button
                type="button"
                onClick={onSignOut}
                className="min-h-8 md:min-h-10 rounded-lg border border-zinc-300 bg-white px-3 sm:px-4 py-1.5 md:py-2 text-xs sm:text-sm font-medium text-zinc-800 transition-colors hover:border-zinc-400 hover:text-zinc-900 whitespace-nowrap shrink-0 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-zinc-900"
              >
                Sign Out
              </button>
            ) : (
              <button
                type="button"
                disabled={signingIn}
                onClick={onOpenSignIn}
                className="min-h-8 md:min-h-10 rounded-lg bg-zinc-900 px-3 sm:px-4 py-1.5 md:py-2 text-xs sm:text-sm font-medium text-white transition-colors hover:bg-zinc-800 disabled:opacity-60 whitespace-nowrap shrink-0 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-zinc-900"
              >
                Sign In
              </button>
            )}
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
                className="h-1.5 w-1.5 rounded-full bg-[#15803D]"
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

      {/* Airy Centered Groups Selection */}
      <main className="mx-auto flex w-full max-w-4xl flex-1 flex-col justify-center px-4 py-12 sm:px-8 sm:py-20">
        <div className="max-w-xl">
          <p className="text-xs text-zinc-500">
            Live book drops · First buyer claims each book
          </p>
          <h1 className="mt-3 font-display text-3xl sm:text-4xl font-medium tracking-tight text-zinc-900 text-balance">
            Choose a drop group
          </h1>
          <p className="mt-3 text-[15px] leading-relaxed text-zinc-600">
            {isRoomAdmin
              ? 'Open either group to post books live, moderate chat, and manage claims.'
              : 'Join a scheduled drop room below to browse live books, chat, and claim instantly.'}
          </p>
        </div>

        <div className="mt-10 grid grid-cols-1 gap-6 md:grid-cols-2">
          {DROP_GROUPS.map((group: DropGroupConfig) => {
            const stats = groupStats[group.id];
            const statusText = statsLoading
              ? 'Checking room...'
              : !stats?.active
                ? isRoomAdmin
                  ? 'Ready to open'
                  : 'Waiting for host'
                : stats.availableCount > 0
                  ? `${stats.availableCount} available now`
                  : stats.totalCount > 0
                    ? `${stats.totalCount} ${stats.totalCount === 1 ? 'book' : 'books'} posted`
                    : 'Open for drops';

            return (
              <article
                key={group.id}
                data-testid={`group-card-${group.id}`}
                className="flex flex-col justify-between rounded-2xl border border-zinc-200/90 bg-white p-6 sm:p-8 transition-colors duration-150 hover:border-zinc-300"
              >
                <div>
                  <div className="flex items-baseline justify-between gap-4">
                    <span className="font-mono text-sm font-medium tabular-nums text-zinc-500">
                      {group.timeLabel}
                    </span>
                    <span className="text-xs text-zinc-500 tabular-nums">
                      {statusText}
                    </span>
                  </div>

                  <h2 className="mt-4 font-display text-2xl sm:text-[28px] font-medium tracking-tight text-zinc-900">
                    {group.name}
                  </h2>

                  <p className="mt-2 text-sm text-zinc-600">
                    {group.daysLabel}
                  </p>
                </div>

                <div className="mt-8 border-t border-zinc-100 pt-5">
                  <button
                    type="button"
                    onClick={() => onSelectGroup(group.id)}
                    aria-label={`Enter ${group.name}`}
                    className="inline-flex min-h-11 w-full items-center justify-between gap-3 rounded-xl bg-zinc-900 px-5 py-2.5 text-sm font-medium text-white transition-colors duration-150 hover:bg-zinc-800 whitespace-nowrap focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-zinc-900"
                  >
                    <span>Enter {group.name}</span>
                    <ArrowRight className="h-4 w-4" aria-hidden="true" />
                  </button>
                </div>
              </article>
            );
          })}
        </div>
      </main>
    </div>
  );
}
