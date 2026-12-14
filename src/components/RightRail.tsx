import { useState, type RefObject } from 'react';
import { Check, Link2, RotateCcw, Trash2 } from 'lucide-react';
import {
  formatPrice,
  type ProductDropItem,
  type UserRole,
} from '../shared/dropEngine';

interface RightRailProps {
  isRoomAdmin: boolean;
  activeRole: UserRole;
  displayName: string;
  onlineCount: number;
  isConnected: boolean;
  availableDrops: ProductDropItem[];
  hasAnyItems: boolean;
  nameInputRef?: RefObject<HTMLInputElement | null>;
  onDisplayNameChange: (name: string) => void;
  onSwitchRole: (role: UserRole) => void;
  onJumpToDrop: (dropId: string) => void;
  onClearDeviceCache: () => void;
  onClearLiveRoom: () => void;
  onLoadSamples: () => void;
}

export function RightRail({
  isRoomAdmin,
  activeRole,
  displayName,
  onlineCount,
  isConnected,
  availableDrops,
  hasAnyItems,
  nameInputRef,
  onDisplayNameChange,
  onSwitchRole,
  onJumpToDrop,
  onClearDeviceCache,
  onClearLiveRoom,
  onLoadSamples,
}: RightRailProps) {
  const [copiedLink, setCopiedLink] = useState(false);

  const handleCopyBuyerLink = async () => {
    const url = `${window.location.origin}/?role=buyer`;
    try {
      await navigator.clipboard.writeText(url);
      setCopiedLink(true);
      window.setTimeout(() => setCopiedLink(false), 2400);
    } catch {
      setCopiedLink(true);
      window.setTimeout(() => setCopiedLink(false), 2400);
    }
  };

  return (
    <div className="space-y-8 text-sm">
      {/* Identity & Role */}
      <section aria-label="Session identity">
        {isRoomAdmin && (
          <div className="mb-5">
            <span className="block text-xs text-zinc-500">View mode</span>
            <div
              role="group"
              aria-label="Switch between Admin and Buyer Preview"
              className="mt-2 grid grid-cols-2 gap-1 rounded-lg bg-zinc-100 p-1"
            >
              <button
                type="button"
                onClick={() => onSwitchRole('admin')}
                aria-pressed={activeRole === 'admin'}
                className={`min-h-9 rounded-md px-3 py-1.5 text-xs font-medium transition-colors whitespace-nowrap ${
                  activeRole === 'admin'
                    ? 'bg-white text-zinc-900 shadow-xs'
                    : 'text-zinc-600 hover:text-zinc-900'
                }`}
              >
                Admin
              </button>
              <button
                type="button"
                onClick={() => onSwitchRole('buyer')}
                aria-pressed={activeRole === 'buyer'}
                className={`min-h-9 rounded-md px-3 py-1.5 text-xs font-medium transition-colors whitespace-nowrap ${
                  activeRole === 'buyer'
                    ? 'bg-white text-zinc-900 shadow-xs'
                    : 'text-zinc-600 hover:text-zinc-900'
                }`}
              >
                Buyer Preview
              </button>
            </div>
          </div>
        )}

        <div>
          <label
            htmlFor="session-display-name"
            className="block text-xs text-zinc-500"
          >
            {activeRole === 'admin' ? 'Admin display name' : 'Your buyer name'}
          </label>
          <input
            ref={nameInputRef}
            id="session-display-name"
            type="text"
            maxLength={32}
            value={displayName}
            onChange={(e) => onDisplayNameChange(e.target.value)}
            placeholder={activeRole === 'admin' ? 'Host' : 'Enter name to buy fast'}
            className="mt-1.5 min-h-10 w-full rounded-lg border border-zinc-200 bg-white px-3 text-sm text-zinc-900 placeholder:text-zinc-400 focus:border-zinc-900 focus:outline-none"
          />
        </div>

        {isRoomAdmin && (
          <button
            type="button"
            onClick={handleCopyBuyerLink}
            className="mt-4 inline-flex min-h-10 w-full items-center justify-center gap-2 rounded-lg border border-zinc-200 bg-white px-3.5 py-2 text-xs font-medium text-zinc-700 transition-colors hover:border-zinc-300 hover:text-zinc-900 whitespace-nowrap"
          >
            {copiedLink ? (
              <>
                <Check className="h-3.5 w-3.5 text-[#15803D]" aria-hidden="true" />
                <span>Buyer link copied</span>
              </>
            ) : (
              <>
                <Link2 className="h-3.5 w-3.5" aria-hidden="true" />
                <span>Copy Buyer Invite Link</span>
              </>
            )}
          </button>
        )}
      </section>

      {/* Active Drops Quick Jump */}
      <section
        aria-label="Available drops"
        className="border-t border-zinc-200/70 pt-6"
      >
        <div className="flex items-baseline justify-between">
          <h2 className="text-xs font-medium text-zinc-900">Available now</h2>
          <span className="font-mono text-xs tabular-nums text-zinc-400">
            {availableDrops.length}
          </span>
        </div>

        {availableDrops.length === 0 ? (
          <p className="mt-3 text-xs leading-relaxed text-zinc-500">
            No unclaimed pieces right now. New drops appear live in chat.
          </p>
        ) : (
          <ul className="mt-3 space-y-2">
            {availableDrops.map((drop) => (
              <li key={drop.id}>
                <button
                  type="button"
                  onClick={() => onJumpToDrop(drop.id)}
                  className="group flex min-h-10 w-full items-baseline justify-between gap-3 rounded-lg px-2 py-2 text-left transition-colors hover:bg-zinc-100/80"
                >
                  <span className="truncate text-sm text-zinc-700 group-hover:text-zinc-900">
                    {drop.title}
                  </span>
                  <span className="font-mono text-xs tabular-nums text-zinc-500 group-hover:text-zinc-900 shrink-0">
                    {formatPrice(drop.price, drop.currency)}
                  </span>
                </button>
              </li>
            ))}
          </ul>
        )}
      </section>

      {/* Ephemeral Device Cache Controls */}
      <section
        aria-label="Temporary cache settings"
        className="border-t border-zinc-200/70 pt-6"
      >
        <div className="flex items-center gap-2 text-xs text-zinc-500">
          <span>{isConnected ? 'Live relay' : 'Reconnecting'}</span>
          <span aria-hidden="true">·</span>
          <span className="tabular-nums">
            {onlineCount} {onlineCount === 1 ? 'person' : 'people'} here
          </span>
        </div>

        <p className="mt-2.5 text-xs leading-relaxed text-zinc-500">
          Held temporarily in device cache only. Nothing is written to a database.
        </p>

        <div className="mt-4 flex flex-col items-start gap-1">
          <button
            type="button"
            onClick={onClearDeviceCache}
            className="inline-flex min-h-9 items-center gap-2 text-xs text-zinc-600 transition-colors hover:text-zinc-900"
          >
            <Trash2 className="h-3.5 w-3.5" aria-hidden="true" />
            <span>Clear my device cache</span>
          </button>

          {isRoomAdmin && activeRole === 'admin' && (
            <>
              <button
                type="button"
                onClick={onClearLiveRoom}
                className="inline-flex min-h-9 items-center gap-2 text-xs text-zinc-600 transition-colors hover:text-red-700"
              >
                <RotateCcw className="h-3.5 w-3.5" aria-hidden="true" />
                <span>Clear live room for everyone</span>
              </button>

              {!hasAnyItems && (
                <button
                  type="button"
                  onClick={onLoadSamples}
                  className="inline-flex min-h-9 items-center gap-2 text-xs text-zinc-600 underline decoration-zinc-300 underline-offset-4 transition-colors hover:text-zinc-900"
                >
                  <span>Load sample drops</span>
                </button>
              )}
            </>
          )}
        </div>
      </section>
    </div>
  );
}
