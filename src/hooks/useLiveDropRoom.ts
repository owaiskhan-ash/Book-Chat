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
  OperationType,
} from '../firebase';
import {
  DROP_GROUPS,
  generateClaimCode,
  getDropGroupById,
  getDropWaitlist,
  isSupportedCurrency,
  isValidBookCondition,
  isValidHoldMinutes,
  mergeLiveFeed,
  PHOTO_DATA_URL_PATTERN,
  MAX_PHOTO_DATA_URL_LENGTH,
  sanitizeDisplayName,
  validateChatInput,
  validateDeliveryDetailsInput,
  validateDropInput,
  validatePinnedNoteInput,
  validateWhatsAppNumber,
  type BookCondition,
  type BookDraftItem,
  type ChatMessageItem,
  type CurrencyCode,
  type DeliveryDetailsItem,
  type DropGroupId,
  type HoldMinutes,
  type ProductDropItem,
  type UserRole,
  type WaitlistEntryItem,
} from '../shared/dropEngine';
import type { GroupSummaryStats } from '../components/GroupsHome';
import {
  loadSoundPreference,
  playDropChime,
  saveSoundPreference,
  unlockDropAudio,
} from '../utils/dropSound';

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

const EMPTY_GROUP_STATS: Record<DropGroupId, GroupSummaryStats> = {
  'group-12pm': { active: false, availableCount: 0, totalCount: 0 },
  'group-10pm': { active: false, availableCount: 0, totalCount: 0 },
};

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

export function useLiveDropRoom(activeGroupId: DropGroupId | null) {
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
  const [soundEnabled, setSoundEnabled] = useState<boolean>(() =>
    loadSoundPreference()
  );

  const [groupStats, setGroupStats] =
    useState<Record<DropGroupId, GroupSummaryStats>>(EMPTY_GROUP_STATS);
  const [statsLoading, setStatsLoading] = useState(true);

  const [roomActive, setRoomActive] = useState(false);
  const [roomChecked, setRoomChecked] = useState(false);
  const [pinnedNote, setPinnedNote] = useState('');
  const [hostWhatsapp, setHostWhatsapp] = useState('');
  const [userWhatsapp, setUserWhatsapp] = useState('');
  const [userProfileExists, setUserProfileExists] = useState(false);
  const [whatsAppModalOpen, setWhatsAppModalOpen] = useState(false);
  const [savingUserWhatsapp, setSavingUserWhatsapp] = useState(false);
  const [savingHostWhatsapp, setSavingHostWhatsapp] = useState(false);
  const [drops, setDrops] = useState<ProductDropItem[]>([]);
  const [drafts, setDrafts] = useState<BookDraftItem[]>([]);
  const [deliveries, setDeliveries] = useState<DeliveryDetailsItem[]>([]);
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
  const [publishingDraftId, setPublishingDraftId] = useState<string | null>(null);
  const [savingDeliveryDropId, setSavingDeliveryDropId] = useState<string | null>(null);
  const [savingPinnedNote, setSavingPinnedNote] = useState(false);
  const [fatalError, setFatalError] = useState<Error | null>(null);

  const feedbackTimerRef = useRef<number | null>(null);
  const fetchedPhotoKeysRef = useRef<Set<string>>(new Set());
  const soundEnabledRef = useRef<boolean>(soundEnabled);
  const currentUidRef = useRef<string | null>(null);
  const seenDropIdsRef = useRef<Set<string>>(new Set());
  const hasInitialDropSnapshotRef = useRef<boolean>(false);
  const pendingRegistrationWhatsappRef = useRef<string>('');
  const whatsAppPromptDismissedUidRef = useRef<string | null>(null);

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
    soundEnabledRef.current = soundEnabled;
  }, [soundEnabled]);

  useEffect(() => {
    currentUidRef.current = user?.uid ?? null;
  }, [user?.uid]);

  useEffect(() => {
    const handleUnlock = () => {
      unlockDropAudio();
      window.removeEventListener('pointerdown', handleUnlock);
      window.removeEventListener('keydown', handleUnlock);
    };
    window.addEventListener('pointerdown', handleUnlock, { passive: true });
    window.addEventListener('keydown', handleUnlock, { passive: true });
    return () => {
      window.removeEventListener('pointerdown', handleUnlock);
      window.removeEventListener('keydown', handleUnlock);
    };
  }, []);

  const toggleSound = useCallback(() => {
    setSoundEnabled((prev) => {
      const next = !prev;
      soundEnabledRef.current = next;
      saveSoundPreference(next);
      if (next) {
        unlockDropAudio();
        playDropChime();
        showFeedback('Drop sound alerts on.', 'neutral');
      } else {
        showFeedback('Drop sound alerts muted.', 'neutral');
      }
      return next;
    });
  }, [showFeedback]);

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

  // Load or complete private user WhatsApp profile (/users/{uid}) on sign-in
  useEffect(() => {
    if (!authReady) return;
    if (!user || !user.emailVerified) {
      setUserWhatsapp('');
      setUserProfileExists(false);
      setWhatsAppModalOpen(false);
      return;
    }

    let cancelled = false;
    const userPath = `users/${user.uid}`;
    const userRef = doc(db, 'users', user.uid);

    const hydrateUserProfile = async () => {
      try {
        const snap = await getDoc(userRef);
        if (cancelled) return;

        const pendingNum = pendingRegistrationWhatsappRef.current;
        pendingRegistrationWhatsappRef.current = '';

        if (pendingNum) {
          const safeName = sanitizeDisplayName(user.displayName ?? '', '');
          if (snap.exists()) {
            await updateDoc(userRef, {
              displayName: safeName,
              whatsappNumber: pendingNum,
              updatedAt: serverTimestamp(),
            });
          } else {
            await setDoc(userRef, {
              userId: user.uid,
              displayName: safeName,
              whatsappNumber: pendingNum,
              createdAt: serverTimestamp(),
              updatedAt: serverTimestamp(),
            });
          }
          if (cancelled) return;
          setUserWhatsapp(pendingNum);
          setUserProfileExists(true);
          setWhatsAppModalOpen(false);
          showFeedback('WhatsApp number saved to your profile.', 'success');
          return;
        }

        if (snap.exists()) {
          const data = snap.data();
          const savedNum =
            typeof data.whatsappNumber === 'string' ? data.whatsappNumber : '';
          setUserWhatsapp(savedNum);
          setUserProfileExists(true);
          if (!savedNum && whatsAppPromptDismissedUidRef.current !== user.uid) {
            setWhatsAppModalOpen(true);
          }
        } else {
          setUserWhatsapp('');
          setUserProfileExists(false);
          if (whatsAppPromptDismissedUidRef.current !== user.uid) {
            setWhatsAppModalOpen(true);
          }
        }
      } catch (error) {
        if (!cancelled) {
          try {
            handleFirestoreError(error, OperationType.GET, userPath);
          } catch (wrapped) {
            setFatalError(wrapped as Error);
          }
        }
      }
    };

    void hydrateUserProfile();
    return () => {
      cancelled = true;
    };
  }, [authReady, showFeedback, user]);

  // Load summary counts for both scheduled groups when viewing Groups Home
  useEffect(() => {
    if (!authReady || activeGroupId !== null) return;
    const uid = user?.uid ?? null;
    let cancelled = false;
    setStatsLoading(true);

    const loadSummaries = async () => {
      const nextStats: Record<DropGroupId, GroupSummaryStats> = {
        'group-12pm': { active: false, availableCount: 0, totalCount: 0 },
        'group-10pm': { active: false, availableCount: 0, totalCount: 0 },
      };

      await Promise.all(
        DROP_GROUPS.map(async (group) => {
          const roomRef = doc(db, 'rooms', group.id);
          try {
            const roomSnap = await getDoc(roomRef);
            if (cancelled) return;

            let isActive = false;
            if (roomSnap.exists()) {
              isActive = Boolean(roomSnap.data().isActive);
            } else if (uid && isRoomAdmin) {
              await setDoc(roomRef, {
                title: group.name,
                isActive: true,
                ownerId: uid,
                createdAt: serverTimestamp(),
                updatedAt: serverTimestamp(),
              });
              isActive = true;
            }

            if (!isActive) {
              nextStats[group.id] = { active: false, availableCount: 0, totalCount: 0 };
              return;
            }

            const dropsSnap = await getDocs(
              query(
                collection(db, 'rooms', group.id, 'drops'),
                where('roomId', '==', group.id),
                limit(100)
              )
            );
            if (cancelled) return;

            let availableCount = 0;
            for (const d of dropsSnap.docs) {
              if (d.data().status === 'available') {
                availableCount += 1;
              }
            }
            nextStats[group.id] = {
              active: true,
              availableCount,
              totalCount: dropsSnap.docs.length,
            };
          } catch {
            // Keep default inactive/empty summary if a room check fails transiently
          }
        })
      );

      if (!cancelled) {
        setGroupStats(nextStats);
        setStatsLoading(false);
      }
    };

    void loadSummaries();
    return () => {
      cancelled = true;
    };
  }, [activeGroupId, authReady, isRoomAdmin, user?.uid]);

  // Live sync + initialization for parent /rooms/{activeGroupId} document (tracks isActive and pinnedNote)
  useEffect(() => {
    if (!authReady || !activeGroupId) {
      setRoomActive(false);
      setRoomChecked(false);
      setPinnedNote('');
      setHostWhatsapp('');
      setDrops([]);
      setDrafts([]);
      setDeliveries([]);
      setMessages([]);
      setWaitlist([]);
      setDropsLoaded(false);
      setMessagesLoaded(false);
      return;
    }

    const uid = user?.uid ?? null;
    const groupConfig = getDropGroupById(activeGroupId);

    setRoomActive(false);
    setRoomChecked(false);
    setPinnedNote('');
    setHostWhatsapp('');
    setDrops([]);
    setDrafts([]);
    setDeliveries([]);
    setMessages([]);
    setWaitlist([]);
    setDropsLoaded(false);
    setMessagesLoaded(false);

    let cancelled = false;
    let initRequested = false;
    const roomPath = `rooms/${activeGroupId}`;
    const roomRef = doc(db, 'rooms', activeGroupId);

    const unsubscribeRoom = onSnapshot(
      roomRef,
      (snap) => {
        if (cancelled) return;
        if (snap.exists()) {
          const data = snap.data();
          setRoomActive(Boolean(data.isActive));
          setPinnedNote(
            typeof data.pinnedNote === 'string' ? data.pinnedNote : ''
          );
          setHostWhatsapp(
            typeof data.hostWhatsapp === 'string' ? data.hostWhatsapp : ''
          );
          setRoomChecked(true);
          return;
        }

        if (uid && isRoomAdmin && !initRequested) {
          initRequested = true;
          void setDoc(roomRef, {
            title: groupConfig?.name ?? 'Book Store Live Drop',
            isActive: true,
            pinnedNote: '',
            hostWhatsapp: '',
            ownerId: uid,
            createdAt: serverTimestamp(),
            updatedAt: serverTimestamp(),
          }).catch((error) => {
            if (!cancelled) {
              try {
                handleFirestoreError(error, OperationType.CREATE, roomPath);
              } catch (wrapped) {
                setFatalError(wrapped as Error);
              }
            }
          });
        } else if (!initRequested) {
          setRoomActive(false);
          setPinnedNote('');
          setHostWhatsapp('');
          setRoomChecked(true);
        }
      },
      (error) => {
        if (!cancelled) {
          try {
            handleFirestoreError(error, OperationType.GET, roomPath);
          } catch (wrapped) {
            setFatalError(wrapped as Error);
          }
        }
      }
    );

    return () => {
      cancelled = true;
      unsubscribeRoom();
    };
  }, [activeGroupId, authReady, isRoomAdmin, user?.uid]);

  // Bounded live listeners for the active group's drops, messages, and waitlist
  useEffect(() => {
    if (!authReady || !activeGroupId || !roomActive) return;

    const dropsPath = `rooms/${activeGroupId}/drops`;
    const messagesPath = `rooms/${activeGroupId}/messages`;
    const waitlistPath = `rooms/${activeGroupId}/waitlist`;

    const dropsQuery = query(
      collection(db, 'rooms', activeGroupId, 'drops'),
      where('roomId', '==', activeGroupId),
      limit(100)
    );

    const messagesQuery = query(
      collection(db, 'rooms', activeGroupId, 'messages'),
      where('roomId', '==', activeGroupId),
      limit(100)
    );

    const waitlistQuery = query(
      collection(db, 'rooms', activeGroupId, 'waitlist'),
      where('roomId', '==', activeGroupId),
      limit(200)
    );

    seenDropIdsRef.current.clear();
    hasInitialDropSnapshotRef.current = false;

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

        if (!hasInitialDropSnapshotRef.current) {
          for (const dropItem of parsed) {
            seenDropIdsRef.current.add(dropItem.id);
          }
          hasInitialDropSnapshotRef.current = true;
        } else {
          const newlyAvailable = parsed.filter(
            (dropItem) =>
              dropItem.status === 'available' &&
              !seenDropIdsRef.current.has(dropItem.id)
          );
          for (const dropItem of parsed) {
            seenDropIdsRef.current.add(dropItem.id);
          }

          if (newlyAvailable.length > 0) {
            if (soundEnabledRef.current) {
              playDropChime();
            }
            const latestNew = newlyAvailable[0];
            if (latestNew.postedById !== currentUidRef.current) {
              showFeedback(`New drop: "${latestNew.title}"`, 'neutral');
            }
          }
        }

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
      seenDropIdsRef.current.clear();
      hasInitialDropSnapshotRef.current = false;
    };
  }, [activeGroupId, authReady, roomActive, showFeedback]);

  // Admin-only live listener for private pre-drop book drafts
  useEffect(() => {
    if (!authReady || !activeGroupId || !roomActive || !isRoomAdmin || !user) {
      setDrafts([]);
      return;
    }

    const draftsPath = `rooms/${activeGroupId}/drafts`;
    const draftsQuery = query(
      collection(db, 'rooms', activeGroupId, 'drafts'),
      where('roomId', '==', activeGroupId),
      limit(100)
    );

    const unsubDrafts = onSnapshot(
      draftsQuery,
      (snapshot) => {
        const now = Date.now();
        const parsed: BookDraftItem[] = snapshot.docs.map((d) => {
          const data = d.data();
          const currency: CurrencyCode = isSupportedCurrency(data.currency)
            ? data.currency
            : 'USD';
          const condition: BookCondition | undefined =
            isValidBookCondition(data.condition) && data.condition.length > 0
              ? data.condition
              : undefined;
          const holdMinutes: HoldMinutes = isValidHoldMinutes(data.holdMinutes)
            ? data.holdMinutes
            : 15;

          return {
            id: d.id,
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
            postedById: String(data.postedById ?? ''),
            createdAt: toMillis(data.createdAt, now),
            updatedAt: toMillis(data.updatedAt, now),
          };
        });
        parsed.sort((a, b) => a.createdAt - b.createdAt);
        setDrafts(parsed);
      },
      (error) => {
        try {
          handleFirestoreError(error, OperationType.LIST, draftsPath);
        } catch (wrapped) {
          setFatalError(wrapped as Error);
        }
      }
    );

    return () => {
      unsubDrafts();
    };
  }, [activeGroupId, authReady, isRoomAdmin, roomActive, user]);

  // Strictly scoped PII listener for private buyer delivery details (admin sees room deliveries; buyer sees only their own)
  useEffect(() => {
    if (!authReady || !activeGroupId || !roomActive || !user || !user.emailVerified) {
      setDeliveries([]);
      return;
    }

    const deliveriesPath = `rooms/${activeGroupId}/deliveries`;
    const deliveriesQuery = isRoomAdmin
      ? query(
          collection(db, 'rooms', activeGroupId, 'deliveries'),
          where('roomId', '==', activeGroupId),
          limit(100)
        )
      : query(
          collection(db, 'rooms', activeGroupId, 'deliveries'),
          where('roomId', '==', activeGroupId),
          where('buyerId', '==', user.uid),
          limit(100)
        );

    const unsubDeliveries = onSnapshot(
      deliveriesQuery,
      (snapshot) => {
        const now = Date.now();
        const parsed: DeliveryDetailsItem[] = snapshot.docs.map((d) => {
          const data = d.data();
          return {
            id: d.id,
            dropId: String(data.dropId ?? ''),
            buyerId: String(data.buyerId ?? ''),
            contactHandle: String(data.contactHandle ?? ''),
            shippingAddress: String(data.shippingAddress ?? ''),
            deliveryNote: String(data.deliveryNote ?? ''),
            createdAt: toMillis(data.createdAt, now),
            updatedAt: toMillis(data.updatedAt, now),
          };
        });
        setDeliveries(parsed);
      },
      (error) => {
        try {
          handleFirestoreError(error, OperationType.LIST, deliveriesPath);
        } catch (wrapped) {
          setFatalError(wrapped as Error);
        }
      }
    );

    return () => {
      unsubDeliveries();
    };
  }, [activeGroupId, authReady, isRoomAdmin, roomActive, user]);

  // On-demand single-read fetch for uploaded book photos in the active group (drops + admin drafts)
  useEffect(() => {
    if (!roomActive || !activeGroupId) return;
    const allPhotoIds = [
      ...drops.map((d) => d.photoId),
      ...drafts.map((d) => d.photoId),
    ];
    const missingPhotoIds = allPhotoIds.filter((id): id is string => {
      if (typeof id !== 'string' || id.length === 0) return false;
      return !fetchedPhotoKeysRef.current.has(`${activeGroupId}:${id}`);
    });

    if (missingPhotoIds.length === 0) return;

    let cancelled = false;
    for (const photoId of missingPhotoIds) {
      const cacheKey = `${activeGroupId}:${photoId}`;
      fetchedPhotoKeysRef.current.add(cacheKey);
      getDoc(doc(db, 'rooms', activeGroupId, 'photos', photoId))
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
          fetchedPhotoKeysRef.current.delete(cacheKey);
        });
    }

    return () => {
      cancelled = true;
    };
  }, [activeGroupId, drops, drafts, roomActive]);

  const items = useMemo(
    () => mergeLiveFeed(drops, messages),
    [drops, messages]
  );

  const handleSignIn = useCallback(async (registrationWhatsapp?: string) => {
    setSigningIn(true);
    setAuthError(null);
    if (registrationWhatsapp && registrationWhatsapp.trim()) {
      const check = validateWhatsAppNumber(registrationWhatsapp);
      if (!check.valid) {
        setAuthError(check.error);
        setSigningIn(false);
        return;
      }
      pendingRegistrationWhatsappRef.current = check.normalized;
    } else {
      pendingRegistrationWhatsappRef.current = '';
    }
    try {
      await signInWithPopup(auth, googleProvider);
    } catch (error) {
      pendingRegistrationWhatsappRef.current = '';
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
      whatsAppPromptDismissedUidRef.current = null;
      showFeedback('Signed out. You are now browsing as a guest.', 'neutral');
    } catch (error) {
      showFeedback(
        error instanceof Error ? error.message : 'Could not sign out.',
        'error'
      );
    }
  }, [showFeedback]);

  const openWhatsAppModal = useCallback(() => {
    setWhatsAppModalOpen(true);
  }, []);

  const closeWhatsAppModal = useCallback(() => {
    if (user?.uid) {
      whatsAppPromptDismissedUidRef.current = user.uid;
    }
    setWhatsAppModalOpen(false);
  }, [user?.uid]);

  const saveUserWhatsapp = useCallback(
    async (rawNumber: string): Promise<{ ok: true } | { ok: false; error: string }> => {
      if (!user || !user.emailVerified) {
        return { ok: false, error: 'Sign in with Google to save your WhatsApp number.' };
      }
      const check = validateWhatsAppNumber(rawNumber);
      if (!check.valid) {
        return { ok: false, error: check.error };
      }

      const userPath = `users/${user.uid}`;
      const userRef = doc(db, 'users', user.uid);
      const safeName = sanitizeDisplayName(
        activeRole === 'admin' ? adminName : buyerName || user.displayName || '',
        ''
      );

      setSavingUserWhatsapp(true);
      try {
        if (userProfileExists) {
          await updateDoc(userRef, {
            displayName: safeName,
            whatsappNumber: check.normalized,
            updatedAt: serverTimestamp(),
          });
        } else {
          await setDoc(userRef, {
            userId: user.uid,
            displayName: safeName,
            whatsappNumber: check.normalized,
            createdAt: serverTimestamp(),
            updatedAt: serverTimestamp(),
          });
        }
        setUserWhatsapp(check.normalized);
        setUserProfileExists(true);
        setWhatsAppModalOpen(false);
        showFeedback('WhatsApp number saved to your account.', 'success');
        return { ok: true };
      } catch (error) {
        try {
          handleFirestoreError(
            error,
            userProfileExists ? OperationType.UPDATE : OperationType.CREATE,
            userPath
          );
        } catch (wrapped) {
          setFatalError(wrapped as Error);
        }
        return { ok: false, error: 'Could not save WhatsApp number.' };
      } finally {
        setSavingUserWhatsapp(false);
      }
    },
    [activeRole, adminName, buyerName, showFeedback, user, userProfileExists]
  );

  const saveHostWhatsapp = useCallback(
    async (rawNumber: string): Promise<{ ok: true } | { ok: false; error: string }> => {
      if (!activeGroupId || !user || !isRoomAdmin) {
        return { ok: false, error: 'Only the room admin can update the host WhatsApp.' };
      }
      const check = validateWhatsAppNumber(rawNumber, { allowEmpty: true });
      if (!check.valid) {
        return { ok: false, error: check.error };
      }

      const roomPath = `rooms/${activeGroupId}`;
      setSavingHostWhatsapp(true);
      try {
        await updateDoc(doc(db, 'rooms', activeGroupId), {
          hostWhatsapp: check.normalized,
          updatedAt: serverTimestamp(),
        });
        showFeedback(
          check.normalized
            ? 'Host WhatsApp number updated for buyer carts.'
            : 'Host WhatsApp number cleared.',
          'success'
        );
        return { ok: true };
      } catch (error) {
        try {
          handleFirestoreError(error, OperationType.UPDATE, roomPath);
        } catch (wrapped) {
          setFatalError(wrapped as Error);
        }
        return { ok: false, error: 'Could not update host WhatsApp number.' };
      } finally {
        setSavingHostWhatsapp(false);
      }
    },
    [activeGroupId, isRoomAdmin, showFeedback, user]
  );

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
      if (!activeGroupId) {
        return { ok: false, error: 'Select a drop group first.' };
      }
      if (!user) {
        openSignInModal('Sign in with Google to send messages in chat.');
        return { ok: false, error: 'Sign in with Google to chat.' };
      }
      if (!roomActive) {
        return { ok: false, error: 'This group room is not open yet.' };
      }

      const check = validateChatInput(text);
      if (!check.valid) {
        return { ok: false, error: check.error };
      }

      const messageId = createDocId('msg');
      const messagePath = `rooms/${activeGroupId}/messages/${messageId}`;
      const effectiveRole: UserRole =
        isRoomAdmin && activeRole === 'admin' ? 'admin' : 'buyer';
      const authorName = sanitizeDisplayName(
        effectiveRole === 'admin' ? adminName : buyerName,
        effectiveRole === 'admin' ? 'Host' : 'Guest'
      );

      try {
        await setDoc(doc(db, 'rooms', activeGroupId, 'messages', messageId), {
          roomId: activeGroupId,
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
    [
      activeGroupId,
      activeRole,
      adminName,
      buyerName,
      isRoomAdmin,
      openSignInModal,
      roomActive,
      user,
    ]
  );

  const deleteMessage = useCallback(
    async (messageId: string) => {
      if (!user || !activeGroupId) return;
      const messagePath = `rooms/${activeGroupId}/messages/${messageId}`;
      setDeletingMessageId(messageId);
      try {
        await deleteDoc(doc(db, 'rooms', activeGroupId, 'messages', messageId));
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
    [activeGroupId, showFeedback, user]
  );

  const uploadPhotoDoc = useCallback(
    async (roomId: DropGroupId, dataUrl: string): Promise<string> => {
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
      const photoPath = `rooms/${roomId}/photos/${photoId}`;
      try {
        await setDoc(doc(db, 'rooms', roomId, 'photos', photoId), {
          roomId,
          uploadedById: user.uid,
          dataUrl,
          createdAt: serverTimestamp(),
        });
        fetchedPhotoKeysRef.current.add(`${roomId}:${photoId}`);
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
      if (!activeGroupId) {
        return { ok: false, error: 'Select a drop group first.' };
      }
      if (!user || !isRoomAdmin) {
        return { ok: false, error: 'Only the room admin can post live books.' };
      }
      if (!roomActive) {
        return { ok: false, error: 'The group room is still initializing.' };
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
          photoId = await uploadPhotoDoc(activeGroupId, input.photoDataUrl);
        } catch (err) {
          return {
            ok: false,
            error: err instanceof Error ? err.message : 'Could not upload photo.',
          };
        }
      }

      const dropId = createDocId('drop');
      const dropPath = `rooms/${activeGroupId}/drops/${dropId}`;
      const postedBy = sanitizeDisplayName(adminName, 'Host');

      try {
        await setDoc(doc(db, 'rooms', activeGroupId, 'drops', dropId), {
          roomId: activeGroupId,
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
    [activeGroupId, adminName, isRoomAdmin, roomActive, showFeedback, uploadPhotoDoc, user]
  );

  const editProduct = useCallback(
    async (
      drop: ProductDropItem,
      input: BookDropPayload
    ): Promise<{ ok: true } | { ok: false; error: string }> => {
      if (!activeGroupId || !user || !isRoomAdmin) {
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
          const uploadedId = await uploadPhotoDoc(activeGroupId, input.photoDataUrl);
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

      const dropPath = `rooms/${activeGroupId}/drops/${drop.id}`;
      try {
        await updateDoc(doc(db, 'rooms', activeGroupId, 'drops', drop.id), {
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
          deleteDoc(
            doc(db, 'rooms', activeGroupId, 'photos', oldPhotoToDelete)
          ).catch(() => undefined);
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
    [activeGroupId, isRoomAdmin, showFeedback, uploadPhotoDoc, user]
  );

  const savePinnedNote = useCallback(
    async (rawNote: string): Promise<{ ok: true } | { ok: false; error: string }> => {
      if (!activeGroupId || !user || !isRoomAdmin) {
        return { ok: false, error: 'Only the room admin can update pinned rules.' };
      }
      const check = validatePinnedNoteInput(rawNote);
      if (!check.valid) {
        return { ok: false, error: check.error };
      }

      const roomPath = `rooms/${activeGroupId}`;
      setSavingPinnedNote(true);
      try {
        await updateDoc(doc(db, 'rooms', activeGroupId), {
          pinnedNote: check.pinnedNote,
          updatedAt: serverTimestamp(),
        });
        showFeedback(
          check.pinnedNote ? 'Pinned room rules updated.' : 'Pinned note cleared.',
          'neutral'
        );
        return { ok: true };
      } catch (error) {
        try {
          handleFirestoreError(error, OperationType.UPDATE, roomPath);
        } catch (wrapped) {
          setFatalError(wrapped as Error);
        }
        return { ok: false, error: 'Could not update pinned note.' };
      } finally {
        setSavingPinnedNote(false);
      }
    },
    [activeGroupId, isRoomAdmin, showFeedback, user]
  );

  const saveDraft = useCallback(
    async (
      input: BookDropPayload
    ): Promise<{ ok: true } | { ok: false; error: string }> => {
      if (!activeGroupId || !user || !isRoomAdmin) {
        return { ok: false, error: 'Only the room admin can save drafts.' };
      }
      if (!roomActive) {
        return { ok: false, error: 'The group room is still initializing.' };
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
          photoId = await uploadPhotoDoc(activeGroupId, input.photoDataUrl);
        } catch (err) {
          return {
            ok: false,
            error: err instanceof Error ? err.message : 'Could not upload photo.',
          };
        }
      }

      const draftId = createDocId('draft');
      const draftPath = `rooms/${activeGroupId}/drafts/${draftId}`;
      try {
        await setDoc(doc(db, 'rooms', activeGroupId, 'drafts', draftId), {
          roomId: activeGroupId,
          title: check.title,
          author: check.author,
          condition: check.condition,
          price: check.price,
          currency: check.currency,
          note: check.note,
          imageUrl: photoId ? '' : check.imageUrl,
          photoId,
          holdMinutes: check.holdMinutes,
          postedById: user.uid,
          createdAt: serverTimestamp(),
          updatedAt: serverTimestamp(),
        });
        showFeedback(`Saved "${check.title}" to your private draft queue.`, 'neutral');
        return { ok: true };
      } catch (error) {
        try {
          handleFirestoreError(error, OperationType.CREATE, draftPath);
        } catch (wrapped) {
          setFatalError(wrapped as Error);
        }
        return { ok: false, error: 'Could not save draft.' };
      }
    },
    [activeGroupId, isRoomAdmin, roomActive, showFeedback, uploadPhotoDoc, user]
  );

  const updateDraft = useCallback(
    async (
      draft: BookDraftItem,
      input: BookDropPayload
    ): Promise<{ ok: true; draft: BookDraftItem } | { ok: false; error: string }> => {
      if (!activeGroupId || !user || !isRoomAdmin) {
        return { ok: false, error: 'Only the room admin can edit drafts.' };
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

      let nextPhotoId = draft.photoId ?? '';
      let nextImageUrl = check.imageUrl;
      let oldPhotoToDelete: string | null = null;

      if (input.photoDataUrl) {
        try {
          const uploadedId = await uploadPhotoDoc(activeGroupId, input.photoDataUrl);
          if (draft.photoId) {
            oldPhotoToDelete = draft.photoId;
          }
          nextPhotoId = uploadedId;
          nextImageUrl = '';
        } catch (err) {
          return {
            ok: false,
            error: err instanceof Error ? err.message : 'Could not upload photo.',
          };
        }
      } else if (input.removeExistingPhoto || (check.imageUrl && draft.photoId)) {
        if (draft.photoId) {
          oldPhotoToDelete = draft.photoId;
        }
        nextPhotoId = '';
      }

      const draftPath = `rooms/${activeGroupId}/drafts/${draft.id}`;
      try {
        await updateDoc(doc(db, 'rooms', activeGroupId, 'drafts', draft.id), {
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
          deleteDoc(
            doc(db, 'rooms', activeGroupId, 'photos', oldPhotoToDelete)
          ).catch(() => undefined);
        }

        const updatedDraft: BookDraftItem = {
          ...draft,
          title: check.title,
          author: check.author || undefined,
          condition: check.condition || undefined,
          price: check.price,
          currency: check.currency,
          note: check.note,
          imageUrl: nextImageUrl || undefined,
          photoId: nextPhotoId || undefined,
          holdMinutes: check.holdMinutes,
          updatedAt: Date.now(),
        };

        showFeedback(`Updated draft "${check.title}".`, 'neutral');
        return { ok: true, draft: updatedDraft };
      } catch (error) {
        try {
          handleFirestoreError(error, OperationType.UPDATE, draftPath);
        } catch (wrapped) {
          setFatalError(wrapped as Error);
        }
        return { ok: false, error: 'Could not update draft.' };
      }
    },
    [activeGroupId, isRoomAdmin, showFeedback, uploadPhotoDoc, user]
  );

  const deleteDraft = useCallback(
    async (draft: BookDraftItem) => {
      if (!activeGroupId || !user || !isRoomAdmin) return;
      const draftPath = `rooms/${activeGroupId}/drafts/${draft.id}`;
      try {
        const batch = writeBatch(db);
        batch.delete(doc(db, 'rooms', activeGroupId, 'drafts', draft.id));
        if (draft.photoId) {
          batch.delete(doc(db, 'rooms', activeGroupId, 'photos', draft.photoId));
        }
        await batch.commit();
        showFeedback(`Deleted draft "${draft.title}".`, 'neutral');
      } catch (error) {
        try {
          handleFirestoreError(error, OperationType.DELETE, draftPath);
        } catch (wrapped) {
          setFatalError(wrapped as Error);
        }
      }
    },
    [activeGroupId, isRoomAdmin, showFeedback, user]
  );

  const publishDraft = useCallback(
    async (draft: BookDraftItem): Promise<boolean> => {
      if (!activeGroupId || !user || !isRoomAdmin || !roomActive) return false;
      const dropId = createDocId('drop');
      const dropPath = `rooms/${activeGroupId}/drops/${dropId}`;
      const postedBy = sanitizeDisplayName(adminName, 'Host');

      setPublishingDraftId(draft.id);
      try {
        const batch = writeBatch(db);
        batch.set(doc(db, 'rooms', activeGroupId, 'drops', dropId), {
          roomId: activeGroupId,
          title: draft.title,
          author: draft.author ?? '',
          condition: draft.condition ?? '',
          price: draft.price,
          currency: draft.currency,
          note: draft.note ?? '',
          imageUrl: draft.photoId ? '' : (draft.imageUrl ?? ''),
          photoId: draft.photoId ?? '',
          holdMinutes: draft.holdMinutes ?? 15,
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
        batch.delete(doc(db, 'rooms', activeGroupId, 'drafts', draft.id));
        await batch.commit();
        showFeedback(`Dropped "${draft.title}" live into chat.`, 'success');
        return true;
      } catch (error) {
        try {
          handleFirestoreError(error, OperationType.CREATE, dropPath);
        } catch (wrapped) {
          setFatalError(wrapped as Error);
        }
        return false;
      } finally {
        setPublishingDraftId((curr) => (curr === draft.id ? null : curr));
      }
    },
    [activeGroupId, adminName, isRoomAdmin, roomActive, showFeedback, user]
  );

  const saveDeliveryDetails = useCallback(
    async (
      drop: ProductDropItem,
      input: { contactHandle: string; shippingAddress: string; deliveryNote: string }
    ): Promise<{ ok: true } | { ok: false; error: string }> => {
      if (!activeGroupId || !user) {
        return { ok: false, error: 'Sign in with Google to share delivery details.' };
      }
      if (drop.status !== 'claimed' || drop.claimedById !== user.uid) {
        return { ok: false, error: 'Only the winning buyer can share delivery details.' };
      }

      const check = validateDeliveryDetailsInput(input);
      if (!check.valid) {
        return { ok: false, error: check.error };
      }

      const deliveryId = `${drop.id}_${user.uid}`;
      const deliveryPath = `rooms/${activeGroupId}/deliveries/${deliveryId}`;
      const deliveryRef = doc(db, 'rooms', activeGroupId, 'deliveries', deliveryId);
      const existingDelivery = deliveries.find((d) => d.id === deliveryId);

      setSavingDeliveryDropId(drop.id);
      try {
        if (existingDelivery) {
          await updateDoc(deliveryRef, {
            contactHandle: check.contactHandle,
            shippingAddress: check.shippingAddress,
            deliveryNote: check.deliveryNote,
            updatedAt: serverTimestamp(),
          });
        } else {
          await setDoc(deliveryRef, {
            roomId: activeGroupId,
            dropId: drop.id,
            buyerId: user.uid,
            contactHandle: check.contactHandle,
            shippingAddress: check.shippingAddress,
            deliveryNote: check.deliveryNote,
            createdAt: serverTimestamp(),
            updatedAt: serverTimestamp(),
          });
        }
        showFeedback('Delivery details shared privately with the host.', 'success');
        return { ok: true };
      } catch (error) {
        try {
          handleFirestoreError(
            error,
            existingDelivery ? OperationType.UPDATE : OperationType.CREATE,
            deliveryPath
          );
        } catch (wrapped) {
          setFatalError(wrapped as Error);
        }
        return { ok: false, error: 'Could not save delivery details.' };
      } finally {
        setSavingDeliveryDropId((curr) => (curr === drop.id ? null : curr));
      }
    },
    [activeGroupId, deliveries, showFeedback, user]
  );

  const claimProduct = useCallback(
    async (
      drop: ProductDropItem,
      explicitBuyerName?: string
    ): Promise<boolean> => {
      if (!activeGroupId) return false;
      if (!user) {
        openSignInModal(`Sign in with Google to claim "${drop.title}".`);
        return false;
      }
      if (!user.emailVerified) {
        showFeedback('Please verify your Google account email to claim books.', 'error');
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
      const dropPath = `rooms/${activeGroupId}/drops/${drop.id}`;
      const dropRef = doc(db, 'rooms', activeGroupId, 'drops', drop.id);
      const myWaitlistRef = doc(
        db,
        'rooms',
        activeGroupId,
        'waitlist',
        `${drop.id}_${user.uid}`
      );
      const claimCode = generateClaimCode();

      try {
        await runTransaction(db, async (tx) => {
          const snap = await tx.get(dropRef);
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

          const waitlistSnap = await tx.get(myWaitlistRef);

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
    [activeGroupId, buyerName, openSignInModal, showFeedback, user]
  );

  const confirmSale = useCallback(
    async (drop: ProductDropItem) => {
      if (!activeGroupId || !user || !isRoomAdmin) return;
      const dropPath = `rooms/${activeGroupId}/drops/${drop.id}`;
      try {
        const dropWaitlist = getDropWaitlist(waitlist, drop.id);
        const batch = writeBatch(db);
        batch.update(doc(db, 'rooms', activeGroupId, 'drops', drop.id), {
          claimConfirmed: true,
          updatedAt: serverTimestamp(),
        });
        for (const entry of dropWaitlist) {
          batch.delete(doc(db, 'rooms', activeGroupId, 'waitlist', entry.id));
        }
        await batch.commit();
        showFeedback(
          `Confirmed sale of "${drop.title}" to ${drop.claimedBy}.`,
          'success'
        );
      } catch (error) {
        try {
          handleFirestoreError(error, OperationType.UPDATE, dropPath);
        } catch (wrapped) {
          setFatalError(wrapped as Error);
        }
      }
    },
    [activeGroupId, isRoomAdmin, showFeedback, user, waitlist]
  );

  const joinWaitlist = useCallback(
    async (drop: ProductDropItem, explicitBuyerName?: string): Promise<boolean> => {
      if (!activeGroupId) return false;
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
      const entryPath = `rooms/${activeGroupId}/waitlist/${entryId}`;
      setWaitlistBusyDropId(drop.id);
      try {
        await setDoc(doc(db, 'rooms', activeGroupId, 'waitlist', entryId), {
          roomId: activeGroupId,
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
    [activeGroupId, buyerName, openSignInModal, showFeedback, user]
  );

  const leaveWaitlist = useCallback(
    async (dropId: string) => {
      if (!activeGroupId || !user) return;
      const entryId = `${dropId}_${user.uid}`;
      const entryPath = `rooms/${activeGroupId}/waitlist/${entryId}`;
      setWaitlistBusyDropId(dropId);
      try {
        await deleteDoc(doc(db, 'rooms', activeGroupId, 'waitlist', entryId));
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
    [activeGroupId, showFeedback, user]
  );

  const promoteWaitlistNext = useCallback(
    async (drop: ProductDropItem) => {
      if (!activeGroupId || !user || !isRoomAdmin) return;
      const queue = getDropWaitlist(waitlist, drop.id);
      const nextBuyer = queue[0];
      if (!nextBuyer) return;

      const dropPath = `rooms/${activeGroupId}/drops/${drop.id}`;
      const dropRef = doc(db, 'rooms', activeGroupId, 'drops', drop.id);
      const entryRef = doc(db, 'rooms', activeGroupId, 'waitlist', nextBuyer.id);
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
          showFeedback('Waitlist updated. Please try again.', 'neutral');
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
    [activeGroupId, isRoomAdmin, showFeedback, user, waitlist]
  );

  const relistProduct = useCallback(
    async (dropId: string) => {
      if (!activeGroupId || !user || !isRoomAdmin) return;
      const dropPath = `rooms/${activeGroupId}/drops/${dropId}`;
      try {
        await updateDoc(doc(db, 'rooms', activeGroupId, 'drops', dropId), {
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
    [activeGroupId, isRoomAdmin, showFeedback, user]
  );

  const removeProduct = useCallback(
    async (dropId: string, dropTitle?: string, photoId?: string) => {
      if (!activeGroupId || !user || !isRoomAdmin) return;
      const dropPath = `rooms/${activeGroupId}/drops/${dropId}`;
      setRemovingDropId(dropId);
      try {
      const dropWaitlist = getDropWaitlist(waitlist, dropId);
      const dropDeliveries = deliveries.filter((d) => d.dropId === dropId);
      const batch = writeBatch(db);
      batch.delete(doc(db, 'rooms', activeGroupId, 'drops', dropId));
      if (photoId) {
        batch.delete(doc(db, 'rooms', activeGroupId, 'photos', photoId));
      }
      for (const entry of dropWaitlist) {
        batch.delete(doc(db, 'rooms', activeGroupId, 'waitlist', entry.id));
      }
      for (const delivery of dropDeliveries) {
        batch.delete(doc(db, 'rooms', activeGroupId, 'deliveries', delivery.id));
      }
      await batch.commit();
      showFeedback(
        dropTitle ? `Removed "${dropTitle}".` : 'Removed book from the group.',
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
  [activeGroupId, deliveries, isRoomAdmin, showFeedback, user, waitlist]
);

  const clearLiveRoom = useCallback(async () => {
    if (!activeGroupId || !user || !isRoomAdmin) return;
    const roomPath = `rooms/${activeGroupId}`;
    try {
      const [dropsSnap, msgsSnap, waitlistSnap, deliveriesSnap] = await Promise.all([
        getDocs(
          query(
            collection(db, 'rooms', activeGroupId, 'drops'),
            where('roomId', '==', activeGroupId),
            limit(200)
          )
        ),
        getDocs(
          query(
            collection(db, 'rooms', activeGroupId, 'messages'),
            where('roomId', '==', activeGroupId),
            limit(200)
          )
        ),
        getDocs(
          query(
            collection(db, 'rooms', activeGroupId, 'waitlist'),
            where('roomId', '==', activeGroupId),
            limit(200)
          )
        ),
        getDocs(
          query(
            collection(db, 'rooms', activeGroupId, 'deliveries'),
            where('roomId', '==', activeGroupId),
            limit(200)
          )
        ),
      ]);

      // Only delete photos referenced by cleared live drops (keep draft photos intact)
      const dropPhotoRefs = dropsSnap.docs
        .map((d) => d.data().photoId)
        .filter((id): id is string => typeof id === 'string' && id.length > 0)
        .map((photoId) => doc(db, 'rooms', activeGroupId, 'photos', photoId));

      const allRefs = [
        ...dropsSnap.docs.map((d) => d.ref),
        ...msgsSnap.docs.map((d) => d.ref),
        ...waitlistSnap.docs.map((d) => d.ref),
        ...deliveriesSnap.docs.map((d) => d.ref),
        ...dropPhotoRefs,
      ];
      if (allRefs.length === 0) {
        showFeedback('This group is already clear.', 'neutral');
        return;
      }

      for (let i = 0; i < allRefs.length; i += 400) {
        const batch = writeBatch(db);
        for (const ref of allRefs.slice(i, i + 400)) {
          batch.delete(ref);
        }
        await batch.commit();
      }
      showFeedback('Group room cleared for everyone.', 'neutral');
    } catch (error) {
      try {
        handleFirestoreError(error, OperationType.DELETE, roomPath);
      } catch (wrapped) {
        setFatalError(wrapped as Error);
      }
    }
  }, [activeGroupId, isRoomAdmin, showFeedback, user]);

  const hasHydrated =
    authReady &&
    (!activeGroupId ||
      (roomChecked && (!roomActive || (dropsLoaded && messagesLoaded))));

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
    groupStats,
    statsLoading,
    items,
    drops,
    drafts,
    deliveries,
    waitlist,
    photoCache,
    pinnedNote,
    hostWhatsapp,
    userWhatsapp,
    whatsAppModalOpen,
    savingUserWhatsapp,
    savingHostWhatsapp,
    clientId: user?.uid ?? '',
    isRoomAdmin,
    activeRole,
    currentDisplayName,
    adminName,
    buyerName,
    preferredCurrency,
    soundEnabled,
    toggleSound,
    roomActive,
    hasHydrated,
    feedback,
    claimingDropId,
    removingDropId,
    waitlistBusyDropId,
    deletingMessageId,
    publishingDraftId,
    savingDeliveryDropId,
    savingPinnedNote,
    dismissFeedback: () => setFeedback(null),
    openWhatsAppModal,
    closeWhatsAppModal,
    saveUserWhatsapp,
    saveHostWhatsapp,
    updateDisplayName,
    switchViewRole,
    sendChat,
    deleteMessage,
    dropProduct,
    editProduct,
    savePinnedNote,
    saveDraft,
    updateDraft,
    deleteDraft,
    publishDraft,
    saveDeliveryDetails,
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
