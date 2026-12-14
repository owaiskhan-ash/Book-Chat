import { useCallback, useEffect, useMemo, useState } from 'react';
import { buildBuyerInviteUrl, type DropGroupId } from '../shared/dropEngine';
import { buildDropCalendarIcs } from '../shared/dropSchedule';

const ALERTS_PREF_KEY = 'aire-drop-alerts-v1';

export type DropAlertPermission = 'unsupported' | 'default' | 'granted' | 'denied';

export interface ToggleAlertsResult {
  ok: boolean;
  enabled: boolean;
  message: string;
}

function readPermission(): DropAlertPermission {
  if (typeof window === 'undefined' || !('Notification' in window)) {
    return 'unsupported';
  }
  return Notification.permission;
}

function readSavedAlertsPref(): boolean {
  if (typeof window === 'undefined') return false;
  try {
    return window.localStorage.getItem(ALERTS_PREF_KEY) === '1';
  } catch {
    return false;
  }
}

export function useDropNotifications(options: {
  isIOS: boolean;
  isInstalled: boolean;
}) {
  const [permission, setPermission] = useState<DropAlertPermission>(() =>
    readPermission()
  );
  const [enabled, setEnabled] = useState<boolean>(() => {
    const perm = readPermission();
    return perm === 'granted' && readSavedAlertsPref();
  });

  useEffect(() => {
    const syncPermission = () => {
      const next = readPermission();
      setPermission(next);
      if (next !== 'granted') {
        setEnabled(false);
      }
    };
    window.addEventListener('focus', syncPermission);
    return () => window.removeEventListener('focus', syncPermission);
  }, []);

  const notifyDropEvent = useCallback(
    async (payload: { title: string; body: string; tag?: string }) => {
      if (!enabled || permission !== 'granted') return;
      if (typeof window === 'undefined' || !('Notification' in window)) return;

      const notifOptions: NotificationOptions = {
        body: payload.body,
        icon: '/pwa-192x192.png',
        badge: '/pwa-192x192.png',
        tag: payload.tag,
      };

      try {
        if ('serviceWorker' in navigator) {
          const registration = await navigator.serviceWorker.getRegistration();
          if (registration && typeof registration.showNotification === 'function') {
            await registration.showNotification(payload.title, notifOptions);
            return;
          }
        }
      } catch {
        // Fallback to standard Notification API
      }

      try {
        new Notification(payload.title, notifOptions);
      } catch {
        // Ignore browser notification restrictions in embedded frames
      }
    },
    [enabled, permission]
  );

  const toggleAlerts = useCallback(async (): Promise<ToggleAlertsResult> => {
    if (enabled) {
      setEnabled(false);
      try {
        window.localStorage.setItem(ALERTS_PREF_KEY, '0');
      } catch {
        // ignore storage errors
      }
      return {
        ok: true,
        enabled: false,
        message: 'Drop notifications paused.',
      };
    }

    if (typeof window === 'undefined' || !('Notification' in window)) {
      if (options.isIOS && !options.isInstalled) {
        return {
          ok: false,
          enabled: false,
          message:
            'On iPhone, tap Add to Home Screen first to enable drop alerts.',
        };
      }
      return {
        ok: false,
        enabled: false,
        message:
          'Phone alerts are not supported in this browser. Use Add to Calendar for Mon/Wed/Fri reminders.',
      };
    }

    let currentPerm: NotificationPermission = Notification.permission;
    if (currentPerm === 'default') {
      try {
        currentPerm = await Notification.requestPermission();
      } catch {
        currentPerm = 'denied';
      }
    }

    setPermission(currentPerm);

    if (currentPerm !== 'granted') {
      setEnabled(false);
      return {
        ok: false,
        enabled: false,
        message:
          'Notifications are blocked in your browser settings. Allow notifications or add the Mon/Wed/Fri calendar reminder.',
      };
    }

    setEnabled(true);
    try {
      window.localStorage.setItem(ALERTS_PREF_KEY, '1');
    } catch {
      // ignore storage errors
    }

    return {
      ok: true,
      enabled: true,
      message: 'Drop alerts enabled. You will get pinged when books drop live.',
    };
  }, [enabled, options.isIOS, options.isInstalled]);

  return useMemo(
    () => ({
      permission,
      enabled,
      supported: permission !== 'unsupported',
      toggleAlerts,
      notifyDropEvent,
    }),
    [enabled, notifyDropEvent, permission, toggleAlerts]
  );
}

export function downloadDropCalendarReminder(groupId: DropGroupId): void {
  if (typeof window === 'undefined') return;
  const roomUrl = buildBuyerInviteUrl(window.location.origin, groupId);
  const ics = buildDropCalendarIcs({
    groupId,
    roomUrl,
    nowInput: new Date(),
  });
  const blob = new Blob([ics], { type: 'text/calendar;charset=utf-8' });
  const url = URL.createObjectURL(blob);
  const link = document.createElement('a');
  link.href = url;
  link.download = `bookstore-${groupId}-drops.ics`;
  document.body.appendChild(link);
  link.click();
  document.body.removeChild(link);
  URL.revokeObjectURL(url);
}
