import { useEffect, useState } from 'react';
import { Download, Share, Smartphone, WifiOff, X } from 'lucide-react';
import { useOnlineStatus } from '../hooks/usePWAInstall';

interface PWAInstallGuideModalProps {
  open: boolean;
  isIOS: boolean;
  onClose: () => void;
}

export function PWAInstallGuideModal({
  open,
  isIOS,
  onClose,
}: PWAInstallGuideModalProps) {
  useEffect(() => {
    if (!open) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [open, onClose]);

  if (!open) return null;

  return (
    <div
      className="animate-aire-backdrop fixed inset-0 z-50 flex items-end sm:items-center justify-center bg-zinc-950/30 p-0 sm:p-4 backdrop-blur-[2px]"
      onMouseDown={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
    >
      <div
        role="dialog"
        aria-modal="true"
        aria-labelledby="pwa-install-guide-title"
        data-testid="pwa-install-guide-modal"
        className="animate-aire-sheet w-full sm:max-w-sm rounded-t-2xl sm:rounded-2xl border border-zinc-200 bg-white p-6 shadow-xl shadow-zinc-950/10"
      >
        <div className="flex items-start justify-between gap-3">
          <div className="flex items-center gap-2">
            <Smartphone className="h-4 w-4 text-zinc-700" aria-hidden="true" />
            <h2
              id="pwa-install-guide-title"
              className="font-display text-xl font-medium text-zinc-900"
            >
              Add to Home Screen
            </h2>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close install instructions"
            className="flex h-8 w-8 items-center justify-center rounded-lg text-zinc-400 transition-colors hover:bg-zinc-100 hover:text-zinc-900"
          >
            <X className="h-4 w-4" aria-hidden="true" />
          </button>
        </div>

        <p className="mt-2 text-sm leading-relaxed text-zinc-600">
          Put Book Store right next to WhatsApp so you can jump into live book drops in one tap without hunting for a link.
        </p>

        {isIOS ? (
          <ol className="mt-4 space-y-2.5 rounded-xl border border-zinc-200/80 bg-[#FAF9F7] p-4 text-xs leading-relaxed text-zinc-700">
            <li className="flex items-start gap-2.5">
              <span className="flex h-5 w-5 shrink-0 items-center justify-center rounded-full bg-zinc-900 font-mono text-[11px] font-medium text-white">
                1
              </span>
              <span>
                Tap the{' '}
                <span className="inline-flex items-center gap-1 font-semibold text-zinc-900">
                  <Share className="h-3 w-3" aria-hidden="true" /> Share
                </span>{' '}
                button in Safari at the bottom of your screen.
              </span>
            </li>
            <li className="flex items-start gap-2.5">
              <span className="flex h-5 w-5 shrink-0 items-center justify-center rounded-full bg-zinc-900 font-mono text-[11px] font-medium text-white">
                2
              </span>
              <span>
                Scroll down and tap <strong className="font-semibold text-zinc-900">Add to Home Screen</strong>, then tap <strong className="font-semibold text-zinc-900">Add</strong>.
              </span>
            </li>
          </ol>
        ) : (
          <ol className="mt-4 space-y-2.5 rounded-xl border border-zinc-200/80 bg-[#FAF9F7] p-4 text-xs leading-relaxed text-zinc-700">
            <li className="flex items-start gap-2.5">
              <span className="flex h-5 w-5 shrink-0 items-center justify-center rounded-full bg-zinc-900 font-mono text-[11px] font-medium text-white">
                1
              </span>
              <span>
                Open your browser menu (<strong className="font-semibold text-zinc-900">⋮</strong> in Chrome or Edge).
              </span>
            </li>
            <li className="flex items-start gap-2.5">
              <span className="flex h-5 w-5 shrink-0 items-center justify-center rounded-full bg-zinc-900 font-mono text-[11px] font-medium text-white">
                2
              </span>
              <span>
                Tap <strong className="font-semibold text-zinc-900">Install app</strong> or <strong className="font-semibold text-zinc-900">Add to Home screen</strong>.
              </span>
            </li>
          </ol>
        )}

        <button
          type="button"
          onClick={onClose}
          className="mt-5 min-h-10 w-full rounded-lg bg-zinc-900 px-4 py-2 text-sm font-medium text-white transition-[background-color,transform] duration-150 hover:bg-zinc-800 active:scale-[0.98]"
        >
          Got it
        </button>
      </div>
    </div>
  );
}

interface PWAInstallBannerProps {
  isInstalled: boolean;
  isInstallable: boolean;
  isIOS: boolean;
  dismissed: boolean;
  onInstall: () => Promise<boolean>;
  onDismiss: () => void;
}

export function PWAInstallBanner({
  isInstalled,
  isInstallable,
  isIOS,
  dismissed,
  onInstall,
  onDismiss,
}: PWAInstallBannerProps) {
  const [guideOpen, setGuideOpen] = useState(false);

  if (isInstalled || dismissed) return null;

  const handleInstallClick = async () => {
    if (isInstallable) {
      await onInstall();
      return;
    }
    setGuideOpen(true);
  };

  return (
    <>
      <div
        data-testid="pwa-install-banner"
        className="border-b border-zinc-200/70 bg-[#F5F3EE]"
      >
        <div className="mx-auto flex max-w-5xl items-center justify-between gap-3 px-4 py-2 sm:px-8">
          <div className="flex min-w-0 items-center gap-2 text-xs text-zinc-700">
            <Smartphone className="h-3.5 w-3.5 shrink-0 text-zinc-500" aria-hidden="true" />
            <span className="truncate">
              Save Book Store to your Home Screen for 1-tap drops
            </span>
          </div>
          <div className="flex items-center gap-2 shrink-0">
            <button
              type="button"
              onClick={() => void handleInstallClick()}
              data-testid="pwa-install-banner-btn"
              className="inline-flex min-h-7 items-center gap-1.5 rounded-md bg-zinc-900 px-2.5 py-1 text-[11px] font-medium text-white transition-[background-color,transform] duration-150 hover:bg-zinc-800 active:scale-[0.97] whitespace-nowrap"
            >
              <Download className="h-3 w-3" aria-hidden="true" />
              <span>{isInstallable ? 'Install App' : 'Add to Home'}</span>
            </button>
            <button
              type="button"
              onClick={onDismiss}
              aria-label="Dismiss install banner"
              className="flex h-7 w-7 items-center justify-center rounded-md text-zinc-400 transition-colors hover:bg-zinc-200/60 hover:text-zinc-800"
            >
              <X className="h-3.5 w-3.5" aria-hidden="true" />
            </button>
          </div>
        </div>
      </div>

      <PWAInstallGuideModal
        open={guideOpen}
        isIOS={isIOS}
        onClose={() => setGuideOpen(false)}
      />
    </>
  );
}

interface PWAInstallActionProps {
  isInstalled: boolean;
  isInstallable: boolean;
  isIOS: boolean;
  onInstall: () => Promise<boolean>;
  compact?: boolean;
}

export function PWAInstallButton({
  isInstalled,
  isInstallable,
  isIOS,
  onInstall,
  compact = false,
}: PWAInstallActionProps) {
  const [guideOpen, setGuideOpen] = useState(false);

  if (isInstalled) return null;

  const handleClick = async () => {
    if (isInstallable) {
      await onInstall();
      return;
    }
    setGuideOpen(true);
  };

  return (
    <>
      <button
        type="button"
        onClick={() => void handleClick()}
        data-testid="pwa-install-button"
        className={
          compact
            ? 'inline-flex min-h-8 items-center gap-1.5 rounded-lg border border-zinc-200/90 bg-white px-2.5 py-1 text-xs font-medium text-zinc-700 transition-[border-color,color,transform] duration-150 hover:border-zinc-300 hover:text-zinc-950 active:scale-[0.97] whitespace-nowrap'
            : 'inline-flex min-h-9 w-full items-center justify-center gap-2 rounded-lg border border-zinc-200/90 bg-white px-3 py-1.5 text-xs font-medium text-zinc-800 transition-[border-color,background-color,transform] duration-150 hover:border-zinc-300 hover:bg-zinc-50 active:scale-[0.97] whitespace-nowrap'
        }
      >
        <Download className="h-3.5 w-3.5 text-zinc-500" aria-hidden="true" />
        <span>{isInstallable ? 'Install Home Screen App' : 'Add to Home Screen'}</span>
      </button>

      <PWAInstallGuideModal
        open={guideOpen}
        isIOS={isIOS}
        onClose={() => setGuideOpen(false)}
      />
    </>
  );
}

export function OfflineIndicator() {
  const isOnline = useOnlineStatus();

  if (isOnline) return null;

  return (
    <div
      role="status"
      aria-live="polite"
      data-testid="offline-indicator"
      className="fixed bottom-4 left-4 z-50 flex items-center gap-2 rounded-lg border border-amber-300 bg-amber-50 px-3 py-2 text-xs font-medium text-amber-900 shadow-lg"
    >
      <WifiOff className="h-3.5 w-3.5 text-amber-700" aria-hidden="true" />
      <span>Offline mode: showing cached view until reconnected.</span>
    </div>
  );
}
