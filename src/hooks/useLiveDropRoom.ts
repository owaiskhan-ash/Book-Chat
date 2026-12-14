import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  onAuthStateChanged,
  signInWithPopup,
  signOut,
  type User,
} from 'firebase/auth';
import {
  collection,
  deleteField,
  doc,
  getDoc,
  getDocs,
  limit,
  onSnapshot,
  query,
  runTransaction,
  serverTimestamp,
  setDoc,
  Timestamp,
  updateDoc,
  where,
  writeBatch,
} from 'firebase/firestore';
import {
  auth,
  BOOTSTRAP_ADMIN_EMAIL,
  db,
  googleProvider,
  handleFirestoreError,
  LIVE_ROOM_ID,
  OperationType,
} from '../firebase';
import {
  generateClaimCode,
  mergeLiveFeed,
  sanitizeDisplayName,
  validateChatInput,
  validateDropInput,
  type ChatMessageItem,
  type ProductDropItem,
  type UserRole,
} from '../shared/dropEngine';

export interface FeedbackBanner {
  id: string;
  tone: 'neutral' | 'success' | 'error';
  message: string;
}

function isBuyerInviteUrl(): boolean {
  if (typeof window === 'undefined') return false;
  const params = new URLSearchParams(window.location.search);
  return params.get('role') === 'buyer';
}

function toMillis(value: unknown, fallback: number): number {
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
  return fallback;
}

function createDocId(prefix: string): string {
  const rand =
    typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function'
      ? crypto.randomUUID().replace(/-/g, '').slice(0, 14)
      : Math.random().toString(36).slice(2, 12);
  return `${prefix}_${Date.now()}_${rand}`;
}

export function useLiveDropRoom() {
  const isBuyerInvite = isBuyerInviteUrl();

  const [authReady, setAuthReady] = useState(false);
  const [user, setUser] = useState<User | null>(null);
  const [signingIn, setSigningIn] = useState(false);
  const [authError, setAuthError] = useState<string | null>(null);

  const [isRoomAdmin, setIsRoomAdmin] = useState(false);
  const [activeRole, setActiveRole] = useState<UserRole>('buyer');
  const [adminName, setAdminName] = useState('Host');
  const [buyerName, setBuyerName] = useState('');

  const [roomActive, setRoomActive] = useState(false);
  const [roomChecked, setRoomChecked] = useState(false);
  const [drops, setDrops] = useState<ProductDropItem[]>([]);
  const [messages, setMessages] = useState<ChatMessageItem[]>([]);
  const [dropsLoaded, setDropsLoaded] = useState(false);
  const [messagesLoaded, setMessagesLoaded] = useState(false);

  const [feedback, setFeedback] = useState<FeedbackBanner | null>(null);
  const [claimingDropId, setClaimingDropId] = useState<string | null>(null);
  const [fatalError, setFatalError] = useState<Error | null>(null);

  const feedbackTimerRef = useRef<number | null>(null);

  // Re-throw structured Firestore errors during render so ErrorBoundary catches them cleanly
  if (fatalError) {
    throw fatalError;
  }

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

  useEffect(() => {
    return () => {
      if (feedbackTimerRef.current) {
        window.clearTimeout(feedbackTimerRef.current);
      }
    };
  }, []);

  // Auth Readiness Gate
  useEffect(() => {
    const unsubscribe = onAuthStateChanged(auth, async (nextUser) => {
      setUser(nextUser);
      setRoomChecked(false);
      setRoomActive(false);
      setDrops([]);
      setMessages([]);
      setDropsLoaded(false);
      setMessagesLoaded(false);

      if (!nextUser) {
        setIsRoomAdmin(false);
        setActiveRole('buyer');
        setAuthReady(true);
        return;
      }

      const defaultName = sanitizeDisplayName(
        nextUser.displayName ?? '',
        'Guest'
      );
      setBuyerName((prev) => (prev.trim() ? prev : defaultName));
      setAdminName((prev) =>
        prev.trim() && prev !== 'Host'
          ? prev
          : sanitizeDisplayName(nextUser.displayName ?? '', 'Host')
      );

      let adminFlag =
        nextUser.emailVerified &&
        nextUser.email === BOOTSTRAP_ADMIN_EMAIL;

      if (!adminFlag && nextUser.emailVerified) {
        const adminPath = `admins/${nextUser.uid}`;
        try {
          const adminSnap = await getDoc(doc(db, 'admins', nextUser.uid));
          adminFlag = adminSnap.exists();
        } catch (error) {
          try {
            handleFirestoreError(error, OperationType.GET, adminPath);
          } catch (wrapped) {
            setFatalError(wrapped as Error);
          }
          setAuthReady(true);
          return;
        }
      }

      setIsRoomAdmin(adminFlag);
      setActiveRole(adminFlag && !isBuyerInvite ? 'admin' : 'buyer');
      setAuthReady(true);
    });

    return unsubscribe;
  }, [isBuyerInvite]);

  // Verify or initialize parent /rooms/live document once authenticated
  useEffect(() => {
    const uid = user?.uid;
    if (!authReady || !uid) return;

    let cancelled = false;
    const roomPath = `rooms/${LIVE_ROOM_ID}`;
    const roomRef = doc(db, 'rooms', LIVE_ROOM_ID);

    const ensureRoom = async () => {
      try {
        const snap = await getDoc(roomRef);
        if (cancelled) return;

        if (snap.exists()) {
          const data = snap.data();
          setRoomActive(Boolean(data.isActive));
          setRoomChecked(true);
          return;
        }

        if (isRoomAdmin) {
          await setDoc(roomRef, {
            title: 'Aire Live Drop',
            isActive: true,
            ownerId: uid,
            createdAt: serverTimestamp(),
            updatedAt: serverTimestamp(),
          });
          if (!cancelled) {
            setRoomActive(true);
            setRoomChecked(true);
          }
        } else {
          setRoomActive(false);
          setRoomChecked(true);
        }
      } catch (error) {
        if (!cancelled) {
          try {
            handleFirestoreError(error, OperationType.WRITE, roomPath);
          } catch (wrapped) {
            setFatalError(wrapped as Error);
          }
        }
      }
    };

    ensureRoom();
    return () => {
      cancelled = true;
    };
  }, [authReady, isRoomAdmin, user?.uid]);

  // Bounded live listeners for drops and messages (strictly gated on authReady, user, and roomActive)
  useEffect(() => {
    const uid = user?.uid;
    if (!authReady || !uid || !roomActive) return;

    const dropsPath = `rooms/${LIVE_ROOM_ID}/drops`;
    const messagesPath = `rooms/${LIVE_ROOM_ID}/messages`;

    const dropsQuery = query(
      collection(db, 'rooms', LIVE_ROOM_ID, 'drops'),
      where('roomId', '==', LIVE_ROOM_ID),
      limit(100)
    );

    const messagesQuery = query(
      collection(db, 'rooms', LIVE_ROOM_ID, 'messages'),
      where('roomId', '==', LIVE_ROOM_ID),
      limit(100)
    );

    const unsubDrops = onSnapshot(
      dropsQuery,
      (snapshot) => {
        const now = Date.now();
        const parsed: ProductDropItem[] = snapshot.docs.map((d) => {
          const data = d.data();
          const status = data.status === 'claimed' ? 'claimed' : 'available';
          return {
            id: d.id,
            kind: 'product',
            title: String(data.title ?? ''),
            price: Number(data.price ?? 0),
            currency: String(data.currency ?? 'USD'),
            note: String(data.note ?? ''),
            imageUrl:
              typeof data.imageUrl === 'string' && data.imageUrl.length > 0
                ? data.imageUrl
                : undefined,
            postedBy: String(data.postedBy ?? 'Host'),
            postedById:
              typeof data.postedById === 'string' ? data.postedById : undefined,
            createdAt: toMillis(data.createdAt, now),
            status,
            claimedBy:
              status === 'claimed' && typeof data.claimedBy === 'string'
                ? data.claimedBy
                : undefined,
            claimedById:
              status === 'claimed' && typeof data.claimedById === 'string'
                ? data.claimedById
                : undefined,
            claimCode:
              status === 'claimed' && typeof data.claimCode === 'string'
                ? data.claimCode
                : undefined,
            claimedAt:
              status === 'claimed'
                ? toMillis(data.claimedAt, now)
                : undefined,
          };
        });
        setDrops(parsed);
        setDropsLoaded(true);
      },
      (error) => {
        try {
          handleFirestoreError(error, OperationType.LIST, dropsPath);
        } catch (wrapped) {
          setFatalError(wrapped as Error);
        }
      }
    );

    const unsubMessages = onSnapshot(
      messagesQuery,
      (snapshot) => {
        const now = Date.now();
        const parsed: ChatMessageItem[] = snapshot.docs.map((d) => {
          const data = d.data();
          return {
            id: d.id,
            kind: 'chat',
            authorName: String(data.authorName ?? 'Guest'),
            authorRole: data.authorRole === 'admin' ? 'admin' : 'buyer',
            authorId: String(data.authorId ?? ''),
            text: String(data.text ?? ''),
            createdAt: toMillis(data.createdAt, now),
          };
        });
        setMessages(parsed);
        setMessagesLoaded(true);
      },
      (error) => {
        try {
          handleFirestoreError(error, OperationType.LIST, messagesPath);
        } catch (wrapped) {
          setFatalError(wrapped as Error);
        }
      }
    );

    return () => {
      unsubDrops();
      unsubMessages();
    };
  }, [authReady, roomActive, user?.uid]);

  const items = useMemo(
    () => mergeLiveFeed(drops, messages),
    [drops, messages]
  );

  const handleSignIn = useCallback(async () => {
    setSigningIn(true);
    setAuthError(null);
    try {
      await signInWithPopup(auth, googleProvider);
    } catch (error) {
      const msg =
        error instanceof Error ? error.message : 'Sign-in was cancelled.';
      setAuthError(
        msg.includes('popup-closed-by-user')
          ? 'Sign-in window was closed. Click below to try again.'
          : msg
      );
    } finally {
      setSigningIn(false);
    }
  }, []);

  const handleSignOut = useCallback(async () => {
    try {
      await signOut(auth);
    } catch (error) {
      showFeedback(
        error instanceof Error ? error.message : 'Could not sign out.',
        'error'
      );
    }
  }, [showFeedback]);

  const currentDisplayName = activeRole === 'admin' ? adminName : buyerName;

  const updateDisplayName = useCallback(
    (name: string) => {
      if (activeRole === 'admin') {
        setAdminName(name);
      } else {
        setBuyerName(name);
      }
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
    async (text: string): Promise<{ ok: true } | { ok: false; error: string }> => {
      if (!user) {
        return { ok: false, error: 'Sign in to send a message.' };
      }
      if (!roomActive) {
        return { ok: false, error: 'The live room is not open yet.' };
      }

      const check = validateChatInput(text);
      if (!check.valid) {
        return { ok: false, error: check.error };
      }

      const messageId = createDocId('msg');
      const messagePath = `rooms/${LIVE_ROOM_ID}/messages/${messageId}`;
      const effectiveRole: UserRole =
        isRoomAdmin && activeRole === 'admin' ? 'admin' : 'buyer';
      const authorName = sanitizeDisplayName(
        effectiveRole === 'admin' ? adminName : buyerName,
        effectiveRole === 'admin' ? 'Host' : 'Guest'
      );

      try {
        await setDoc(doc(db, 'rooms', LIVE_ROOM_ID, 'messages', messageId), {
          roomId: LIVE_ROOM_ID,
          authorName,
          authorRole: effectiveRole,
          authorId: user.uid,
          text: check.text,
          createdAt: serverTimestamp(),
        });
        return { ok: true };
      } catch (error) {
        try {
          handleFirestoreError(error, OperationType.CREATE, messagePath);
        } catch (wrapped) {
          setFatalError(wrapped as Error);
        }
        return { ok: false, error: 'Could not send message.' };
      }
    },
    [activeRole, adminName, buyerName, isRoomAdmin, roomActive, user]
  );

  const dropProduct = useCallback(
    async (input: {
      title: string;
      price: string;
      note: string;
      imageUrl?: string;
    }): Promise<{ ok: true } | { ok: false; error: string }> => {
      if (!user || !isRoomAdmin) {
        return { ok: false, error: 'Only the room admin can post live products.' };
      }
      if (!roomActive) {
        return { ok: false, error: 'The live room is still initializing.' };
      }

      const check = validateDropInput({
        title: input.title,
        price: input.price,
        note: input.note,
        imageUrl: input.imageUrl,
      });
      if (!check.valid) {
        return { ok: false, error: check.error };
      }

      const dropId = createDocId('drop');
      const dropPath = `rooms/${LIVE_ROOM_ID}/drops/${dropId}`;
      const postedBy = sanitizeDisplayName(adminName, 'Host');

      try {
        await setDoc(doc(db, 'rooms', LIVE_ROOM_ID, 'drops', dropId), {
          roomId: LIVE_ROOM_ID,
          title: check.title,
          price: check.price,
          currency: 'USD',
          note: check.note,
          imageUrl: check.imageUrl,
          postedBy,
          postedById: user.uid,
          status: 'available',
          claimedBy: '',
          claimedById: '',
          claimCode: '',
          createdAt: serverTimestamp(),
          updatedAt: serverTimestamp(),
        });
        showFeedback(`Posted "${check.title}" live in chat.`, 'neutral');
        return { ok: true };
      } catch (error) {
        try {
          handleFirestoreError(error, OperationType.CREATE, dropPath);
        } catch (wrapped) {
          setFatalError(wrapped as Error);
        }
        return { ok: false, error: 'Could not post live product.' };
      }
    },
    [adminName, isRoomAdmin, roomActive, showFeedback, user]
  );

  const claimProduct = useCallback(
    async (
      drop: ProductDropItem,
      explicitBuyerName?: string
    ): Promise<boolean> => {
      if (!user) {
        showFeedback('Sign in to claim this piece.', 'error');
        return false;
      }

      const safeName = (explicitBuyerName ?? buyerName)
        .replace(/\s+/g, ' ')
        .trim()
        .slice(0, 32);
      if (!safeName) {
        showFeedback('Enter your name to claim this piece.', 'error');
        return false;
      }

      if (explicitBuyerName && safeName !== buyerName) {
        setBuyerName(safeName);
      }

      setClaimingDropId(drop.id);
      const dropPath = `rooms/${LIVE_ROOM_ID}/drops/${drop.id}`;
      const dropRef = doc(db, 'rooms', LIVE_ROOM_ID, 'drops', drop.id);
      const claimCode = generateClaimCode();

      try {
        await runTransaction(db, async (tx) => {
          const snap = await tx.get(dropRef);
          if (!snap.exists()) {
            throw new Error('DROP_NOT_FOUND');
          }
          const data = snap.data();
          if (data.status !== 'available') {
            throw new Error(
              `ALREADY_CLAIMED:${String(data.claimedBy || 'another buyer')}`
            );
          }

          tx.update(dropRef, {
            status: 'claimed',
            claimedBy: safeName,
            claimedById: user.uid,
            claimCode,
            claimedAt: serverTimestamp(),
            updatedAt: serverTimestamp(),
          });
        });

        showFeedback(`You claimed ${drop.title} (${claimCode}).`, 'success');
        return true;
      } catch (error) {
        if (error instanceof Error) {
          if (error.message === 'DROP_NOT_FOUND') {
            showFeedback('This piece is no longer in the room.', 'error');
            return false;
          }
          if (error.message.startsWith('ALREADY_CLAIMED:')) {
            const winner = error.message.slice('ALREADY_CLAIMED:'.length);
            showFeedback(`Already claimed by ${winner}.`, 'error');
            return false;
          }
        }
        try {
          handleFirestoreError(error, OperationType.UPDATE, dropPath);
        } catch (wrapped) {
          setFatalError(wrapped as Error);
        }
        return false;
      } finally {
        setClaimingDropId((current) => (current === drop.id ? null : current));
      }
    },
    [buyerName, showFeedback, user]
  );

  const relistProduct = useCallback(
    async (dropId: string) => {
      if (!user || !isRoomAdmin) return;
      const dropPath = `rooms/${LIVE_ROOM_ID}/drops/${dropId}`;
      try {
        await updateDoc(doc(db, 'rooms', LIVE_ROOM_ID, 'drops', dropId), {
          status: 'available',
          claimedBy: '',
          claimedById: '',
          claimCode: '',
          claimedAt: deleteField(),
          updatedAt: serverTimestamp(),
        });
        showFeedback('Piece relisted as available.', 'neutral');
      } catch (error) {
        try {
          handleFirestoreError(error, OperationType.UPDATE, dropPath);
        } catch (wrapped) {
          setFatalError(wrapped as Error);
        }
      }
    },
    [isRoomAdmin, showFeedback, user]
  );

  const clearLiveRoom = useCallback(async () => {
    if (!user || !isRoomAdmin) return;
    const roomPath = `rooms/${LIVE_ROOM_ID}`;
    try {
      const [dropsSnap, msgsSnap] = await Promise.all([
        getDocs(
          query(
            collection(db, 'rooms', LIVE_ROOM_ID, 'drops'),
            where('roomId', '==', LIVE_ROOM_ID),
            limit(200)
          )
        ),
        getDocs(
          query(
            collection(db, 'rooms', LIVE_ROOM_ID, 'messages'),
            where('roomId', '==', LIVE_ROOM_ID),
            limit(200)
          )
        ),
      ]);

      const allDocs = [...dropsSnap.docs, ...msgsSnap.docs];
      if (allDocs.length === 0) {
        showFeedback('The live room is already clear.', 'neutral');
        return;
      }

      const batch = writeBatch(db);
      for (const d of allDocs) {
        batch.delete(d.ref);
      }
      await batch.commit();
      showFeedback('Live room cleared for everyone.', 'neutral');
    } catch (error) {
      try {
        handleFirestoreError(error, OperationType.DELETE, roomPath);
      } catch (wrapped) {
        setFatalError(wrapped as Error);
      }
    }
  }, [isRoomAdmin, showFeedback, user]);

  const hasHydrated =
    authReady &&
    (!user || (roomChecked && (!roomActive || (dropsLoaded && messagesLoaded))));

  return {
    authReady,
    user,
    isBuyerInvite,
    signingIn,
    authError,
    handleSignIn,
    handleSignOut,
    items,
    clientId: user?.uid ?? '',
    isRoomAdmin,
    activeRole,
    currentDisplayName,
    adminName,
    buyerName,
    roomActive,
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
  };
}
