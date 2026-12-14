import { useState, type RefObject } from 'react';
import { Check, Link2, LogOut, RotateCcw } from 'lucide-react';
import {
  buildBuyerInviteUrl,
  DROP_GROUPS,
  formatPrice,
  MAX_NAME_LENGTH,
  type BookDraftItem,
  type DropGroupConfig,
  type DropGroupId,
  type ProductDropItem,
  type UserRole,
} from '../shared/dropEngine';

interface RightRailProps {
  activeGroup: DropGroupConfig;
  isSignedIn: boolean;
  signingIn: boolean;
  isRoomAdmin: boolean;
  activeRole: UserRole;
  displayName: string;
  availableDrops: ProductDropItem[];
  drafts: BookDraftItem[];
  publishingDraftId: string | null;
  nameInputRef?: RefObject<HTMLInputElement | null>;
  onSelectGroup: (groupId: DropGroupId) => void;
  onGoHome: () => void;
  onDisplayNameChange: (name: string) => void;
  onSwitchRole: (role: UserRole) => void;
  onJumpToDrop: (dropId: string) => void;
  onOpenAddDraft: () => void;
  onEditDraft: (draft: BookDraftItem) => void;
  onPublishDraft: (draft: BookDraftItem) => void;
  onDeleteDraft: (draft: BookDraftItem) => void;
  onClearLiveRoom: () => void;
  onSignIn: () => void;
  onSignOut: () => void;
}

export function RightRail({
  activeGroup,
  isSignedIn,
  signingIn,
  isRoomAdmin,
  activeRole,
  displayName,
  availableDrops,
  drafts,
  publishingDraftId,
  nameInputRef,
  onSelectGroup,
  onGoHome,
  onDisplayNameChange,
  onSwitchRole,
  onJumpToDrop,
  onOpenAddDraft,
  onEditDraft,
  onPublishDraft,
  onDeleteDraft,
  onClearLiveRoom,
  onSignIn,
  onSignOut,
}: RightRailProps) {
  const [copiedLink, setCopiedLink] = useState(false);
  const [confirmingClear, setConfirmingClear] = useState(false);
  const [confirmDeleteDraftId, setConfirmDeleteDraftId] = useState<string | null>(null);

  const handleCopyBuyerLink = async () => {
    const url = buildBuyerInviteUrl(window.location.origin, activeGroup.id);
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
      {/* Drop Group Switcher */}
      <section aria-label="Drop group">
        <div className="flex items-baseline justify-between gap-2">
          <span className="text-xs text-zinc-500">Drop group</span>
          <button
            type="button"
            onClick={onGoHome}
            className="text-xs text-zinc-600 underline decoration-zinc-300 underline-offset-4 hover:text-zinc-900 whitespace-nowrap"
          >
            All groups
          </button>
        </div>
        <div
          role="group"
          aria-label="Switch between 12 PM Group and 10 PM Group"
          className="mt-2 grid grid-cols-2 gap-1 rounded-lg bg-zinc-100 p-1"
        >
          {DROP_GROUPS.map((group) => {
            const isCurrent = group.id === activeGroup.id;
            return (
              <button
                key={group.id}
                type="button"
                onClick={() => onSelectGroup(group.id)}
                aria-pressed={isCurrent}
                className={`min-h-9 rounded-md px-3 py-1.5 text-xs font-medium transition-colors whitespace-nowrap ${
                  isCurrent
                    ? 'bg-white text-zinc-900 shadow-xs'
                    : 'text-zinc-600 hover:text-zinc-900'
                }`}
              >
                {group.shortLabel}
              </button>
            );
          })}
        </div>
        <p className="mt-2 text-xs text-zinc-500">{activeGroup.daysLabel}</p>
      </section>

      {/* Identity & Role */}
      <section aria-label="Session identity" className="border-t border-zinc-200/70 pt-6">
        {!isSignedIn ? (
          <div>
            <h2 className="text-xs font-medium text-zinc-900">
              Browsing as guest
            </h2>
            <p className="mt-2 text-xs leading-relaxed text-zinc-500">
              Sign in with Google to chat live, claim books immediately, or join a waitlist.
            </p>
            <button
              type="button"
              disabled={signingIn}
              onClick={onSignIn}
              className="mt-4 min-h-10 w-full rounded-lg bg-zinc-900 px-4 py-2 text-xs font-medium text-white transition-colors hover:bg-zinc-800 disabled:opacity-60 whitespace-nowrap focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-zinc-900"
            >
              {signingIn ? 'Connecting...' : 'Continue with Google'}
            </button>
          </div>
        ) : (
          <>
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
                maxLength={MAX_NAME_LENGTH}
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
          </>
        )}
      </section>

      {/* Admin Private Draft Queue */}
      {isSignedIn && isRoomAdmin && activeRole === 'admin' && (
        <section
          aria-label="Private draft queue"
          className="border-t border-zinc-200/70 pt-6"
        >
          <div className="flex items-baseline justify-between gap-2">
            <div className="flex items-baseline gap-2">
              <h2 className="text-xs font-medium text-zinc-900">Draft queue</h2>
              <span className="font-mono text-xs tabular-nums text-zinc-400">
                {drafts.length}
              </span>
            </div>
            <button
              type="button"
              onClick={onOpenAddDraft}
              className="text-xs text-zinc-700 underline decoration-zinc-300 underline-offset-4 hover:text-zinc-900 whitespace-nowrap"
            >
              + Add draft
            </button>
          </div>

          {drafts.length === 0 ? (
            <p className="mt-3 text-xs leading-relaxed text-zinc-500">
              Prepare books privately before the drop opens, then publish them live one by one.
            </p>
          ) : (
            <ul className="mt-3 space-y-2.5">
              {drafts.map((draft) => {
                const isPublishing = publishingDraftId === draft.id;
                const isConfirmingDel = confirmDeleteDraftId === draft.id;
                return (
                  <li
                    key={draft.id}
                    className="rounded-lg border border-zinc-200/80 bg-white px-3 py-2.5"
                  >
                    <div className="flex items-baseline justify-between gap-2">
                      <span className="truncate text-xs font-medium text-zinc-900">
                        {draft.title}
                      </span>
                      <span className="font-mono text-xs tabular-nums text-zinc-600 shrink-0">
                        {formatPrice(draft.price, draft.currency)}
                      </span>
                    </div>
                    {draft.author && (
                      <p className="mt-0.5 truncate text-[11px] text-zinc-500">
                        by {draft.author}
                      </p>
                    )}
                    <div className="mt-2 flex items-center justify-between gap-2 border-t border-zinc-100 pt-2">
                      {isConfirmingDel ? (
                        <div className="flex items-center gap-3">
                          <button
                            type="button"
                            onClick={() => {
                              setConfirmDeleteDraftId(null);
                              onDeleteDraft(draft);
                            }}
                            className="text-[11px] font-medium text-red-700 underline decoration-red-300 underline-offset-4"
                          >
                            Confirm delete
                          </button>
                          <button
                            type="button"
                            onClick={() => setConfirmDeleteDraftId(null)}
                            className="text-[11px] text-zinc-500 hover:text-zinc-900"
                          >
                            Cancel
                          </button>
                        </div>
                      ) : (
                        <>
                          <button
                            type="button"
                            disabled={isPublishing}
                            onClick={() => onPublishDraft(draft)}
                            className="text-xs font-medium text-[#15803D] underline decoration-emerald-300 underline-offset-4 hover:text-emerald-900 disabled:opacity-60 whitespace-nowrap"
                          >
                            {isPublishing ? 'Dropping...' : 'Drop Live'}
                          </button>
                          <div className="flex items-center gap-3">
                            <button
                              type="button"
                              disabled={isPublishing}
                              onClick={() => onEditDraft(draft)}
                              className="text-[11px] text-zinc-600 hover:text-zinc-900"
                            >
                              Edit
                            </button>
                            <button
                              type="button"
                              disabled={isPublishing}
                              onClick={() => setConfirmDeleteDraftId(draft.id)}
                              className="text-[11px] text-zinc-400 hover:text-red-700"
                            >
                              Remove
                            </button>
                          </div>
                        </>
                      )}
                    </div>
                  </li>
                );
              })}
            </ul>
          )}
        </section>
      )}

      {/* Active Books Quick Jump */}
      <section
        aria-label="Available books"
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
            No unclaimed books right now. New drops appear live in chat.
          </p>
        ) : (
          <ul className="mt-3 space-y-1.5">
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

      {/* Room & Account Controls */}
      {isSignedIn && (
        <section
          aria-label="Room and account controls"
          className="border-t border-zinc-200/70 pt-6"
        >
          <p className="text-xs leading-relaxed text-zinc-500">
            Synced live so books, chat, holds, and waitlists stay updated across devices.
          </p>

          <div className="mt-4 flex flex-col items-start gap-1">
            {isRoomAdmin && activeRole === 'admin' && (
              confirmingClear ? (
                <div className="flex items-center gap-3 py-1">
                  <button
                    type="button"
                    onClick={() => {
                      setConfirmingClear(false);
                      onClearLiveRoom();
                    }}
                    className="min-h-9 text-xs font-medium text-red-700 underline decoration-red-300 underline-offset-4 hover:text-red-800"
                  >
                    Confirm clear room
                  </button>
                  <button
                    type="button"
                    onClick={() => setConfirmingClear(false)}
                    className="min-h-9 text-xs text-zinc-500 hover:text-zinc-900"
                  >
                    Cancel
                  </button>
                </div>
              ) : (
                <button
                  type="button"
                  onClick={() => setConfirmingClear(true)}
                  className="inline-flex min-h-9 items-center gap-2 text-xs text-zinc-600 transition-colors hover:text-red-700"
                >
                  <RotateCcw className="h-3.5 w-3.5" aria-hidden="true" />
                  <span>Clear live room for everyone</span>
                </button>
              )
            )}

            <button
              type="button"
              onClick={onSignOut}
              className="inline-flex min-h-9 items-center gap-2 text-xs text-zinc-600 transition-colors hover:text-zinc-900"
            >
              <LogOut className="h-3.5 w-3.5" aria-hidden="true" />
              <span>Sign out</span>
            </button>
          </div>
        </section>
      )}
    </div>
  );
}
