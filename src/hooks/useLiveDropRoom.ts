import { useCallback, useEffect, useRef, useState } from 'react';
import {
  addChatMessage,
  addProductDrop,
  claimProductDrop,
  createEmptyRoomState,
  generateClaimCode,
  mergeFeedItem,
  relistProductDrop,
  type ProductDropItem,
  type RoomState,
  type UserRole,
} from '../shared/dropEngine';
import type { ClientEvent, ServerEvent } from '../shared/protocol';
import {
  clearDeviceCache,
  loadCachedIdentity,
  loadCachedRoomState,
  saveCachedIdentity,
  saveCachedRoomState,
  type CachedIdentity,
} from '../utils/ephemeralCache';

export interface FeedbackBanner {
  id: string;
  tone: 'neutral' | 'success' | 'error';
  message: string;
}

function getRequestedRoleFromUrl(): UserRole {
  if (typeof window === 'undefined') return 'admin';
  const params = new URLSearchParams(window.location.search);
  return params.get('role') === 'buyer' ? 'buyer' : 'admin';
}

export function useLiveDropRoom() {
  const urlRequestedRole = getRequestedRoleFromUrl();
  const isLockedBuyer = urlRequestedRole === 'buyer';

  const [identity, setIdentity] = useState<CachedIdentity>(() => loadCachedIdentity());
  const [isRoomAdmin, setIsRoomAdmin] = useState<boolean>(!isLockedBuyer);
  const [activeRole, setActiveRole] = useState<UserRole>(isLockedBuyer ? 'buyer' : 'admin');
  const cachedOnBoot = useRef<RoomState | null>(loadCachedRoomState());
  const [roomState, setRoomState] = useState<RoomState>(
    () => cachedOnBoot.current ?? createEmptyRoomState('local_boot')
  );
  const [hasHydrated, setHasHydrated] = useState<boolean>(Boolean(cachedOnBoot.current));
  const [onlineCount, setOnlineCount] = useState<number>(1);
  const [isConnected, setIsConnected] = useState<boolean>(false);
  const [feedback, setFeedback] = useState<FeedbackBanner | null>(null);
  const [claimingDropId, setClaimingDropId] = useState<string | null>(null);

  const wsRef = useRef<WebSocket | null>(null);
  const reconnectTimerRef = useRef<number | null>(null);
  const feedbackTimerRef = useRef<number | null>(null);
  const identityRef = useRef(identity);
  identityRef.current = identity;

  useEffect(() => {
    if (hasHydrated) return;
    const timer = window.setTimeout(() => setHasHydrated(true), 600);
    return () => window.clearTimeout(timer);
  }, [hasHydrated]);

  const showFeedback = useCallback(
    (message: string, tone: FeedbackBanner['tone'] = 'neutral') => {
      if (feedbackTimerRef.current) {
        window.clearTimeout(feedbackTimerRef.current);
      }
      setFeedback({ id: `${Date.now()}`, tone, message });
      feedbackTimerRef.current = window.setTimeout(() => {
        setFeedback(null);
      }, 4200);
    },
    []
  );

  const sendEvent = useCallback((event: ClientEvent): boolean => {
    const ws = wsRef.current;
    if (ws && ws.readyState === WebSocket.OPEN) {
      ws.send(JSON.stringify(event));
      return true;
    }
    return false;
  }, []);

  // Persist volatile copy in device sessionStorage only (auto-clears on tab close)
  useEffect(() => {
    saveCachedRoomState(roomState);
  }, [roomState]);

  useEffect(() => {
    saveCachedIdentity(identity);
  }, [identity]);

  useEffect(() => {
    let disposed = false;
    let retryMs = 800;

    const connect = () => {
      if (disposed) return;
      const protocol = window.location.protocol === 'https:' ? 'wss:' : 'ws:';
      const wsUrl = `${protocol}//${window.location.host}/ws`;
      const ws = new WebSocket(wsUrl);
      wsRef.current = ws;

      ws.onopen = () => {
        if (disposed) {
          ws.close();
          return;
        }
        retryMs = 800;
        setIsConnected(true);
        const current = identityRef.current;
        const hello: ClientEvent = {
          type: 'hello',
          clientId: current.clientId,
          requestedRole: urlRequestedRole,
          displayName: isLockedBuyer ? current.buyerName || 'Guest' : current.adminName,
        };
        ws.send(JSON.stringify(hello));
      };

      ws.onmessage = (event) => {
        try {
          const msg = JSON.parse(String(event.data)) as ServerEvent;
          switch (msg.type) {
            case 'room:init':
              setRoomState(msg.state);
              setHasHydrated(true);
              setIsRoomAdmin(msg.isAdmin);
              if (!msg.isAdmin) {
                setActiveRole('buyer');
              }
              setOnlineCount(msg.onlineCount);
              break;

            case 'presence:update':
              setOnlineCount(msg.onlineCount);
              break;

            case 'feed:item':
              setRoomState((prev) => ({
                ...prev,
                items: mergeFeedItem(prev.items, msg.item),
              }));
              break;

            case 'product:claimed':
              setClaimingDropId((current) =>
                current === msg.drop.id ? null : current
              );
              setRoomState((prev) => ({
                ...prev,
                items: mergeFeedItem(mergeFeedItem(prev.items, msg.drop), msg.notice),
              }));
              if (msg.drop.claimedById === identityRef.current.clientId) {
                showFeedback(
                  `You claimed ${msg.drop.title} (${msg.drop.claimCode}).`,
                  'success'
                );
              }
              break;

            case 'product:relisted':
              setRoomState((prev) => ({
                ...prev,
                items: mergeFeedItem(mergeFeedItem(prev.items, msg.drop), msg.notice),
              }));
              break;

            case 'claim:rejected':
              setClaimingDropId((current) =>
                current === msg.dropId ? null : current
              );
              if (msg.existingDrop) {
                setRoomState((prev) => ({
                  ...prev,
                  items: mergeFeedItem(prev.items, msg.existingDrop!),
                }));
              }
              showFeedback(msg.reason, 'error');
              break;

            case 'room:reset':
              setRoomState(msg.state);
              break;

            case 'error':
              showFeedback(msg.message, 'error');
              break;
          }
        } catch {
          // Ignore malformed frames
        }
      };

      ws.onclose = () => {
        if (disposed) return;
        setIsConnected(false);
        reconnectTimerRef.current = window.setTimeout(() => {
          retryMs = Math.min(retryMs * 1.5, 5000);
          connect();
        }, retryMs);
      };

      ws.onerror = () => {
        ws.close();
      };
    };

    connect();

    return () => {
      disposed = true;
      if (reconnectTimerRef.current) {
        window.clearTimeout(reconnectTimerRef.current);
      }
      if (feedbackTimerRef.current) {
        window.clearTimeout(feedbackTimerRef.current);
      }
      wsRef.current?.close();
    };
  }, [isLockedBuyer, showFeedback, urlRequestedRole]);

  const currentDisplayName =
    activeRole === 'admin' ? identity.adminName : identity.buyerName;

  const updateDisplayName = useCallback(
    (name: string) => {
      setIdentity((prev) =>
        activeRole === 'admin'
          ? { ...prev, adminName: name }
          : { ...prev, buyerName: name }
      );
    },
    [activeRole]
  );

  const switchViewRole = useCallback(
    (role: UserRole) => {
      if (!isRoomAdmin && role === 'admin') return;
      setActiveRole(role);
    },
    [isRoomAdmin]
  );

  const sendChat = useCallback(
    (text: string): { ok: true } | { ok: false; error: string } => {
      const trimmed = text.trim();
      if (!trimmed) {
        return { ok: false, error: 'Type a message before sending.' };
      }

      const clientMessageId = `msg_${Date.now()}_${Math.random().toString(36).slice(2, 7)}`;
      const displayName =
        activeRole === 'admin'
          ? identity.adminName.trim() || 'Host'
          : identity.buyerName.trim() || 'Guest';

      const sent = sendEvent({
        type: 'chat:send',
        clientMessageId,
        text: trimmed,
        displayName,
        asRole: activeRole,
      });

      if (!sent) {
        // Fallback to local temporary device cache if offline
        const local = addChatMessage(roomState, {
          id: clientMessageId,
          authorName: displayName,
          authorRole: activeRole,
          authorId: identity.clientId,
          text: trimmed,
          createdAt: Date.now(),
        });
        if (!local.ok) return { ok: false, error: local.error };
        setRoomState(local.state);
      }

      return { ok: true };
    },
    [activeRole, identity, roomState, sendEvent]
  );

  const dropProduct = useCallback(
    (input: {
      title: string;
      price: string;
      note: string;
      imageUrl?: string;
    }): { ok: true } | { ok: false; error: string } => {
      if (!isRoomAdmin) {
        return { ok: false, error: 'Only the room admin can post live products.' };
      }

      const clientDropId = `drop_${Date.now()}_${Math.random().toString(36).slice(2, 7)}`;
      const displayName = identity.adminName.trim() || 'Host';

      const previewCheck = addProductDrop(roomState, {
        id: clientDropId,
        title: input.title,
        price: input.price,
        note: input.note,
        imageUrl: input.imageUrl,
        postedBy: displayName,
        createdAt: Date.now(),
      });

      if (!previewCheck.ok) {
        return { ok: false, error: previewCheck.error };
      }

      const sent = sendEvent({
        type: 'product:drop',
        clientDropId,
        title: previewCheck.item.title,
        price: previewCheck.item.price,
        note: previewCheck.item.note,
        imageUrl: previewCheck.item.imageUrl,
        displayName,
      });

      if (!sent) {
        setRoomState(previewCheck.state);
      }

      showFeedback(`Posted "${previewCheck.item.title}" live in chat.`, 'neutral');
      return { ok: true };
    },
    [identity.adminName, isRoomAdmin, roomState, sendEvent, showFeedback]
  );

  const claimProduct = useCallback(
    (drop: ProductDropItem, explicitBuyerName?: string): boolean => {
      const buyerName = (explicitBuyerName ?? identity.buyerName).trim();
      if (!buyerName) {
        showFeedback('Enter your name to claim this piece.', 'error');
        return false;
      }

      if (explicitBuyerName && explicitBuyerName.trim() !== identity.buyerName) {
        setIdentity((prev) => ({ ...prev, buyerName: explicitBuyerName.trim() }));
      }

      setClaimingDropId(drop.id);

      const sent = sendEvent({
        type: 'product:claim',
        dropId: drop.id,
        buyerName,
      });

      if (!sent) {
        const local = claimProductDrop(roomState, {
          dropId: drop.id,
          buyerId: identity.clientId,
          buyerName,
          claimedAt: Date.now(),
          claimCode: generateClaimCode(),
          noticeId: `notice_${Date.now()}`,
        });
        setClaimingDropId(null);
        if (!local.ok) {
          showFeedback(local.message, 'error');
          return false;
        }
        setRoomState(local.state);
        showFeedback(`You claimed ${drop.title} (${local.drop.claimCode}).`, 'success');
      }

      return true;
    },
    [identity.buyerName, identity.clientId, roomState, sendEvent, showFeedback]
  );

  const relistProduct = useCallback(
    (dropId: string) => {
      if (!isRoomAdmin) return;
      const sent = sendEvent({
        type: 'product:relist',
        dropId,
      });
      if (!sent) {
        const local = relistProductDrop(roomState, {
          dropId,
          relistedAt: Date.now(),
          noticeId: `notice_${Date.now()}`,
        });
        if (local.ok) {
          setRoomState(local.state);
        }
      }
      showFeedback('Piece relisted as available.', 'neutral');
    },
    [isRoomAdmin, roomState, sendEvent, showFeedback]
  );

  const clearLiveRoom = useCallback(() => {
    if (!isRoomAdmin) return;
    clearDeviceCache();
    const sent = sendEvent({ type: 'room:clear' });
    if (!sent) {
      setRoomState(createEmptyRoomState(`sess_${Date.now()}`));
    }
    showFeedback('Live room and temporary cache cleared.', 'neutral');
  }, [isRoomAdmin, sendEvent, showFeedback]);

  const clearOnlyDeviceCache = useCallback(() => {
    clearDeviceCache();
    setRoomState(createEmptyRoomState(`local_${Date.now()}`));
    showFeedback('Temporary device cache cleared.', 'neutral');
  }, [showFeedback]);

  const loadSampleDrops = useCallback(() => {
    if (!isRoomAdmin) return;
    sendEvent({ type: 'room:seed' });
  }, [isRoomAdmin, sendEvent]);

  return {
    roomState,
    clientId: identity.clientId,
    isRoomAdmin,
    isLockedBuyer,
    activeRole,
    currentDisplayName,
    adminName: identity.adminName,
    buyerName: identity.buyerName,
    onlineCount,
    isConnected,
    hasHydrated,
    feedback,
    claimingDropId,
    dismissFeedback: () => setFeedback(null),
    updateDisplayName,
    switchViewRole,
    sendChat,
    dropProduct,
    claimProduct,
    relistProduct,
    clearLiveRoom,
    clearOnlyDeviceCache,
    loadSampleDrops,
  };
}
