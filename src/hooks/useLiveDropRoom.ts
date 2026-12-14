import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  onAuthStateChanged,
  signInWithPopup,
  signOut,
  type User,
} from 'firebase/auth';
import {
  collection,
  deleteDoc,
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
  getDropWaitlist,
  isSupportedCurrency,
  isValidBookCondition,
  isValidHoldMinutes,
  mergeLiveFeed,
  PHOTO_DATA_URL_PATTERN,
  MAX_PHOTO_DATA_URL_LENGTH,
  sanitizeDisplayName,
  validateChatInput,
  validateDropInput,
  type BookCondition,
  type ChatMessageItem,
  type CurrencyCode,
  type HoldMinutes,
  type ProductDropItem,
  type UserRole,
  type WaitlistEntryItem,
} from '../shared/dropEngine';

export interface FeedbackBanner {
  id: string;
  tone: 'neutral' | 'success' | 'error';
  message: string;
}

export interface BookDropPayload {
  title: string;
  author?: string;
  condition?: BookCondition;
  price: string;
  currency: CurrencyCode;
  note: string;
  imageUrl?: string;
  photoDataUrl?: string | null;
  removeExistingPhoto?: boolean;
  holdMinutes: HoldMinutes;
}

const CURRENCY_STORAGE_KEY = 'aire_preferred_currency';

function loadPreferredCurrency(): CurrencyCode {
  try {
    const saved = window.localStorage.getItem(CURRENCY_STORAGE_KEY);
    if (isSupportedCurrency(saved)) return saved;
  } catch {
    // ignore storage access issues
  }
  return 'USD';
}

function savePreferredCurrency(currency: CurrencyCode): void {
  try {
    window.localStorage.setItem(CURRENCY_STORAGE_KEY, currency);
  } catch {
    // ignore storage access issues
  }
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
  const [signInModalOpen, setSignInModalOpen] = useState(false);
  const [authPromptReason, setAuthPromptReason] = useState<string | null>(null);

  const [isRoomAdmin, setIsRoomAdmin] = useState(false);
  const [activeRole, setActiveRole] = useState<UserRole>('buyer');
  const [adminName, setAdminName] = useState('Host');
  const [buyerName, setBuyerName] = useState('');
  const [preferredCurrency, setPreferredCurrency] = useState<CurrencyCode>(() =>
    loadPreferredCurrency()
  );

  const [roomActive, setRoomActive] = useState(false);
  const [roomChecked, setRoomChecked] = useState(false);
  const [drops, setDrops] = useState<ProductDropItem[]>([]);
  const [messages, setMessages] = useState<ChatMessageItem[]>([]);
  const [waitlist, setWaitlist] = useState<WaitlistEntryItem[]>([]);
  const [photoCache, setPhotoCache] = useState<Record<string, string>>({});
  const [dropsLoaded, setDropsLoaded] = useState(false);
  const [messagesLoaded, setMessagesLoaded] = useState(false);

  const [feedback, setFeedback] = useState<FeedbackBanner | null>(null);
  const [claimingDropId, setClaimingDropId] = useState<string | null>(null);
  const [removingDropId, setRemovingDropId] = useState<string | null>(null);
  const [waitlistBusyDropId, setWaitlistBusyDropId] = useState<string | null>(null);
  const [deletingMessageId, setDeletingMessageId] = useState<string | null>(null);
  const [fatalError, setFatalError] = useState<Error | null>(null);

  const feedbackTimerRef = useRef<number | null>(null);
  const fetchedPhotoIdsRef = useRef<Set<string>>(new Set());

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

  const openSignInModal = useCallback((reason?: string) => {
    setAuthError(null);
    setAuthPromptReason(reason ?? null);
    setSignInModalOpen(true);
  }, []);

  const closeSignInModal = useCallback(() => {
    if (signingIn) return;
    setSignInModalOpen(false);
    setAuthPromptReason(null);
    setAuthError(null);
  }, [signingIn]);

  // Auth Readiness Gate (supports guest browsing without blocking)
  useEffect(() => {
    const unsubscribe = onAuthStateChanged(auth, async (nextUser) => {
      setUser(nextUser);

      if (!nextUser) {
        setIsRoomAdmin(false);
        setActiveRole('buyer');
        setAuthReady(true);
        return;
      }

      setSignInModalOpen(false);
      setAuthPromptReason(null);
      setAuthError(null);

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

  // Verify or initialize parent /rooms/live document (works for guests & signed-in users)
  useEffect(() => {
    if (!authReady) return;
    const uid = user?.uid ?? null;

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

        if (uid && isRoomAdmin) {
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
            handleFirestoreError(error, OperationType.GET, roomPath);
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

  // Bounded live listeners for drops, messages, and waitlist (open for guest browsing too)
  useEffect(() => {
    if (!authReady || !roomActive) return;

    const dropsPath = `rooms/${LIVE_ROOM_ID}/drops`;
    const messagesPath = `rooms/${LIVE_ROOM_ID}/messages`;
    const waitlistPath = `rooms/${LIVE_ROOM_ID}/waitlist`;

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

    const waitlistQuery = query(
      collection(db, 'rooms', LIVE_ROOM_ID, 'waitlist'),
      where('roomId', '==', LIVE_ROOM_ID),
      limit(200)
    );

    const unsubDrops = onSnapshot(
      dropsQuery,
      (snapshot) => {
        const now = Date.now();
        const parsed: ProductDropItem[] = snapshot.docs.map((d) => {
          const data = d.data();
          const status = data.status === 'claimed' ? 'claimed' : 'available';
          const currency: CurrencyCode = isSupportedCurrency(data.currency)
            ? data.currency
            : 'USD';
          const condition: BookCondition | undefined =
            isValidBookCondition(data.condition) && data.condition.length > 0
              ? data.condition
              : undefined;
          const holdMinutes: HoldMinutes = isValidHoldMinutes(data.holdMinutes)
            ? data.holdMinutes
            : 0;

          return {
            id: d.id,
            kind: 'product',
            title: String(data.title ?? ''),
            author:
              typeof data.author === 'string' && data.author.trim().length > 0
                ? data.author.trim()
                : undefined,
            condition,
            price: Number(data.price ?? 0),
            currency,
            note: String(data.note ?? ''),
            imageUrl:
              typeof data.imageUrl === 'string' && data.imageUrl.length > 0
                ? data.imageUrl
                : undefined,
            photoId:
              typeof data.photoId === 'string' && data.photoId.length > 0
                ? data.photoId
                : undefined,
            holdMinutes,
            claimConfirmed: Boolean(data.claimConfirmed),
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

    const unsubWaitlist = onSnapshot(
      waitlistQuery,
      (snapshot) => {
        const now = Date.now();
        const parsed: WaitlistEntryItem[] = snapshot.docs.map((d) => {
          const data = d.data();
          return {
            id: d.id,
            dropId: String(data.dropId ?? ''),
            userId: String(data.userId ?? ''),
            buyerName: String(data.buyerName ?? 'Guest'),
            createdAt: toMillis(data.createdAt, now),
          };
        });
        setWaitlist(parsed);
      },
      (error) => {
        try {
          handleFirestoreError(error, OperationType.LIST, waitlistPath);
        } catch (wrapped) {
          setFatalError(wrapped as Error);
        }
      }
    );

    return () => {
      unsubDrops();
      unsubMessages();
      unsubWaitlist();
    };
  }, [authReady, roomActive]);

  // On-demand single-read fetch for uploaded book photos (cached in memory; no per-item listeners)
  useEffect(() => {
    if (!roomActive) return;
    const missingPhotoIds = drops
      .map((d) => d.photoId)
      .filter(
        (id): id is string =>
          typeof id === 'string' &&
          id.length > 0 &&
          !fetchedPhotoIdsRef.current.has(id)
      );

    if (missingPhotoIds.length === 0) return;

    let cancelled = false;
    for (const photoId of missingPhotoIds) {
      fetchedPhotoIdsRef.current.add(photoId);
      getDoc(doc(db, 'rooms', LIVE_ROOM_ID, 'photos', photoId))
        .then((snap) => {
          if (cancelled || !snap.exists()) return;
          const dataUrl = snap.data().dataUrl;
          if (typeof dataUrl === 'string' && dataUrl.length > 0) {
            setPhotoCache((prev) =>
              prev[photoId] === dataUrl ? prev : { ...prev, [photoId]: dataUrl }
            );
          }
        })
        .catch(() => {
          fetchedPhotoIdsRef.current.delete(photoId);
        });
    }

    return () => {
      cancelled = true;
    };
  }, [drops, roomActive]);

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
      showFeedback('Signed out. You are now browsing as a guest.', 'neutral');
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
        openSignInModal('Sign in with Google to send messages in chat.');
        return { ok: false, error: 'Sign in with Google to chat.' };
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
    [activeRole, adminName, buyerName, isRoomAdmin, openSignInModal, roomActive, user]
  );

  const deleteMessage = useCallback(
    async (messageId: string) => {
      if (!user) return;
      const messagePath = `rooms/${LIVE_ROOM_ID}/messages/${messageId}`;
      setDeletingMessageId(messageId);
      try {
        await deleteDoc(doc(db, 'rooms', LIVE_ROOM_ID, 'messages', messageId));
        showFeedback('Message removed.', 'neutral');
      } catch (error) {
        try {
          handleFirestoreError(error, OperationType.DELETE, messagePath);
        } catch (wrapped) {
          setFatalError(wrapped as Error);
        }
      } finally {
        setDeletingMessageId((curr) => (curr === messageId ? null : curr));
      }
    },
    [showFeedback, user]
  );

  const uploadPhotoDoc = useCallback(
    async (dataUrl: string): Promise<string> => {
      if (!user || !isRoomAdmin) {
        throw new Error('Only the room admin can upload photos.');
      }
      if (
        dataUrl.length > MAX_PHOTO_DATA_URL_LENGTH ||
        !PHOTO_DATA_URL_PATTERN.test(dataUrl)
      ) {
        throw new Error('Photo is invalid or too large.');
      }

      const photoId = createDocId('photo');
      const photoPath = `rooms/${LIVE_ROOM_ID}/photos/${photoId}`;
      try {
        await setDoc(doc(db, 'rooms', LIVE_ROOM_ID, 'photos', photoId), {
          roomId: LIVE_ROOM_ID,
          uploadedById: user.uid,
          dataUrl,
          createdAt: serverTimestamp(),
        });
        fetchedPhotoIdsRef.current.add(photoId);
        setPhotoCache((prev) => ({ ...prev, [photoId]: dataUrl }));
        return photoId;
      } catch (error) {
        handleFirestoreError(error, OperationType.CREATE, photoPath);
      }
    },
    [isRoomAdmin, user]
  );

  const dropProduct = useCallback(
    async (
      input: BookDropPayload
    ): Promise<{ ok: true } | { ok: false; error: string }> => {
      if (!user || !isRoomAdmin) {
        return { ok: false, error: 'Only the room admin can post live books.' };
      }
      if (!roomActive) {
        return { ok: false, error: 'The live room is still initializing.' };
      }

      const check = validateDropInput({
        title: input.title,
        author: input.author,
        condition: input.condition,
        price: input.price,
        currency: input.currency,
        note: input.note,
        imageUrl: input.imageUrl,
        holdMinutes: input.holdMinutes,
      });
      if (!check.valid) {
        return { ok: false, error: check.error };
      }

      setPreferredCurrency(check.currency);
      savePreferredCurrency(check.currency);

      let photoId = '';
      if (input.photoDataUrl) {
        try {
          photoId = await uploadPhotoDoc(input.photoDataUrl);
        } catch (err) {
          return {
            ok: false,
            error: err instanceof Error ? err.message : 'Could not upload photo.',
          };
        }
      }

      const dropId = createDocId('drop');
      const dropPath = `rooms/${LIVE_ROOM_ID}/drops/${dropId}`;
      const postedBy = sanitizeDisplayName(adminName, 'Host');

      try {
        await setDoc(doc(db, 'rooms', LIVE_ROOM_ID, 'drops', dropId), {
          roomId: LIVE_ROOM_ID,
          title: check.title,
          author: check.author,
          condition: check.condition,
          price: check.price,
          currency: check.currency,
          note: check.note,
          imageUrl: photoId ? '' : check.imageUrl,
          photoId,
          holdMinutes: check.holdMinutes,
          claimConfirmed: false,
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
        return { ok: false, error: 'Could not post book.' };
      }
    },
    [adminName, isRoomAdmin, roomActive, showFeedback, uploadPhotoDoc, user]
  );

  const editProduct = useCallback(
    async (
      drop: ProductDropItem,
      input: BookDropPayload
    ): Promise<{ ok: true } | { ok: false; error: string }> => {
      if (!user || !isRoomAdmin) {
        return { ok: false, error: 'Only the room admin can edit listings.' };
      }

      const check = validateDropInput({
        title: input.title,
        author: input.author,
        condition: input.condition,
        price: input.price,
        currency: input.currency,
        note: input.note,
        imageUrl: input.imageUrl,
        holdMinutes: input.holdMinutes,
      });
      if (!check.valid) {
        return { ok: false, error: check.error };
      }

      setPreferredCurrency(check.currency);
      savePreferredCurrency(check.currency);

      let nextPhotoId = drop.photoId ?? '';
      let nextImageUrl = check.imageUrl;
      let oldPhotoToDelete: string | null = null;

      if (input.photoDataUrl) {
        try {
          const uploadedId = await uploadPhotoDoc(input.photoDataUrl);
          if (drop.photoId) {
            oldPhotoToDelete = drop.photoId;
          }
          nextPhotoId = uploadedId;
          nextImageUrl = '';
        } catch (err) {
          return {
            ok: false,
            error: err instanceof Error ? err.message : 'Could not upload photo.',
          };
        }
      } else if (input.removeExistingPhoto || (check.imageUrl && drop.photoId)) {
        if (drop.photoId) {
          oldPhotoToDelete = drop.photoId;
        }
        nextPhotoId = '';
      }

      const dropPath = `rooms/${LIVE_ROOM_ID}/drops/${drop.id}`;
      try {
        await updateDoc(doc(db, 'rooms', LIVE_ROOM_ID, 'drops', drop.id), {
          title: check.title,
          author: check.author,
          condition: check.condition,
          price: check.price,
          currency: check.currency,
          note: check.note,
          imageUrl: nextImageUrl,
          photoId: nextPhotoId,
          holdMinutes: check.holdMinutes,
          updatedAt: serverTimestamp(),
        });

        if (oldPhotoToDelete) {
          deleteDoc(doc(db, 'rooms', LIVE_ROOM_ID, 'photos', oldPhotoToDelete)).catch(
            () => undefined
          );
        }

        showFeedback(`Updated "${check.title}".`, 'neutral');
        return { ok: true };
      } catch (error) {
        try {
          handleFirestoreError(error, OperationType.UPDATE, dropPath);
        } catch (wrapped) {
          setFatalError(wrapped as Error);
        }
        return { ok: false, error: 'Could not save changes.' };
      }
    },
    [isRoomAdmin, showFeedback, uploadPhotoDoc, user]
  );

  const claimProduct = useCallback(
    async (
      drop: ProductDropItem,
      explicitBuyerName?: string
    ): Promise<boolean> => {
      if (!user) {
        openSignInModal(`Sign in with Google to claim "${drop.title}".`);
        return false;
      }

      const safeName = (explicitBuyerName ?? buyerName)
        .replace(/\s+/g, ' ')
        .trim()
        .slice(0, 32);
      if (!safeName) {
        showFeedback('Enter your name to claim this book.', 'error');
        return false;
      }

      if (explicitBuyerName && safeName !== buyerName) {
        setBuyerName(safeName);
      }

      setClaimingDropId(drop.id);
      const dropPath = `rooms/${LIVE_ROOM_ID}/drops/${drop.id}`;
      const dropRef = doc(db, 'rooms', LIVE_ROOM_ID, 'drops', drop.id);
      const myWaitlistRef = doc(
        db,
        'rooms',
        LIVE_ROOM_ID,
        'waitlist',
        `${drop.id}_${user.uid}`
      );
      const claimCode = generateClaimCode();

      try {
        await runTransaction(db, async (tx) => {
          const [snap, waitlistSnap] = await Promise.all([
            tx.get(dropRef),
            tx.get(myWaitlistRef),
          ]);
          if (!snap.exists()) {
            throw new Error('DROP_NOT_FOUND');
          }
          const data = snap.data();
          const isAvailable = data.status === 'available';
          const holdMinutes = Number(data.holdMinutes ?? 0);
          const claimedAtMs = toMillis(data.claimedAt, 0);
          const isExpiredTakeover =
            data.status === 'claimed' &&
            data.claimConfirmed !== true &&
            holdMinutes > 0 &&
            claimedAtMs > 0 &&
            Date.now() > claimedAtMs + holdMinutes * 60_000;

          if (!isAvailable && !isExpiredTakeover) {
            throw new Error(
              `ALREADY_CLAIMED:${String(data.claimedBy || 'another buyer')}`
            );
          }

          if (isAvailable) {
            tx.update(dropRef, {
              status: 'claimed',
              claimedBy: safeName,
              claimedById: user.uid,
              claimCode,
              claimedAt: serverTimestamp(),
              claimConfirmed: false,
              updatedAt: serverTimestamp(),
            });
          } else {
            tx.update(dropRef, {
              claimedBy: safeName,
              claimedById: user.uid,
              claimCode,
              claimedAt: serverTimestamp(),
              claimConfirmed: false,
              updatedAt: serverTimestamp(),
            });
          }

          if (waitlistSnap.exists()) {
            tx.delete(myWaitlistRef);
          }
        });

        showFeedback(`You claimed ${drop.title} (${claimCode}).`, 'success');
        return true;
      } catch (error) {
        if (error instanceof Error) {
          if (error.message === 'DROP_NOT_FOUND') {
            showFeedback('This book is no longer in the room.', 'error');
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
    [buyerName, openSignInModal, showFeedback, user]
  );

  const confirmSale = useCallback(
    async (drop: ProductDropItem) => {
      if (!user || !isRoomAdmin) return;
      const dropPath = `rooms/${LIVE_ROOM_ID}/drops/${drop.id}`;
      try {
        const dropWaitlist = getDropWaitlist(waitlist, drop.id);
        const batch = writeBatch(db);
        batch.update(doc(db, 'rooms', LIVE_ROOM_ID, 'drops', drop.id), {
          claimConfirmed: true,
          updatedAt: serverTimestamp(),
        });
        for (const entry of dropWaitlist) {
          batch.delete(doc(db, 'rooms', LIVE_ROOM_ID, 'waitlist', entry.id));
        }
        await batch.commit();
        showFeedback(`Confirmed sale of "${drop.title}" to ${drop.claimedBy}.`, 'success');
      } catch (error) {
        try {
          handleFirestoreError(error, OperationType.UPDATE, dropPath);
        } catch (wrapped) {
          setFatalError(wrapped as Error);
        }
      }
    },
    [isRoomAdmin, showFeedback, user, waitlist]
  );

  const joinWaitlist = useCallback(
    async (drop: ProductDropItem, explicitBuyerName?: string): Promise<boolean> => {
      if (!user) {
        openSignInModal(`Sign in with Google to join the waitlist for "${drop.title}".`);
        return false;
      }

      const safeName = (explicitBuyerName ?? buyerName)
        .replace(/\s+/g, ' ')
        .trim()
        .slice(0, 32);
      if (!safeName) {
        showFeedback('Enter your name to join the waitlist.', 'error');
        return false;
      }
      if (explicitBuyerName && safeName !== buyerName) {
        setBuyerName(safeName);
      }

      const entryId = `${drop.id}_${user.uid}`;
      const entryPath = `rooms/${LIVE_ROOM_ID}/waitlist/${entryId}`;
      setWaitlistBusyDropId(drop.id);
      try {
        await setDoc(doc(db, 'rooms', LIVE_ROOM_ID, 'waitlist', entryId), {
          roomId: LIVE_ROOM_ID,
          dropId: drop.id,
          userId: user.uid,
          buyerName: safeName,
          createdAt: serverTimestamp(),
        });
        showFeedback(`Joined the waitlist for "${drop.title}".`, 'neutral');
        return true;
      } catch (error) {
        try {
          handleFirestoreError(error, OperationType.CREATE, entryPath);
        } catch (wrapped) {
          setFatalError(wrapped as Error);
        }
        return false;
      } finally {
        setWaitlistBusyDropId((curr) => (curr === drop.id ? null : curr));
      }
    },
    [buyerName, openSignInModal, showFeedback, user]
  );

  const leaveWaitlist = useCallback(
    async (dropId: string) => {
      if (!user) return;
      const entryId = `${dropId}_${user.uid}`;
      const entryPath = `rooms/${LIVE_ROOM_ID}/waitlist/${entryId}`;
      setWaitlistBusyDropId(dropId);
      try {
        await deleteDoc(doc(db, 'rooms', LIVE_ROOM_ID, 'waitlist', entryId));
        showFeedback('Left the waitlist.', 'neutral');
      } catch (error) {
        try {
          handleFirestoreError(error, OperationType.DELETE, entryPath);
        } catch (wrapped) {
          setFatalError(wrapped as Error);
        }
      } finally {
        setWaitlistBusyDropId((curr) => (curr === dropId ? null : curr));
      }
    },
    [showFeedback, user]
  );

  const promoteWaitlistNext = useCallback(
    async (drop: ProductDropItem) => {
      if (!user || !isRoomAdmin) return;
      const queue = getDropWaitlist(waitlist, drop.id);
      const nextBuyer = queue[0];
      if (!nextBuyer) return;

      const dropPath = `rooms/${LIVE_ROOM_ID}/drops/${drop.id}`;
      const dropRef = doc(db, 'rooms', LIVE_ROOM_ID, 'drops', drop.id);
      const entryRef = doc(db, 'rooms', LIVE_ROOM_ID, 'waitlist', nextBuyer.id);
      const claimCode = generateClaimCode();

      setWaitlistBusyDropId(drop.id);
      try {
        await runTransaction(db, async (tx) => {
          const [dropSnap, entrySnap] = await Promise.all([
            tx.get(dropRef),
            tx.get(entryRef),
          ]);
          if (!dropSnap.exists() || !entrySnap.exists()) {
            throw new Error('WAITLIST_STALE');
          }
          tx.update(dropRef, {
            status: 'claimed',
            claimedBy: nextBuyer.buyerName,
            claimedById: nextBuyer.userId,
            claimCode,
            claimedAt: serverTimestamp(),
            claimConfirmed: false,
            updatedAt: serverTimestamp(),
          });
          tx.delete(entryRef);
        });
        showFeedback(
          `Passed "${drop.title}" to ${nextBuyer.buyerName} (${claimCode}).`,
          'success'
        );
      } catch (error) {
        if (error instanceof Error && error.message === 'WAITLIST_STALE') {
          showFeedback('Waitlist updated—try again.', 'neutral');
          return;
        }
        try {
          handleFirestoreError(error, OperationType.UPDATE, dropPath);
        } catch (wrapped) {
          setFatalError(wrapped as Error);
        }
      } finally {
        setWaitlistBusyDropId((curr) => (curr === drop.id ? null : curr));
      }
    },
    [isRoomAdmin, showFeedback, user, waitlist]
  );

  const relistProduct = useCallback(
    async (dropId: string) => {
      if (!user || !isRoomAdmin) return;
      const dropPath = `rooms/${LIVE_ROOM_ID}/drops/${dropId}`;
      try {
        await updateDoc(doc(db, 'rooms', LIVE_ROOM_ID, 'drops', dropId), {
          status: 'available',
          claimConfirmed: false,
          claimedBy: '',
          claimedById: '',
          claimCode: '',
          claimedAt: deleteField(),
          updatedAt: serverTimestamp(),
        });
        showFeedback('Book relisted as available.', 'neutral');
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

  const removeProduct = useCallback(
    async (dropId: string, dropTitle?: string, photoId?: string) => {
      if (!user || !isRoomAdmin) return;
      const dropPath = `rooms/${LIVE_ROOM_ID}/drops/${dropId}`;
      setRemovingDropId(dropId);
      try {
        const dropWaitlist = getDropWaitlist(waitlist, dropId);
        const batch = writeBatch(db);
        batch.delete(doc(db, 'rooms', LIVE_ROOM_ID, 'drops', dropId));
        if (photoId) {
          batch.delete(doc(db, 'rooms', LIVE_ROOM_ID, 'photos', photoId));
        }
        for (const entry of dropWaitlist) {
          batch.delete(doc(db, 'rooms', LIVE_ROOM_ID, 'waitlist', entry.id));
        }
        await batch.commit();
        showFeedback(
          dropTitle ? `Removed "${dropTitle}".` : 'Removed book from the room.',
          'neutral'
        );
      } catch (error) {
        try {
          handleFirestoreError(error, OperationType.DELETE, dropPath);
        } catch (wrapped) {
          setFatalError(wrapped as Error);
        }
      } finally {
        setRemovingDropId((current) => (current === dropId ? null : current));
      }
    },
    [isRoomAdmin, showFeedback, user, waitlist]
  );

  const clearLiveRoom = useCallback(async () => {
    if (!user || !isRoomAdmin) return;
    const roomPath = `rooms/${LIVE_ROOM_ID}`;
    try {
      const [dropsSnap, msgsSnap, waitlistSnap, photosSnap] = await Promise.all([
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
        getDocs(
          query(
            collection(db, 'rooms', LIVE_ROOM_ID, 'waitlist'),
            where('roomId', '==', LIVE_ROOM_ID),
            limit(200)
          )
        ),
        getDocs(
          query(
            collection(db, 'rooms', LIVE_ROOM_ID, 'photos'),
            where('roomId', '==', LIVE_ROOM_ID),
            limit(200)
          )
        ),
      ]);

      const allDocs = [
        ...dropsSnap.docs,
        ...msgsSnap.docs,
        ...waitlistSnap.docs,
        ...photosSnap.docs,
      ];
      if (allDocs.length === 0) {
        showFeedback('The live room is already clear.', 'neutral');
        return;
      }

      // Firestore batch limit is 500 writes
      for (let i = 0; i < allDocs.length; i += 400) {
        const batch = writeBatch(db);
        for (const d of allDocs.slice(i, i + 400)) {
          batch.delete(d.ref);
        }
        await batch.commit();
      }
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
    roomChecked &&
    (!roomActive || (dropsLoaded && messagesLoaded));

  return {
    authReady,
    user,
    isBuyerInvite,
    signingIn,
    authError,
    signInModalOpen,
    authPromptReason,
    openSignInModal,
    closeSignInModal,
    handleSignIn,
    handleSignOut,
    items,
    drops,
    waitlist,
    photoCache,
    clientId: user?.uid ?? '',
    isRoomAdmin,
    activeRole,
    currentDisplayName,
    adminName,
    buyerName,
    preferredCurrency,
    roomActive,
    hasHydrated,
    feedback,
    claimingDropId,
    removingDropId,
    waitlistBusyDropId,
    deletingMessageId,
    dismissFeedback: () => setFeedback(null),
    updateDisplayName,
    switchViewRole,
    sendChat,
    deleteMessage,
    dropProduct,
    editProduct,
    claimProduct,
    confirmSale,
    joinWaitlist,
    leaveWaitlist,
    promoteWaitlistNext,
    relistProduct,
    removeProduct,
    clearLiveRoom,
  };
}
