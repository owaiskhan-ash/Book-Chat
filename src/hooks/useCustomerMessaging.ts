import { useCallback, useEffect, useMemo, useState } from 'react';
import type { User } from 'firebase/auth';
import {
  addDoc,
  collection,
  deleteDoc,
  doc,
  getDoc,
  getDocs,
  limit,
  onSnapshot,
  query,
  serverTimestamp,
  setDoc,
  Timestamp,
  updateDoc,
  where,
} from 'firebase/firestore';
import { db, handleFirestoreError, OperationType } from '../firebase';
import {
  countUnreadAdminThreads,
  countUnreadDirectMessages,
  DROP_GROUPS,
  isSupportedCurrency,
  isValidAgeGroup,
  isValidBookCondition,
  isValidFulfillmentStatus,
  isValidHoldMinutes,
  MAX_MESSAGE_LENGTH,
  sanitizeDisplayName,
  sortDirectMessages,
  sortDirectMessageThreads,
  summarizeCustomerPurchases,
  truncateThreadPreview,
  type AgeGroup,
  type BookCondition,
  type CurrencyCode,
  type CustomerHistorySummary,
  type CustomerPurchaseRecord,
  type DeliveryDetailsItem,
  type DirectMessageItem,
  type DirectMessageThreadItem,
  type HoldMinutes,
  type ProductDropItem,
  type UserRole,
} from '../shared/dropEngine';

export interface SelectedCustomer {
  userId: string;
  displayName: string;
  initialTab?: 'history' | 'messages';
}

function toMillis(value: unknown, fallback = Date.now()): number {
  if (value instanceof Timestamp) {
    return value.toMillis();
  }
  if (
    value &&
    typeof value === 'object' &&
    'toMillis' in value &&
    typeof (value as { toMillis: unknown }).toMillis === 'function'
  ) {
    return (value as { toMillis: () => number }).toMillis();
  }
  if (typeof value === 'number' && Number.isFinite(value)) {
    return value;
  }
  return fallback;
}

function readLastDmReadMs(uid: string): number {
  if (typeof window === 'undefined' || !uid) return 0;
  try {
    const raw = window.localStorage.getItem(`bookstore_dm_read_${uid}`);
    const parsed = raw ? Number(raw) : 0;
    return Number.isFinite(parsed) ? parsed : 0;
  } catch {
    return 0;
  }
}

function writeLastDmReadMs(uid: string, ts: number) {
  if (typeof window === 'undefined' || !uid) return;
  try {
    window.localStorage.setItem(`bookstore_dm_read_${uid}`, String(ts));
  } catch {
    // ignore storage limits
  }
}

function mapDirectMessageDoc(
  id: string,
  data: Record<string, unknown>,
  fallbackCustomerId: string
): DirectMessageItem {
  return {
    id,
    customerId: String(data.customerId ?? fallbackCustomerId),
    senderId: String(data.senderId ?? ''),
    senderName: String(data.senderName ?? 'Member'),
    senderRole: data.senderRole === 'admin' ? 'admin' : 'buyer',
    text: String(data.text ?? ''),
    createdAt: toMillis(data.createdAt),
  };
}

async function syncDmThreadIndex(params: {
  customerId: string;
  customerName: string;
  lastMessageText: string;
  lastSenderRole: UserRole;
}) {
  const threadRef = doc(db, 'dmThreads', params.customerId);
  const safeCustomerName = sanitizeDisplayName(params.customerName, 'Customer');
  const preview = truncateThreadPreview(params.lastMessageText);

  try {
    if (params.lastSenderRole === 'admin') {
      await updateDoc(threadRef, {
        customerName: safeCustomerName,
        lastMessageText: preview,
        lastSenderRole: 'admin',
        lastMessageAt: serverTimestamp(),
        adminLastReadAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
    } else {
      await updateDoc(threadRef, {
        customerName: safeCustomerName,
        lastMessageText: preview,
        lastSenderRole: 'buyer',
        lastMessageAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
    }
  } catch {
    // Document does not exist yet - create it
    try {
      const payload: Record<string, unknown> = {
        customerId: params.customerId,
        inboxKey: 'admin',
        customerName: safeCustomerName,
        lastMessageText: preview,
        lastSenderRole: params.lastSenderRole,
        lastMessageAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      };
      if (params.lastSenderRole === 'admin') {
        payload.adminLastReadAt = serverTimestamp();
      }
      await setDoc(threadRef, payload);
    } catch {
      // Non-fatal so the DM itself still delivers even if thread index write fails
    }
  }
}

export function useBuyerDirectMessages(params: {
  user: User | null;
  displayName: string;
  enabled: boolean;
}) {
  const { user, displayName, enabled } = params;
  const uid = user?.uid ?? '';
  const isVerified = Boolean(user?.emailVerified);

  const [messages, setMessages] = useState<DirectMessageItem[]>([]);
  const [loading, setLoading] = useState(false);
  const [sending, setSending] = useState(false);
  const [lastReadMs, setLastReadMs] = useState<number>(() =>
    uid ? readLastDmReadMs(uid) : 0
  );

  useEffect(() => {
    setLastReadMs(uid ? readLastDmReadMs(uid) : 0);
  }, [uid]);

  useEffect(() => {
    if (!enabled || !uid || !isVerified) {
      setMessages([]);
      setLoading(false);
      return;
    }

    setLoading(true);
    const dmPath = `users/${uid}/directMessages`;
    const dmQuery = query(
      collection(db, 'users', uid, 'directMessages'),
      where('customerId', '==', uid),
      limit(100)
    );

    const unsubscribe = onSnapshot(
      dmQuery,
      (snapshot) => {
        const next: DirectMessageItem[] = [];
        snapshot.forEach((docSnap) => {
          next.push(
            mapDirectMessageDoc(
              docSnap.id,
              docSnap.data() as Record<string, unknown>,
              uid
            )
          );
        });
        setMessages(sortDirectMessages(next));
        setLoading(false);
      },
      (error) => {
        setLoading(false);
        try {
          handleFirestoreError(error, OperationType.LIST, dmPath);
        } catch {
          // Non-fatal so live drop browsing never crashes if DM listener is denied
        }
      }
    );

    return () => unsubscribe();
  }, [enabled, isVerified, uid]);

  const unreadCount = useMemo(
    () => countUnreadDirectMessages(messages, 'buyer', lastReadMs),
    [lastReadMs, messages]
  );

  const markAsRead = useCallback(() => {
    if (!uid) return;
    const latestMs =
      messages.length > 0
        ? Math.max(Date.now(), messages[messages.length - 1].createdAt)
        : Date.now();
    setLastReadMs(latestMs);
    writeLastDmReadMs(uid, latestMs);
  }, [messages, uid]);

  const sendMessage = useCallback(
    async (
      rawText: string
    ): Promise<{ ok: true } | { ok: false; error: string }> => {
      if (!user || !uid) {
        return { ok: false, error: 'Sign in with Google to send a message.' };
      }
      const trimmed = rawText.trim();
      if (!trimmed) {
        return { ok: false, error: 'Write a message first.' };
      }
      if (trimmed.length > MAX_MESSAGE_LENGTH) {
        return {
          ok: false,
          error: `Keep messages under ${MAX_MESSAGE_LENGTH} characters.`,
        };
      }

      const safeName = sanitizeDisplayName(
        displayName || user.displayName || 'Buyer',
        'Buyer'
      );
      const dmPath = `users/${uid}/directMessages`;
      setSending(true);
      try {
        await addDoc(collection(db, 'users', uid, 'directMessages'), {
          customerId: uid,
          senderId: uid,
          senderName: safeName,
          senderRole: 'buyer',
          text: trimmed,
          createdAt: serverTimestamp(),
        });
        await syncDmThreadIndex({
          customerId: uid,
          customerName: safeName,
          lastMessageText: trimmed,
          lastSenderRole: 'buyer',
        });
        markAsRead();
        return { ok: true };
      } catch (error) {
        try {
          handleFirestoreError(error, OperationType.CREATE, dmPath);
        } catch {
          // Return clean UI error message
        }
        return {
          ok: false,
          error: 'Could not send private message right now.',
        };
      } finally {
        setSending(false);
      }
    },
    [displayName, markAsRead, uid, user]
  );

  return {
    messages,
    loading,
    sending,
    unreadCount,
    markAsRead,
    sendMessage,
  };
}

export function useAdminCustomerInspector(params: {
  selectedCustomer: SelectedCustomer | null;
  isRoomAdmin: boolean;
  adminUser: User | null;
  adminDisplayName: string;
}) {
  const { selectedCustomer, isRoomAdmin, adminUser, adminDisplayName } = params;
  const customerId = selectedCustomer?.userId ?? '';

  const [historyLoading, setHistoryLoading] = useState(false);
  const [historyError, setHistoryError] = useState<string | null>(null);
  const [summary, setSummary] = useState<CustomerHistorySummary>(() =>
    summarizeCustomerPurchases([])
  );
  const [customerWhatsapp, setCustomerWhatsapp] = useState('');
  const [latestDelivery, setLatestDelivery] = useState<DeliveryDetailsItem | null>(
    null
  );
  const [directMessages, setDirectMessages] = useState<DirectMessageItem[]>([]);
  const [messagesLoading, setMessagesLoading] = useState(false);
  const [sendingMessage, setSendingMessage] = useState(false);
  const [deletingMessageId, setDeletingMessageId] = useState<string | null>(null);

  // Load cross-room purchase history, registered WhatsApp, and delivery details on demand
  useEffect(() => {
    if (!customerId || !isRoomAdmin || !adminUser) {
      setSummary(summarizeCustomerPurchases([]));
      setCustomerWhatsapp('');
      setLatestDelivery(null);
      setHistoryError(null);
      setHistoryLoading(false);
      return;
    }

    let cancelled = false;
    setHistoryLoading(true);
    setHistoryError(null);

    const loadHistory = async () => {
      try {
        const [profileSnap, ...groupResults] = await Promise.all([
          getDoc(doc(db, 'users', customerId)).catch(() => null),
          ...DROP_GROUPS.map(async (group) => {
            const [dropsSnap, deliveriesSnap] = await Promise.all([
              getDocs(
                query(
                  collection(db, 'rooms', group.id, 'drops'),
                  where('roomId', '==', group.id),
                  limit(150)
                )
              ).catch(() => null),
              getDocs(
                query(
                  collection(db, 'rooms', group.id, 'deliveries'),
                  where('roomId', '==', group.id),
                  limit(150)
                )
              ).catch(() => null),
            ]);
            return { group, dropsSnap, deliveriesSnap };
          }),
        ]);

        if (cancelled) return;

        let resolvedWhatsapp = '';
        if (profileSnap && profileSnap.exists()) {
          const pData = profileSnap.data();
          if (typeof pData.whatsappNumber === 'string') {
            resolvedWhatsapp = pData.whatsappNumber;
          }
        }

        const deliveryByDrop = new Map<string, DeliveryDetailsItem>();
        const allDeliveries: DeliveryDetailsItem[] = [];
        const purchaseRecords: CustomerPurchaseRecord[] = [];

        for (const { group, dropsSnap, deliveriesSnap } of groupResults) {
          if (deliveriesSnap) {
            deliveriesSnap.forEach((docSnap) => {
              const data = docSnap.data();
              if (String(data.buyerId ?? '') !== customerId) return;
              const entry: DeliveryDetailsItem = {
                id: docSnap.id,
                dropId: String(data.dropId ?? ''),
                buyerId: customerId,
                contactHandle: String(data.contactHandle ?? ''),
                shippingAddress: String(data.shippingAddress ?? ''),
                deliveryNote: String(data.deliveryNote ?? ''),
                createdAt: toMillis(data.createdAt),
                updatedAt: toMillis(data.updatedAt),
              };
              deliveryByDrop.set(`${group.id}:${entry.dropId}`, entry);
              allDeliveries.push(entry);
            });
          }

          if (dropsSnap) {
            dropsSnap.forEach((docSnap) => {
              const data = docSnap.data();
              if (
                data.status !== 'claimed' ||
                String(data.claimedById ?? '') !== customerId
              ) {
                return;
              }
              const currency: CurrencyCode = isSupportedCurrency(data.currency)
                ? data.currency
                : 'INR';
              const condition: BookCondition | undefined =
                typeof data.condition === 'string' &&
                data.condition !== '' &&
                isValidBookCondition(data.condition)
                  ? data.condition
                  : undefined;
              const ageGroup: AgeGroup | undefined =
                typeof data.ageGroup === 'string' &&
                data.ageGroup !== '' &&
                isValidAgeGroup(data.ageGroup)
                  ? data.ageGroup
                  : undefined;
              const holdMinutes: HoldMinutes = isValidHoldMinutes(data.holdMinutes)
                ? data.holdMinutes
                : 15;

              const drop: ProductDropItem = {
                id: docSnap.id,
                kind: 'product',
                title: String(data.title ?? 'Untitled Book'),
                author: data.author ? String(data.author) : undefined,
                ageGroup,
                condition,
                price: Number(data.price ?? 0),
                currency,
                note: String(data.note ?? ''),
                imageUrl: data.imageUrl ? String(data.imageUrl) : undefined,
                photoId: data.photoId ? String(data.photoId) : undefined,
                videoUrl: data.videoUrl ? String(data.videoUrl) : undefined,
                videoId: data.videoId ? String(data.videoId) : undefined,
                holdMinutes,
                claimConfirmed: data.claimConfirmed === true,
                fulfillmentStatus: isValidFulfillmentStatus(data.fulfillmentStatus)
                  ? data.fulfillmentStatus
                  : undefined,
                courierName: data.courierName ? String(data.courierName) : undefined,
                trackingCode: data.trackingCode ? String(data.trackingCode) : undefined,
                postedBy: String(data.postedBy ?? 'Host'),
                createdAt: toMillis(data.createdAt),
                status: 'claimed',
                claimedBy: data.claimedBy ? String(data.claimedBy) : undefined,
                claimedById: customerId,
                claimedAt: data.claimedAt
                  ? toMillis(data.claimedAt)
                  : undefined,
                claimCode: data.claimCode ? String(data.claimCode) : undefined,
              };

              purchaseRecords.push({
                roomId: group.id,
                roomName: group.name,
                drop,
                delivery: deliveryByDrop.get(`${group.id}:${drop.id}`) ?? null,
              });
            });
          }
        }

        allDeliveries.sort((a, b) => b.updatedAt - a.updatedAt);
        setLatestDelivery(allDeliveries[0] ?? null);
        setCustomerWhatsapp(
          resolvedWhatsapp || allDeliveries[0]?.contactHandle || ''
        );
        setSummary(summarizeCustomerPurchases(purchaseRecords));
      } catch (error) {
        if (!cancelled) {
          setHistoryError(
            error instanceof Error
              ? error.message
              : 'Could not load customer history.'
          );
        }
      } finally {
        if (!cancelled) {
          setHistoryLoading(false);
        }
      }
    };

    void loadHistory();
    return () => {
      cancelled = true;
    };
  }, [adminUser, customerId, isRoomAdmin]);

  // Live 1-on-1 private message thread for the selected customer
  useEffect(() => {
    if (!customerId || !isRoomAdmin || !adminUser) {
      setDirectMessages([]);
      setMessagesLoading(false);
      return;
    }

    setMessagesLoading(true);
    const dmPath = `users/${customerId}/directMessages`;
    const dmQuery = query(
      collection(db, 'users', customerId, 'directMessages'),
      where('customerId', '==', customerId),
      limit(100)
    );

    const unsubscribe = onSnapshot(
      dmQuery,
      (snapshot) => {
        const next: DirectMessageItem[] = [];
        snapshot.forEach((docSnap) => {
          next.push(
            mapDirectMessageDoc(
              docSnap.id,
              docSnap.data() as Record<string, unknown>,
              customerId
            )
          );
        });
        setDirectMessages(sortDirectMessages(next));
        setMessagesLoading(false);
      },
      (error) => {
        setMessagesLoading(false);
        try {
          handleFirestoreError(error, OperationType.LIST, dmPath);
        } catch {
          setHistoryError('Could not sync private messages right now.');
        }
      }
    );

    return () => unsubscribe();
  }, [adminUser, customerId, isRoomAdmin]);

  const sendPrivateMessage = useCallback(
    async (
      rawText: string
    ): Promise<{ ok: true } | { ok: false; error: string }> => {
      if (!adminUser || !isRoomAdmin || !customerId) {
        return { ok: false, error: 'Admin permission required.' };
      }
      const trimmed = rawText.trim();
      if (!trimmed) {
        return { ok: false, error: 'Write a message first.' };
      }
      if (trimmed.length > MAX_MESSAGE_LENGTH) {
        return {
          ok: false,
          error: `Keep messages under ${MAX_MESSAGE_LENGTH} characters.`,
        };
      }

      const safeName = sanitizeDisplayName(
        adminDisplayName || adminUser.displayName || 'Host',
        'Host'
      );
      const dmPath = `users/${customerId}/directMessages`;
      setSendingMessage(true);
      try {
        await addDoc(collection(db, 'users', customerId, 'directMessages'), {
          customerId,
          senderId: adminUser.uid,
          senderName: safeName,
          senderRole: 'admin',
          text: trimmed,
          createdAt: serverTimestamp(),
        });
        await syncDmThreadIndex({
          customerId,
          customerName: selectedCustomer?.displayName || 'Customer',
          lastMessageText: trimmed,
          lastSenderRole: 'admin',
        });
        return { ok: true };
      } catch (error) {
        try {
          handleFirestoreError(error, OperationType.CREATE, dmPath);
        } catch {
          // Return clean UI error
        }
        return {
          ok: false,
          error: 'Could not send private message right now.',
        };
      } finally {
        setSendingMessage(false);
      }
    },
    [adminDisplayName, adminUser, customerId, isRoomAdmin, selectedCustomer?.displayName]
  );

  const deletePrivateMessage = useCallback(
    async (messageId: string) => {
      if (!adminUser || !isRoomAdmin || !customerId) return;
      setDeletingMessageId(messageId);
      const dmPath = `users/${customerId}/directMessages/${messageId}`;
      try {
        await deleteDoc(doc(db, 'users', customerId, 'directMessages', messageId));
      } catch (error) {
        try {
          handleFirestoreError(error, OperationType.DELETE, dmPath);
        } catch {
          // ignore non-fatal delete error
        }
      } finally {
        setDeletingMessageId((curr) => (curr === messageId ? null : curr));
      }
    },
    [adminUser, customerId, isRoomAdmin]
  );

  return {
    historyLoading,
    historyError,
    summary,
    customerWhatsapp,
    latestDelivery,
    directMessages,
    messagesLoading,
    sendingMessage,
    deletingMessageId,
    sendPrivateMessage,
    deletePrivateMessage,
  };
}

export function useAdminInbox(params: {
  isRoomAdmin: boolean;
  adminUser: User | null;
}) {
  const { isRoomAdmin, adminUser } = params;
  const uid = adminUser?.uid ?? '';
  const isVerified = Boolean(adminUser?.emailVerified);

  const [threads, setThreads] = useState<DirectMessageThreadItem[]>([]);
  const [loading, setLoading] = useState(false);

  useEffect(() => {
    if (!isRoomAdmin || !uid || !isVerified) {
      setThreads([]);
      setLoading(false);
      return;
    }

    setLoading(true);
    const inboxQuery = query(
      collection(db, 'dmThreads'),
      where('inboxKey', '==', 'admin'),
      limit(100)
    );

    const unsubscribe = onSnapshot(
      inboxQuery,
      (snapshot) => {
        const next: DirectMessageThreadItem[] = [];
        snapshot.forEach((docSnap) => {
          const data = docSnap.data() as Record<string, unknown>;
          next.push({
            customerId: String(data.customerId ?? docSnap.id),
            customerName: String(data.customerName ?? 'Customer'),
            lastMessageText: String(data.lastMessageText ?? ''),
            lastSenderRole: data.lastSenderRole === 'admin' ? 'admin' : 'buyer',
            lastMessageAt: toMillis(data.lastMessageAt),
            adminLastReadAt: data.adminLastReadAt
              ? toMillis(data.adminLastReadAt)
              : undefined,
            updatedAt: toMillis(data.updatedAt),
          });
        });
        setThreads(sortDirectMessageThreads(next));
        setLoading(false);
      },
      (error) => {
        setLoading(false);
        try {
          handleFirestoreError(error, OperationType.LIST, 'dmThreads');
        } catch {
          // Non-fatal so main live room continues uninterrupted
        }
      }
    );

    return () => unsubscribe();
  }, [isRoomAdmin, isVerified, uid]);

  const unreadCount = useMemo(
    () => countUnreadAdminThreads(threads),
    [threads]
  );

  const markThreadRead = useCallback(
    async (customerId: string) => {
      if (!isRoomAdmin || !uid || !customerId) return;
      try {
        await updateDoc(doc(db, 'dmThreads', customerId), {
          adminLastReadAt: serverTimestamp(),
          updatedAt: serverTimestamp(),
        });
      } catch {
        // Ignore if thread doc has not been created yet
      }
    },
    [isRoomAdmin, uid]
  );

  return {
    threads,
    loading,
    unreadCount,
    markThreadRead,
  };
}

