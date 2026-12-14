import { useCallback, useEffect, useState } from 'react';
import type { User } from 'firebase/auth';
import {
  collection,
  deleteField,
  doc,
  getDoc,
  getDocs,
  limit,
  query,
  serverTimestamp,
  Timestamp,
  updateDoc,
  where,
  writeBatch,
} from 'firebase/firestore';
import { db, handleFirestoreError, OperationType } from '../firebase';
import {
  DROP_GROUPS,
  groupCustomerOrders,
  isSupportedCurrency,
  isValidAgeGroup,
  isValidBookCondition,
  isValidFulfillmentStatus,
  isValidHoldMinutes,
  MAX_COURIER_NAME_LENGTH,
  MAX_TRACKING_CODE_LENGTH,
  type AgeGroup,
  type BookCondition,
  type CurrencyCode,
  type CustomerOrderGroup,
  type CustomerPurchaseRecord,
  type DeliveryDetailsItem,
  type DropGroupId,
  type FulfillmentStatus,
  type HoldMinutes,
  type ProductDropItem,
} from '../shared/dropEngine';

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

export function useAdminOrders(params: {
  open: boolean;
  isRoomAdmin: boolean;
  adminUser: User | null;
}) {
  const { open, isRoomAdmin, adminUser } = params;
  const uid = adminUser?.uid ?? '';
  const isVerified = Boolean(adminUser?.emailVerified);

  const [orders, setOrders] = useState<CustomerOrderGroup[]>([]);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [busyKey, setBusyKey] = useState<string | null>(null);
  const [reloadNonce, setReloadNonce] = useState(0);

  const refresh = useCallback(() => {
    setReloadNonce((n) => n + 1);
  }, []);

  useEffect(() => {
    if (!open || !isRoomAdmin || !uid || !isVerified) {
      return;
    }

    let cancelled = false;
    setLoading(true);
    setError(null);

    const loadAllOrders = async () => {
      try {
        const groupResults = await Promise.all(
          DROP_GROUPS.map(async (group) => {
            const [dropsSnap, deliveriesSnap] = await Promise.all([
              getDocs(
                query(
                  collection(db, 'rooms', group.id, 'drops'),
                  where('roomId', '==', group.id),
                  limit(200)
                )
              ).catch(() => null),
              getDocs(
                query(
                  collection(db, 'rooms', group.id, 'deliveries'),
                  where('roomId', '==', group.id),
                  limit(200)
                )
              ).catch(() => null),
            ]);
            return { group, dropsSnap, deliveriesSnap };
          })
        );

        if (cancelled) return;

        const deliveryMap = new Map<string, DeliveryDetailsItem>();
        const records: CustomerPurchaseRecord[] = [];
        const customerIds = new Set<string>();

        for (const { group, dropsSnap, deliveriesSnap } of groupResults) {
          if (deliveriesSnap) {
            deliveriesSnap.forEach((docSnap) => {
              const data = docSnap.data();
              const buyerId = String(data.buyerId ?? '');
              const dropId = String(data.dropId ?? '');
              if (!buyerId || !dropId) return;
              deliveryMap.set(`${group.id}:${dropId}:${buyerId}`, {
                id: docSnap.id,
                dropId,
                buyerId,
                contactHandle: String(data.contactHandle ?? ''),
                shippingAddress: String(data.shippingAddress ?? ''),
                deliveryNote: String(data.deliveryNote ?? ''),
                createdAt: toMillis(data.createdAt),
                updatedAt: toMillis(data.updatedAt),
              });
            });
          }

          if (dropsSnap) {
            dropsSnap.forEach((docSnap) => {
              const data = docSnap.data();
              if (data.status !== 'claimed') return;

              const claimedById = data.claimedById ? String(data.claimedById) : '';
              if (claimedById) {
                customerIds.add(claimedById);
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
                claimedById: claimedById || undefined,
                claimedAt: data.claimedAt ? toMillis(data.claimedAt) : undefined,
                claimCode: data.claimCode ? String(data.claimCode) : undefined,
              };

              const delivery = claimedById
                ? deliveryMap.get(`${group.id}:${drop.id}:${claimedById}`) ?? null
                : null;

              records.push({
                roomId: group.id,
                roomName: group.name,
                drop,
                delivery,
              });
            });
          }
        }

        // Fetch registered WhatsApp numbers for unique customers (bounded, parallel)
        const whatsappByCustomerId: Record<string, string> = {};
        const uniqueIds = Array.from(customerIds).slice(0, 60);
        const profileSnaps = await Promise.all(
          uniqueIds.map((cid) =>
            getDoc(doc(db, 'users', cid)).catch(() => null)
          )
        );
        if (cancelled) return;

        profileSnaps.forEach((snap, idx) => {
          if (snap && snap.exists()) {
            const pData = snap.data();
            if (typeof pData.whatsappNumber === 'string' && pData.whatsappNumber.trim()) {
              whatsappByCustomerId[uniqueIds[idx]] = pData.whatsappNumber.trim();
            }
          }
        });

        setOrders(
          groupCustomerOrders({
            records,
            whatsappByCustomerId,
          })
        );
      } catch (err) {
        if (!cancelled) {
          setError(
            err instanceof Error ? err.message : 'Could not load orders right now.'
          );
        }
      } finally {
        if (!cancelled) {
          setLoading(false);
        }
      }
    };

    void loadAllOrders();
    return () => {
      cancelled = true;
    };
  }, [isRoomAdmin, isVerified, open, reloadNonce, uid]);

  const updateItemFulfillment = useCallback(
    async (input: {
      roomId: DropGroupId;
      dropId: string;
      status: FulfillmentStatus;
      courierName?: string;
      trackingCode?: string;
    }): Promise<{ ok: true } | { ok: false; error: string }> => {
      if (!isRoomAdmin || !uid) {
        return { ok: false, error: 'Admin permission required.' };
      }

      const key = `${input.roomId}:${input.dropId}`;
      setBusyKey(key);
      const dropPath = `rooms/${input.roomId}/drops/${input.dropId}`;
      const cleanCourier = (input.courierName ?? '')
        .trim()
        .slice(0, MAX_COURIER_NAME_LENGTH);
      const cleanTracking = (input.trackingCode ?? '')
        .trim()
        .slice(0, MAX_TRACKING_CODE_LENGTH);

      try {
        await updateDoc(doc(db, 'rooms', input.roomId, 'drops', input.dropId), {
          fulfillmentStatus: input.status,
          claimConfirmed: input.status !== 'pending',
          courierName: cleanCourier,
          trackingCode: cleanTracking,
          updatedAt: serverTimestamp(),
        });

        setOrders((prev) =>
          groupCustomerOrders({
            records: prev.flatMap((group) =>
              group.records.map((rec) =>
                rec.roomId === input.roomId && rec.drop.id === input.dropId
                  ? {
                      ...rec,
                      drop: {
                        ...rec.drop,
                        fulfillmentStatus: input.status,
                        claimConfirmed: input.status !== 'pending',
                        courierName: cleanCourier || undefined,
                        trackingCode: cleanTracking || undefined,
                      },
                    }
                  : rec
              )
            ),
            whatsappByCustomerId: Object.fromEntries(
              prev.map((g) => [g.customerId, g.whatsappNumber])
            ),
          })
        );

        return { ok: true };
      } catch (err) {
        try {
          handleFirestoreError(err, OperationType.UPDATE, dropPath);
        } catch {
          // Return clean UI error
        }
        return { ok: false, error: 'Could not update order status right now.' };
      } finally {
        setBusyKey((curr) => (curr === key ? null : curr));
      }
    },
    [isRoomAdmin, uid]
  );

  const bulkUpdateOrderFulfillment = useCallback(
    async (input: {
      customerId: string;
      items: readonly { roomId: DropGroupId; dropId: string }[];
      status: FulfillmentStatus;
      courierName?: string;
      trackingCode?: string;
    }): Promise<{ ok: true } | { ok: false; error: string }> => {
      if (!isRoomAdmin || !uid || input.items.length === 0) {
        return { ok: false, error: 'Admin permission required.' };
      }

      const key = `bulk:${input.customerId}`;
      setBusyKey(key);
      const cleanCourier = (input.courierName ?? '')
        .trim()
        .slice(0, MAX_COURIER_NAME_LENGTH);
      const cleanTracking = (input.trackingCode ?? '')
        .trim()
        .slice(0, MAX_TRACKING_CODE_LENGTH);

      try {
        const batch = writeBatch(db);
        const itemKeySet = new Set<string>();
        for (const item of input.items) {
          itemKeySet.add(`${item.roomId}:${item.dropId}`);
          const payload: Record<string, unknown> = {
            fulfillmentStatus: input.status,
            claimConfirmed: input.status !== 'pending',
            updatedAt: serverTimestamp(),
          };
          if (input.courierName !== undefined) {
            payload.courierName = cleanCourier;
          }
          if (input.trackingCode !== undefined) {
            payload.trackingCode = cleanTracking;
          }
          batch.update(doc(db, 'rooms', item.roomId, 'drops', item.dropId), payload);
        }
        await batch.commit();

        setOrders((prev) =>
          groupCustomerOrders({
            records: prev.flatMap((group) =>
              group.records.map((rec) =>
                itemKeySet.has(`${rec.roomId}:${rec.drop.id}`)
                  ? {
                      ...rec,
                      drop: {
                        ...rec.drop,
                        fulfillmentStatus: input.status,
                        claimConfirmed: input.status !== 'pending',
                        courierName:
                          input.courierName !== undefined
                            ? cleanCourier || undefined
                            : rec.drop.courierName,
                        trackingCode:
                          input.trackingCode !== undefined
                            ? cleanTracking || undefined
                            : rec.drop.trackingCode,
                      },
                    }
                  : rec
              )
            ),
            whatsappByCustomerId: Object.fromEntries(
              prev.map((g) => [g.customerId, g.whatsappNumber])
            ),
          })
        );

        return { ok: true };
      } catch (err) {
        try {
          handleFirestoreError(err, OperationType.UPDATE, `bulk-orders/${input.customerId}`);
        } catch {
          // Return clean UI error
        }
        return { ok: false, error: 'Could not update customer order right now.' };
      } finally {
        setBusyKey((curr) => (curr === key ? null : curr));
      }
    },
    [isRoomAdmin, uid]
  );

  const relistOrderItem = useCallback(
    async (input: {
      roomId: DropGroupId;
      dropId: string;
    }): Promise<{ ok: true } | { ok: false; error: string }> => {
      if (!isRoomAdmin || !uid) {
        return { ok: false, error: 'Admin permission required.' };
      }
      const key = `${input.roomId}:${input.dropId}`;
      setBusyKey(key);
      const dropPath = `rooms/${input.roomId}/drops/${input.dropId}`;
      try {
        await updateDoc(doc(db, 'rooms', input.roomId, 'drops', input.dropId), {
          status: 'available',
          claimConfirmed: false,
          fulfillmentStatus: '',
          courierName: '',
          trackingCode: '',
          claimedBy: '',
          claimedById: '',
          claimCode: '',
          claimedAt: deleteField(),
          updatedAt: serverTimestamp(),
        });

        setOrders((prev) =>
          groupCustomerOrders({
            records: prev.flatMap((group) =>
              group.records.filter(
                (rec) => !(rec.roomId === input.roomId && rec.drop.id === input.dropId)
              )
            ),
            whatsappByCustomerId: Object.fromEntries(
              prev.map((g) => [g.customerId, g.whatsappNumber])
            ),
          })
        );
        return { ok: true };
      } catch (err) {
        try {
          handleFirestoreError(err, OperationType.UPDATE, dropPath);
        } catch {
          // ignore
        }
        return { ok: false, error: 'Could not unhold book right now.' };
      } finally {
        setBusyKey((curr) => (curr === key ? null : curr));
      }
    },
    [isRoomAdmin, uid]
  );

  return {
    orders,
    loading,
    error,
    busyKey,
    refresh,
    updateItemFulfillment,
    bulkUpdateOrderFulfillment,
    relistOrderItem,
  };
}
