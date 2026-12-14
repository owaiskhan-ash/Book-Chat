import { useEffect, useState, type FormEvent, type RefObject } from 'react';
import { Bell, BellRing, CalendarPlus, Check, Copy, Link2, LogOut, Mail, MessageCircle, Package, RotateCcw } from 'lucide-react';
import { PWAInstallButton } from './PWAInstallBanner';
import {
  buildBuyerInviteUrl,
  buildWhatsAppCartMessage,
  buildWhatsAppCartUrl,
  DROP_GROUPS,
  formatPrice,
  getCartTotalsByCurrency,
  MAX_NAME_LENGTH,
  MAX_WHATSAPP_LENGTH,
  validateWhatsAppNumber,
  type BookDraftItem,
  type DropGroupConfig,
  type DropGroupId,
  type ProductDropItem,
  type UserRole,
} from '../shared/dropEngine';
import type { SavedDeliveryDefaults } from '../hooks/useLiveDropRoom';

interface RightRailProps {
  activeGroup: DropGroupConfig;
  isSignedIn: boolean;
  signingIn: boolean;
  isRoomAdmin: boolean;
  activeRole: UserRole;
  displayName: string;
  userWhatsapp: string;
  hostWhatsapp: string;
  deliveryDefaults?: SavedDeliveryDefaults;
  savingUserWhatsapp: boolean;
  savingHostWhatsapp: boolean;
  availableDrops: ProductDropItem[];
  myClaimedDrops: ProductDropItem[];
  drafts: BookDraftItem[];
  publishingDraftId: string | null;
  adminUnreadInboxCount?: number;
  dropAlertsEnabled?: boolean;
  pwaInstalled?: boolean;
  pwaInstallable?: boolean;
  pwaIsIOS?: boolean;
  nameInputRef?: RefObject<HTMLInputElement | null>;
  onSelectGroup: (groupId: DropGroupId) => void;
  onGoHome: () => void;
  onToggleDropAlerts?: () => void;
  onDownloadCalendar?: (groupId: DropGroupId) => void;
  onInstallPWA?: () => Promise<boolean>;
  onDisplayNameChange: (name: string) => void;
  onSaveUserWhatsapp: (
    whatsappNumber: string
  ) => Promise<{ ok: true } | { ok: false; error: string }>;
  onSaveHostWhatsapp: (
    whatsappNumber: string
  ) => Promise<{ ok: true } | { ok: false; error: string }>;
  onOpenWhatsAppModal: () => void;
  onOpenCheckout?: () => void;
  onOpenAdminInbox?: () => void;
  onOpenAdminOrders?: () => void;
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
  userWhatsapp,
  hostWhatsapp,
  deliveryDefaults,
  savingUserWhatsapp,
  savingHostWhatsapp,
  availableDrops,
  myClaimedDrops,
  drafts,
  publishingDraftId,
  adminUnreadInboxCount = 0,
  dropAlertsEnabled = false,
  pwaInstalled = false,
  pwaInstallable = false,
  pwaIsIOS = false,
  nameInputRef,
  onSelectGroup,
  onGoHome,
  onToggleDropAlerts,
  onDownloadCalendar,
  onInstallPWA,
  onDisplayNameChange,
  onSaveUserWhatsapp,
  onSaveHostWhatsapp,
  onOpenWhatsAppModal,
  onOpenCheckout,
  onOpenAdminInbox,
  onOpenAdminOrders,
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
  const [copiedCart, setCopiedCart] = useState(false);
  const [confirmingClear, setConfirmingClear] = useState(false);
  const [confirmDeleteDraftId, setConfirmDeleteDraftId] = useState<string | null>(null);

  const [editingMyWhatsapp, setEditingMyWhatsapp] = useState(false);
  const [myWhatsappDraft, setMyWhatsappDraft] = useState(userWhatsapp);
  const [myWhatsappError, setMyWhatsappError] = useState<string | null>(null);

  const [editingHostWhatsapp, setEditingHostWhatsapp] = useState(false);
  const [hostWhatsappDraft, setHostWhatsappDraft] = useState(hostWhatsapp);
  const [hostWhatsappError, setHostWhatsappError] = useState<string | null>(null);

  useEffect(() => {
    setMyWhatsappDraft(userWhatsapp);
  }, [userWhatsapp]);

  useEffect(() => {
    setHostWhatsappDraft(hostWhatsapp);
  }, [hostWhatsapp]);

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

  const cartTotals = getCartTotalsByCurrency(myClaimedDrops);
  const cartMessage =
    myClaimedDrops.length > 0
      ? buildWhatsAppCartMessage({
          groupName: activeGroup.name,
          buyerName: displayName || 'Buyer',
          buyerWhatsapp: userWhatsapp || deliveryDefaults?.contactHandle,
          shippingAddress: deliveryDefaults?.shippingAddress,
          deliveryNote: deliveryDefaults?.deliveryNote,
          items: myClaimedDrops,
        })
      : '';
  const cartWhatsAppUrl =
    myClaimedDrops.length > 0
      ? buildWhatsAppCartUrl({
          recipientPhone: hostWhatsapp,
          message: cartMessage,
        })
      : '';

  const handleCopyCartMessage = async () => {
    if (!cartMessage) return;
    try {
      await navigator.clipboard.writeText(cartMessage);
      setCopiedCart(true);
      window.setTimeout(() => setCopiedCart(false), 2400);
    } catch {
      setCopiedCart(true);
      window.setTimeout(() => setCopiedCart(false), 2400);
    }
  };

  const handleSaveMyWhatsappSubmit = async (e: FormEvent) => {
    e.preventDefault();
    if (savingUserWhatsapp) return;
    const check = validateWhatsAppNumber(myWhatsappDraft);
    if (!check.valid) {
      setMyWhatsappError(check.error);
      return;
    }
    setMyWhatsappError(null);
    const res = await onSaveUserWhatsapp(check.normalized);
    if (!res.ok) {
      setMyWhatsappError(res.error);
      return;
    }
    setEditingMyWhatsapp(false);
  };

  const handleSaveHostWhatsappSubmit = async (e: FormEvent) => {
    e.preventDefault();
    if (savingHostWhatsapp) return;
    const check = validateWhatsAppNumber(hostWhatsappDraft, { allowEmpty: true });
    if (!check.valid) {
      setHostWhatsappError(check.error);
      return;
    }
    setHostWhatsappError(null);
    const res = await onSaveHostWhatsapp(check.normalized);
    if (!res.ok) {
      setHostWhatsappError(res.error);
      return;
    }
    setEditingHostWhatsapp(false);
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

        {/* 1-tap Drop Alerts, Calendar Reminder, and Home Screen App Install */}
        <div className="mt-3.5 space-y-2">
          <div className="grid grid-cols-2 gap-2">
            {onToggleDropAlerts && (
              <button
                type="button"
                onClick={onToggleDropAlerts}
                aria-pressed={dropAlertsEnabled}
                data-testid="rail-drop-alerts-btn"
                className={`inline-flex min-h-9 items-center justify-center gap-1.5 rounded-lg border px-2.5 py-1.5 text-xs font-medium transition-[border-color,background-color,color,transform] duration-150 active:scale-[0.97] whitespace-nowrap ${
                  dropAlertsEnabled
                    ? 'border-emerald-300 bg-emerald-50/70 text-[#15803D]'
                    : 'border-zinc-200/90 bg-white text-zinc-700 hover:border-zinc-300 hover:text-zinc-950'
                }`}
              >
                {dropAlertsEnabled ? (
                  <BellRing className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
                ) : (
                  <Bell className="h-3.5 w-3.5 shrink-0 text-zinc-500" aria-hidden="true" />
                )}
                <span>{dropAlertsEnabled ? 'Alerts On' : 'Drop Alerts'}</span>
              </button>
            )}
            {onDownloadCalendar && (
              <button
                type="button"
                onClick={() => onDownloadCalendar(activeGroup.id)}
                data-testid="rail-calendar-btn"
                className="inline-flex min-h-9 items-center justify-center gap-1.5 rounded-lg border border-zinc-200/90 bg-white px-2.5 py-1.5 text-xs font-medium text-zinc-700 transition-[border-color,background-color,color,transform] duration-150 hover:border-zinc-300 hover:text-zinc-950 active:scale-[0.97] whitespace-nowrap"
              >
                <CalendarPlus className="h-3.5 w-3.5 shrink-0 text-zinc-500" aria-hidden="true" />
                <span>Calendar</span>
              </button>
            )}
          </div>
          {onInstallPWA && (
            <PWAInstallButton
              isInstalled={pwaInstalled}
              isInstallable={pwaInstallable}
              isIOS={pwaIsIOS}
              onInstall={onInstallPWA}
            />
          )}
        </div>
      </section>

      {/* Identity & WhatsApp */}
      <section aria-label="Session identity" className="border-t border-zinc-200/70 pt-6">
        {!isSignedIn ? (
          <div>
            <h2 className="text-xs font-medium text-zinc-900">
              Browsing as guest
            </h2>
            <p className="mt-2 text-xs leading-relaxed text-zinc-500">
              Sign in with Google and add your WhatsApp number to claim books and send your cart in one tap.
            </p>
            <button
              type="button"
              disabled={signingIn}
              onClick={onSignIn}
              className="mt-4 min-h-10 w-full rounded-lg bg-zinc-900 px-4 py-2 text-xs font-medium text-white transition-[background-color,transform] duration-150 hover:bg-zinc-800 active:scale-[0.97] disabled:opacity-60 whitespace-nowrap focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-zinc-900"
            >
              {signingIn ? 'Connecting...' : 'Sign In & Register'}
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

                {activeRole === 'admin' && (onOpenAdminOrders || onOpenAdminInbox) && (
                  <div className="mt-2.5 grid grid-cols-2 gap-2">
                    {onOpenAdminOrders && (
                      <button
                        type="button"
                        onClick={onOpenAdminOrders}
                        className="inline-flex min-h-9 items-center justify-center gap-1.5 rounded-lg border border-zinc-200/90 bg-white px-2.5 py-1.5 text-xs font-medium text-zinc-800 transition-[border-color,background-color,transform] duration-150 hover:border-zinc-300 hover:bg-zinc-50 active:scale-[0.97] whitespace-nowrap"
                      >
                        <Package className="h-3.5 w-3.5 text-zinc-500" aria-hidden="true" />
                        <span>Orders</span>
                      </button>
                    )}
                    {onOpenAdminInbox && (
                      <button
                        type="button"
                        onClick={onOpenAdminInbox}
                        className="inline-flex min-h-9 items-center justify-center gap-1.5 rounded-lg border border-zinc-200/90 bg-white px-2.5 py-1.5 text-xs font-medium text-zinc-800 transition-[border-color,background-color,transform] duration-150 hover:border-zinc-300 hover:bg-zinc-50 active:scale-[0.97] whitespace-nowrap"
                      >
                        <Mail className="h-3.5 w-3.5 text-zinc-500" aria-hidden="true" />
                        <span>Inbox</span>
                        {adminUnreadInboxCount > 0 && (
                          <span className="animate-aire-live-pulse flex h-4 min-w-4 items-center justify-center rounded-full bg-[#15803D] px-1 font-mono text-[10px] font-semibold leading-none text-white">
                            {adminUnreadInboxCount > 9 ? '9+' : adminUnreadInboxCount}
                          </span>
                        )}
                      </button>
                    )}
                  </div>
                )}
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

            {/* Registered WhatsApp Number */}
            <div className="mt-4">
              <div className="flex items-baseline justify-between gap-2">
                <span className="text-xs text-zinc-500">Your WhatsApp</span>
                {!editingMyWhatsapp && (
                  <button
                    type="button"
                    onClick={() => {
                      if (!userWhatsapp) {
                        onOpenWhatsAppModal();
                      } else {
                        setMyWhatsappDraft(userWhatsapp);
                        setMyWhatsappError(null);
                        setEditingMyWhatsapp(true);
                      }
                    }}
                    className="text-xs text-zinc-600 underline decoration-zinc-300 underline-offset-4 hover:text-zinc-900 whitespace-nowrap"
                  >
                    {userWhatsapp ? 'Edit' : 'Add number'}
                  </button>
                )}
              </div>

              {editingMyWhatsapp ? (
                <form onSubmit={handleSaveMyWhatsappSubmit} noValidate className="mt-1.5 space-y-2">
                  <input
                    type="tel"
                    inputMode="tel"
                    maxLength={MAX_WHATSAPP_LENGTH + 6}
                    value={myWhatsappDraft}
                    onChange={(e) => {
                      setMyWhatsappDraft(e.target.value);
                      if (myWhatsappError) setMyWhatsappError(null);
                    }}
                    placeholder="+1 555 019 2834"
                    className="min-h-9 w-full rounded-lg border border-zinc-300 bg-white px-3 text-xs text-zinc-900 placeholder:text-zinc-400 focus:border-zinc-900 focus:outline-none"
                  />
                  {myWhatsappError && (
                    <p role="alert" className="text-[11px] text-red-700">
                      {myWhatsappError}
                    </p>
                  )}
                  <div className="flex items-center justify-end gap-2">
                    <button
                      type="button"
                      disabled={savingUserWhatsapp}
                      onClick={() => {
                        setEditingMyWhatsapp(false);
                        setMyWhatsappError(null);
                      }}
                      className="min-h-8 px-2.5 text-xs text-zinc-500 hover:text-zinc-900"
                    >
                      Cancel
                    </button>
                    <button
                      type="submit"
                      disabled={savingUserWhatsapp}
                      className="min-h-8 rounded-lg bg-zinc-900 px-3 py-1 text-xs font-medium text-white hover:bg-zinc-800 disabled:opacity-60"
                    >
                      {savingUserWhatsapp ? 'Saving...' : 'Save'}
                    </button>
                  </div>
                </form>
              ) : (
                <p className="mt-1 font-mono text-xs tabular-nums text-zinc-700">
                  {userWhatsapp || 'Not added yet'}
                </p>
              )}
            </div>

            {/* Admin Host Order WhatsApp Number */}
            {isRoomAdmin && activeRole === 'admin' && (
              <div className="mt-4 border-t border-zinc-200/60 pt-4">
                <div className="flex items-baseline justify-between gap-2">
                  <span className="text-xs text-zinc-500">Host WhatsApp (carts)</span>
                  {!editingHostWhatsapp && (
                    <button
                      type="button"
                      onClick={() => {
                        setHostWhatsappDraft(hostWhatsapp);
                        setHostWhatsappError(null);
                        setEditingHostWhatsapp(true);
                      }}
                      className="text-xs text-zinc-600 underline decoration-zinc-300 underline-offset-4 hover:text-zinc-900 whitespace-nowrap"
                    >
                      {hostWhatsapp ? 'Edit' : 'Set number'}
                    </button>
                  )}
                </div>

                {editingHostWhatsapp ? (
                  <form onSubmit={handleSaveHostWhatsappSubmit} noValidate className="mt-1.5 space-y-2">
                    <input
                      type="tel"
                      inputMode="tel"
                      maxLength={MAX_WHATSAPP_LENGTH + 6}
                      value={hostWhatsappDraft}
                      onChange={(e) => {
                        setHostWhatsappDraft(e.target.value);
                        if (hostWhatsappError) setHostWhatsappError(null);
                      }}
                      placeholder="e.g. +1 555 019 2834"
                      className="min-h-9 w-full rounded-lg border border-zinc-300 bg-white px-3 text-xs text-zinc-900 placeholder:text-zinc-400 focus:border-zinc-900 focus:outline-none"
                    />
                    {hostWhatsappError && (
                      <p role="alert" className="text-[11px] text-red-700">
                        {hostWhatsappError}
                      </p>
                    )}
                    <div className="flex items-center justify-between gap-2">
                      {hostWhatsapp ? (
                        <button
                          type="button"
                          disabled={savingHostWhatsapp}
                          onClick={async () => {
                            const res = await onSaveHostWhatsapp('');
                            if (res.ok) setEditingHostWhatsapp(false);
                          }}
                          className="text-[11px] text-zinc-500 hover:text-red-700"
                        >
                          Clear
                        </button>
                      ) : (
                        <span />
                      )}
                      <div className="flex items-center gap-2">
                        <button
                          type="button"
                          disabled={savingHostWhatsapp}
                          onClick={() => {
                            setEditingHostWhatsapp(false);
                            setHostWhatsappError(null);
                          }}
                          className="min-h-8 px-2.5 text-xs text-zinc-500 hover:text-zinc-900"
                        >
                          Cancel
                        </button>
                        <button
                          type="submit"
                          disabled={savingHostWhatsapp}
                          className="min-h-8 rounded-lg bg-zinc-900 px-3 py-1 text-xs font-medium text-white hover:bg-zinc-800 disabled:opacity-60"
                        >
                          {savingHostWhatsapp ? 'Saving...' : 'Save'}
                        </button>
                      </div>
                    </div>
                  </form>
                ) : hostWhatsapp ? (
                  <p className="mt-1 font-mono text-xs tabular-nums text-zinc-700">
                    {hostWhatsapp}
                  </p>
                ) : (
                  <div className="mt-1 flex flex-wrap items-center justify-between gap-2">
                    <span className="text-[11px] text-zinc-400">
                      Receives buyer carts on WhatsApp
                    </span>
                    {userWhatsapp && (
                      <button
                        type="button"
                        disabled={savingHostWhatsapp}
                        onClick={() => void onSaveHostWhatsapp(userWhatsapp)}
                        className="text-[11px] font-medium text-[#15803D] underline decoration-emerald-300 underline-offset-4 hover:text-emerald-900"
                      >
                        Use mine
                      </button>
                    )}
                  </div>
                )}
              </div>
            )}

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

      {/* Buyer Cart & Send Cart on WhatsApp */}
      {isSignedIn && (
        <section
          aria-label="Your cart"
          data-testid="whatsapp-cart-section"
          className="border-t border-zinc-200/70 pt-6"
        >
          <div className="flex items-baseline justify-between">
            <h2 className="text-xs font-medium text-zinc-900">Your cart</h2>
            <span className="font-mono text-xs tabular-nums text-zinc-400">
              {myClaimedDrops.length}
            </span>
          </div>

          {myClaimedDrops.length === 0 ? (
            <p className="mt-3 text-xs leading-relaxed text-zinc-500">
              Books you claim appear here. Send your cart details on WhatsApp in one tap.
            </p>
          ) : (
            <div className="mt-3 space-y-3">
              <ul className="space-y-1.5">
                {myClaimedDrops.map((drop) => (
                  <li key={drop.id}>
                    <button
                      type="button"
                      onClick={() => onJumpToDrop(drop.id)}
                      className="group flex min-h-9 w-full items-baseline justify-between gap-2 rounded-lg px-2 py-1.5 text-left transition-colors hover:bg-zinc-100/80"
                    >
                      <span className="min-w-0 truncate text-xs text-zinc-800 group-hover:text-zinc-900">
                        {drop.title}
                        {drop.claimCode && (
                          <span className="ml-1.5 font-mono text-[11px] text-zinc-400">
                            {drop.claimCode}
                          </span>
                        )}
                      </span>
                      <span className="font-mono text-xs tabular-nums text-zinc-600 shrink-0">
                        {formatPrice(drop.price, drop.currency)}
                      </span>
                    </button>
                  </li>
                ))}
              </ul>

              {cartTotals.length > 0 && (
                <div className="flex items-baseline justify-between border-t border-zinc-200/70 pt-2.5 text-xs">
                  <span className="text-zinc-500">Total</span>
                  <span className="font-mono font-medium tabular-nums text-zinc-900">
                    {cartTotals.map((t) => t.formatted).join(' + ')}
                  </span>
                </div>
              )}

              <div className="space-y-2 pt-1">
                <a
                  href={cartWhatsAppUrl}
                  target="_blank"
                  rel="noopener noreferrer"
                  data-testid="send-cart-whatsapp-btn"
                  className="inline-flex min-h-10 w-full items-center justify-center gap-2 rounded-lg bg-[#15803D] px-4 py-2 text-xs font-medium text-white transition-[background-color,transform] duration-150 hover:bg-emerald-800 active:scale-[0.97] whitespace-nowrap focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#15803D]"
                >
                  <MessageCircle className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
                  <span>Send Cart on WhatsApp</span>
                </a>

                {onOpenCheckout && (
                  <button
                    type="button"
                    onClick={onOpenCheckout}
                    className="inline-flex min-h-9 w-full items-center justify-center rounded-lg border border-zinc-300 bg-white px-3 py-1.5 text-xs font-medium text-zinc-800 transition-[border-color,color,transform] duration-150 hover:border-zinc-400 hover:text-zinc-950 active:scale-[0.97] whitespace-nowrap"
                  >
                    Quick Checkout &amp; Delivery
                  </button>
                )}

                <button
                  type="button"
                  onClick={handleCopyCartMessage}
                  className="inline-flex min-h-9 w-full items-center justify-center gap-1.5 rounded-lg border border-zinc-200 bg-white px-3 py-1.5 text-xs text-zinc-600 transition-colors hover:border-zinc-300 hover:text-zinc-900 whitespace-nowrap"
                >
                  {copiedCart ? (
                    <>
                      <Check className="h-3.5 w-3.5 text-[#15803D]" aria-hidden="true" />
                      <span>Cart details copied</span>
                    </>
                  ) : (
                    <>
                      <Copy className="h-3.5 w-3.5" aria-hidden="true" />
                      <span>Copy cart details</span>
                    </>
                  )}
                </button>
              </div>
            </div>
          )}
        </section>
      )}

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
                    {(draft.author || draft.ageGroup) && (
                      <p className="mt-0.5 truncate text-[11px] text-zinc-500">
                        {[draft.author ? `by ${draft.author}` : '', draft.ageGroup ?? '']
                          .filter(Boolean)
                          .join(' · ')}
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
                  <span className="min-w-0 truncate text-sm text-zinc-700 group-hover:text-zinc-900">
                    {drop.title}
                    {drop.ageGroup && (
                      <span className="ml-1.5 text-[11px] text-zinc-400">
                        {drop.ageGroup}
                      </span>
                    )}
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
