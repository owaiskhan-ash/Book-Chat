export type UserRole = 'admin' | 'buyer';

export type FeedFilter = 'all' | 'available' | 'claimed';

export type DropGroupId = 'group-12pm' | 'group-10pm';

export interface DropGroupConfig {
  id: DropGroupId;
  name: string;
  shortLabel: string;
  timeLabel: string;
  daysLabel: string;
  scheduleSummary: string;
}

export const DROP_GROUPS: readonly DropGroupConfig[] = [
  {
    id: 'group-12pm',
    name: '12 PM Group',
    shortLabel: '12 PM',
    timeLabel: '12:00 PM',
    daysLabel: 'Monday · Wednesday · Friday',
    scheduleSummary: 'Mon, Wed, Fri · 12:00 PM',
  },
  {
    id: 'group-10pm',
    name: '10 PM Group',
    shortLabel: '10 PM',
    timeLabel: '10:00 PM',
    daysLabel: 'Monday · Wednesday · Friday',
    scheduleSummary: 'Mon, Wed, Fri · 10:00 PM',
  },
] as const;

export function isDropGroupId(value: unknown): value is DropGroupId {
  return value === 'group-12pm' || value === 'group-10pm';
}

export function getDropGroupById(id: string | null | undefined): DropGroupConfig | null {
  if (!isDropGroupId(id)) return null;
  return DROP_GROUPS.find((g) => g.id === id) ?? null;
}

export function parseGroupFromSearch(search: string): DropGroupId | null {
  const params = new URLSearchParams(search);
  const group = params.get('group');
  return isDropGroupId(group) ? group : null;
}

export function buildBuyerInviteUrl(origin: string, groupId: DropGroupId): string {
  return `${origin}/?group=${groupId}&role=buyer`;
}

// Blueprint-synchronized enums & constants (verbatim from firebase-blueprint.json)
export const SUPPORTED_CURRENCIES = [
  'USD',
  'INR',
  'EUR',
  'GBP',
  'SGD',
  'AUD',
  'CAD',
] as const;
export type CurrencyCode = (typeof SUPPORTED_CURRENCIES)[number];

export const BOOK_CONDITIONS = ['', 'New', 'Like New', 'Good', 'Fair'] as const;
export type BookCondition = (typeof BOOK_CONDITIONS)[number];

export const HOLD_DURATION_OPTIONS = [0, 10, 15, 30, 60] as const;
export type HoldMinutes = (typeof HOLD_DURATION_OPTIONS)[number];

export const MAX_FEED_ITEMS = 200;
export const MAX_TITLE_LENGTH = 80;
export const MAX_AUTHOR_LENGTH = 80;
export const MAX_NOTE_LENGTH = 240;
export const MAX_PINNED_NOTE_LENGTH = 280;
export const MAX_CONTACT_HANDLE_LENGTH = 80;
export const MAX_SHIPPING_ADDRESS_LENGTH = 300;
export const MAX_DELIVERY_NOTE_LENGTH = 200;
export const MAX_IMAGE_URL_LENGTH = 500;
export const MAX_PHOTO_DATA_URL_LENGTH = 180_000;
export const MAX_MESSAGE_LENGTH = 500;
export const MAX_NAME_LENGTH = 32;
export const HTTPS_IMAGE_URL_PATTERN = /^https:\/\/.+$/;
export const PHOTO_DATA_URL_PATTERN =
  /^data:image\/(jpeg|webp|png);base64,[A-Za-z0-9+/=]+$/;
export const CLAIM_CODE_PATTERN = /^AR-[0-9]{4}$/;
export const VALID_ID_PATTERN = /^[a-zA-Z0-9_-]+$/;
export const WHATSAPP_NUMBER_PATTERN = /^\+?[0-9]{7,15}$/;
export const MAX_WHATSAPP_LENGTH = 16;

export interface ChatMessageItem {
  id: string;
  kind: 'chat';
  authorName: string;
  authorRole: UserRole;
  authorId: string;
  text: string;
  createdAt: number;
}

export interface SystemNoticeItem {
  id: string;
  kind: 'notice';
  text: string;
  createdAt: number;
  relatedDropId?: string;
}

export interface ProductDropItem {
  id: string;
  kind: 'product';
  title: string;
  author?: string;
  condition?: BookCondition;
  price: number;
  currency: CurrencyCode;
  note: string;
  imageUrl?: string;
  photoId?: string;
  holdMinutes: HoldMinutes;
  claimConfirmed: boolean;
  postedBy: string;
  postedById?: string;
  createdAt: number;
  status: 'available' | 'claimed';
  claimedBy?: string;
  claimedById?: string;
  claimedAt?: number;
  claimCode?: string;
}

export interface WaitlistEntryItem {
  id: string;
  dropId: string;
  userId: string;
  buyerName: string;
  createdAt: number;
}

export interface BookDraftItem {
  id: string;
  title: string;
  author?: string;
  condition?: BookCondition;
  price: number;
  currency: CurrencyCode;
  note: string;
  imageUrl?: string;
  photoId?: string;
  holdMinutes: HoldMinutes;
  postedById: string;
  createdAt: number;
  updatedAt: number;
}

export interface DeliveryDetailsItem {
  id: string;
  dropId: string;
  buyerId: string;
  contactHandle: string;
  shippingAddress: string;
  deliveryNote: string;
  createdAt: number;
  updatedAt: number;
}

export type FeedItem = ChatMessageItem | ProductDropItem | SystemNoticeItem;

export interface RoomState {
  sessionId: string;
  items: FeedItem[];
}

export type HoldStatus =
  | { state: 'none' }
  | { state: 'confirmed' }
  | { state: 'active'; remainingMs: number; formatted: string }
  | { state: 'expired'; remainingMs: 0; formatted: '0:00' };

export function isSupportedCurrency(value: unknown): value is CurrencyCode {
  return (
    typeof value === 'string' &&
    (SUPPORTED_CURRENCIES as readonly string[]).includes(value)
  );
}

export function isValidBookCondition(value: unknown): value is BookCondition {
  return (
    typeof value === 'string' &&
    (BOOK_CONDITIONS as readonly string[]).includes(value)
  );
}

export function isValidHoldMinutes(value: unknown): value is HoldMinutes {
  return (
    typeof value === 'number' &&
    (HOLD_DURATION_OPTIONS as readonly number[]).includes(value)
  );
}

export function sanitizeDisplayName(raw: string, fallback = 'Guest'): string {
  const cleaned = raw.replace(/\s+/g, ' ').trim().slice(0, MAX_NAME_LENGTH);
  return cleaned.length > 0 ? cleaned : fallback;
}

export function validateChatInput(
  rawText: string
): { valid: true; text: string } | { valid: false; error: string } {
  const text = rawText.trim();
  if (!text) {
    return { valid: false, error: 'Type a message before sending.' };
  }
  if (text.length > MAX_MESSAGE_LENGTH) {
    return {
      valid: false,
      error: `Messages must be ${MAX_MESSAGE_LENGTH} characters or fewer.`,
    };
  }
  return { valid: true, text };
}

export function validatePinnedNoteInput(
  rawText: string
): { valid: true; pinnedNote: string } | { valid: false; error: string } {
  const pinnedNote = rawText.replace(/\r\n/g, '\n').trim();
  if (pinnedNote.length > MAX_PINNED_NOTE_LENGTH) {
    return {
      valid: false,
      error: `Pinned note must be ${MAX_PINNED_NOTE_LENGTH} characters or fewer.`,
    };
  }
  return { valid: true, pinnedNote };
}

export function validateDeliveryDetailsInput(input: {
  contactHandle: string;
  shippingAddress?: string;
  deliveryNote?: string;
}):
  | {
      valid: true;
      contactHandle: string;
      shippingAddress: string;
      deliveryNote: string;
    }
  | { valid: false; error: string } {
  const contactHandle = input.contactHandle.replace(/\s+/g, ' ').trim();
  if (!contactHandle) {
    return {
      valid: false,
      error: 'Enter a contact handle or phone number so the host can reach you.',
    };
  }
  if (contactHandle.length > MAX_CONTACT_HANDLE_LENGTH) {
    return {
      valid: false,
      error: `Contact handle must be ${MAX_CONTACT_HANDLE_LENGTH} characters or fewer.`,
    };
  }

  const shippingAddress = (input.shippingAddress ?? '').replace(/\r\n/g, '\n').trim();
  if (shippingAddress.length > MAX_SHIPPING_ADDRESS_LENGTH) {
    return {
      valid: false,
      error: `Shipping address must be ${MAX_SHIPPING_ADDRESS_LENGTH} characters or fewer.`,
    };
  }

  const deliveryNote = (input.deliveryNote ?? '').replace(/\s+/g, ' ').trim();
  if (deliveryNote.length > MAX_DELIVERY_NOTE_LENGTH) {
    return {
      valid: false,
      error: `Delivery note must be ${MAX_DELIVERY_NOTE_LENGTH} characters or fewer.`,
    };
  }

  return { valid: true, contactHandle, shippingAddress, deliveryNote };
}

export function validateDropInput(input: {
  title: string;
  author?: string;
  condition?: string;
  price: string | number;
  currency?: string;
  note?: string;
  imageUrl?: string;
  holdMinutes?: number;
}):
  | {
      valid: true;
      title: string;
      author: string;
      condition: BookCondition;
      price: number;
      currency: CurrencyCode;
      note: string;
      imageUrl: string;
      holdMinutes: HoldMinutes;
    }
  | { valid: false; error: string } {
  const title = input.title.replace(/\s+/g, ' ').trim();
  if (!title) {
    return { valid: false, error: 'Enter a book title.' };
  }
  if (title.length > MAX_TITLE_LENGTH) {
    return {
      valid: false,
      error: `Title must be ${MAX_TITLE_LENGTH} characters or fewer.`,
    };
  }

  const author = (input.author ?? '').replace(/\s+/g, ' ').trim();
  if (author.length > MAX_AUTHOR_LENGTH) {
    return {
      valid: false,
      error: `Author must be ${MAX_AUTHOR_LENGTH} characters or fewer.`,
    };
  }

  const rawCondition = (input.condition ?? '').trim();
  if (!isValidBookCondition(rawCondition)) {
    return { valid: false, error: 'Select a valid book condition.' };
  }

  const rawCurrency = (input.currency ?? 'USD').trim().toUpperCase();
  if (!isSupportedCurrency(rawCurrency)) {
    return { valid: false, error: 'Select a supported currency.' };
  }

  const rawHold = input.holdMinutes ?? 15;
  if (!isValidHoldMinutes(rawHold)) {
    return { valid: false, error: 'Select a valid hold duration.' };
  }

  const cleanedPriceStr =
    typeof input.price === 'number'
      ? String(input.price)
      : String(input.price)
          .trim()
          .replace(/^(?:US\$|S\$|A\$|C\$|[$₹€£])\s*/i, '')
          .replace(/,/g, '');

  const parsedPrice =
    cleanedPriceStr.length > 0 && /^-?\d+(\.\d+)?$/.test(cleanedPriceStr)
      ? Number(cleanedPriceStr)
      : NaN;

  if (!Number.isFinite(parsedPrice) || parsedPrice <= 0) {
    return { valid: false, error: 'Enter a valid price greater than 0.' };
  }
  if (parsedPrice > 1_000_000) {
    return { valid: false, error: 'Price must be 1,000,000 or less.' };
  }

  const normalizedPrice = Math.round(parsedPrice * 100) / 100;
  const note = (input.note ?? '').trim().slice(0, MAX_NOTE_LENGTH);

  const imageUrl = (input.imageUrl ?? '').trim();
  if (imageUrl.length > MAX_IMAGE_URL_LENGTH) {
    return {
      valid: false,
      error: `Photo URL must be ${MAX_IMAGE_URL_LENGTH} characters or fewer.`,
    };
  }
  if (imageUrl.length > 0 && !HTTPS_IMAGE_URL_PATTERN.test(imageUrl)) {
    return {
      valid: false,
      error: 'Photo URL must start with https://',
    };
  }

  return {
    valid: true,
    title,
    author,
    condition: rawCondition,
    price: normalizedPrice,
    currency: rawCurrency,
    note,
    imageUrl,
    holdMinutes: rawHold,
  };
}

export function formatPrice(price: number, currency: string = 'USD'): string {
  const hasCents = Math.abs(price - Math.round(price)) > 0.001;
  const locale = currency === 'INR' ? 'en-IN' : 'en-US';
  try {
    return new Intl.NumberFormat(locale, {
      style: 'currency',
      currency,
      minimumFractionDigits: hasCents ? 2 : 0,
      maximumFractionDigits: hasCents ? 2 : 0,
    }).format(price);
  } catch {
    return `$${hasCents ? price.toFixed(2) : Math.round(price)}`;
  }
}

export function formatCountdown(remainingMs: number): string {
  const totalSeconds = Math.max(0, Math.ceil(remainingMs / 1000));
  const mins = Math.floor(totalSeconds / 60);
  const secs = totalSeconds % 60;
  return `${mins}:${secs.toString().padStart(2, '0')}`;
}

export function getHoldStatus(
  drop: Pick<ProductDropItem, 'status' | 'claimConfirmed' | 'holdMinutes' | 'claimedAt'>,
  nowMs: number
): HoldStatus {
  if (drop.status !== 'claimed') {
    return { state: 'none' };
  }
  if (drop.claimConfirmed) {
    return { state: 'confirmed' };
  }
  if (!drop.holdMinutes || drop.holdMinutes <= 0 || !drop.claimedAt) {
    return { state: 'none' };
  }
  const expiresAt = drop.claimedAt + drop.holdMinutes * 60_000;
  const remainingMs = expiresAt - nowMs;
  if (remainingMs <= 0) {
    return { state: 'expired', remainingMs: 0, formatted: '0:00' };
  }
  return {
    state: 'active',
    remainingMs,
    formatted: formatCountdown(remainingMs),
  };
}

export function getDropWaitlist(
  entries: WaitlistEntryItem[],
  dropId: string
): WaitlistEntryItem[] {
  return entries
    .filter((entry) => entry.dropId === dropId)
    .sort((a, b) => {
      if (a.createdAt !== b.createdAt) {
        return a.createdAt - b.createdAt;
      }
      return a.id.localeCompare(b.id);
    });
}

export function generateClaimCode(randomNumber = Math.random()): string {
  const num = Math.floor(1000 + (randomNumber % 1) * 9000);
  return `AR-${num}`;
}

export function createEmptyRoomState(sessionId = `sess_${Date.now()}`): RoomState {
  return {
    sessionId,
    items: [],
  };
}

export function mergeFeedItem(items: FeedItem[], incoming: FeedItem): FeedItem[] {
  const index = items.findIndex((item) => item.id === incoming.id);
  let next: FeedItem[];
  if (index >= 0) {
    next = [...items];
    next[index] = incoming;
  } else {
    next = [...items, incoming];
  }
  if (next.length > MAX_FEED_ITEMS) {
    return next.slice(next.length - MAX_FEED_ITEMS);
  }
  return next;
}

export function mergeLiveFeed(
  drops: ProductDropItem[],
  messages: ChatMessageItem[]
): FeedItem[] {
  const notices: SystemNoticeItem[] = drops
    .filter((d) => d.status === 'claimed' && d.claimedBy && d.claimCode)
    .map((d) => ({
      id: `notice-${d.id}-${d.claimCode}`,
      kind: 'notice',
      text: d.claimConfirmed
        ? `${d.claimedBy} purchased ${d.title} · Ref ${d.claimCode}`
        : `${d.claimedBy} claimed ${d.title} · Ref ${d.claimCode}`,
      createdAt: d.claimedAt ?? d.createdAt + 1,
      relatedDropId: d.id,
    }));

  const combined: FeedItem[] = [...drops, ...messages, ...notices];
  combined.sort((a, b) => {
    if (a.createdAt !== b.createdAt) {
      return a.createdAt - b.createdAt;
    }
    return a.id.localeCompare(b.id);
  });

  if (combined.length > MAX_FEED_ITEMS) {
    return combined.slice(combined.length - MAX_FEED_ITEMS);
  }
  return combined;
}

export function addChatMessage(
  state: RoomState,
  params: {
    id: string;
    authorName: string;
    authorRole: UserRole;
    authorId: string;
    text: string;
    createdAt: number;
  }
): { ok: true; state: RoomState; item: ChatMessageItem } | { ok: false; error: string } {
  const check = validateChatInput(params.text);
  if (!check.valid) {
    return { ok: false, error: check.error };
  }

  const item: ChatMessageItem = {
    id: params.id,
    kind: 'chat',
    authorName: sanitizeDisplayName(
      params.authorName,
      params.authorRole === 'admin' ? 'Host' : 'Guest'
    ),
    authorRole: params.authorRole,
    authorId: params.authorId,
    text: check.text,
    createdAt: params.createdAt,
  };

  return {
    ok: true,
    item,
    state: {
      ...state,
      items: mergeFeedItem(state.items, item),
    },
  };
}

export function removeChatMessage(
  state: RoomState,
  messageId: string
): { ok: true; state: RoomState; removed: ChatMessageItem } | { ok: false; message: string } {
  const target = state.items.find(
    (item): item is ChatMessageItem => item.kind === 'chat' && item.id === messageId
  );
  if (!target) {
    return { ok: false, message: 'Message not found.' };
  }
  return {
    ok: true,
    removed: target,
    state: {
      ...state,
      items: state.items.filter(
        (item) => !(item.kind === 'chat' && item.id === messageId)
      ),
    },
  };
}

export function addProductDrop(
  state: RoomState,
  params: {
    id: string;
    title: string;
    author?: string;
    condition?: BookCondition;
    price: string | number;
    note?: string;
    imageUrl?: string;
    photoId?: string;
    holdMinutes?: HoldMinutes;
    postedBy: string;
    createdAt: number;
    currency?: CurrencyCode;
  }
): { ok: true; state: RoomState; item: ProductDropItem } | { ok: false; error: string } {
  const check = validateDropInput({
    title: params.title,
    author: params.author,
    condition: params.condition,
    price: params.price,
    currency: params.currency,
    note: params.note,
    imageUrl: params.imageUrl,
    holdMinutes: params.holdMinutes,
  });
  if (!check.valid) {
    return { ok: false, error: check.error };
  }

  const item: ProductDropItem = {
    id: params.id,
    kind: 'product',
    title: check.title,
    author: check.author || undefined,
    condition: check.condition || undefined,
    price: check.price,
    currency: check.currency,
    note: check.note,
    imageUrl: check.imageUrl || undefined,
    photoId: params.photoId || undefined,
    holdMinutes: check.holdMinutes,
    claimConfirmed: false,
    postedBy: sanitizeDisplayName(params.postedBy, 'Host'),
    createdAt: params.createdAt,
    status: 'available',
  };

  return {
    ok: true,
    item,
    state: {
      ...state,
      items: mergeFeedItem(state.items, item),
    },
  };
}

export function editProductDrop(
  state: RoomState,
  dropId: string,
  updates: {
    title: string;
    author?: string;
    condition?: BookCondition;
    price: string | number;
    currency?: CurrencyCode;
    note?: string;
    imageUrl?: string;
    photoId?: string;
    holdMinutes?: HoldMinutes;
  }
): { ok: true; state: RoomState; drop: ProductDropItem } | { ok: false; error: string } {
  const target = state.items.find(
    (item): item is ProductDropItem => item.kind === 'product' && item.id === dropId
  );
  if (!target) {
    return { ok: false, error: 'Book listing not found.' };
  }

  const check = validateDropInput({
    title: updates.title,
    author: updates.author,
    condition: updates.condition,
    price: updates.price,
    currency: updates.currency ?? target.currency,
    note: updates.note,
    imageUrl: updates.imageUrl,
    holdMinutes: updates.holdMinutes ?? target.holdMinutes,
  });
  if (!check.valid) {
    return { ok: false, error: check.error };
  }

  const updatedDrop: ProductDropItem = {
    ...target,
    title: check.title,
    author: check.author || undefined,
    condition: check.condition || undefined,
    price: check.price,
    currency: check.currency,
    note: check.note,
    imageUrl: check.imageUrl || undefined,
    photoId: updates.photoId !== undefined ? updates.photoId || undefined : target.photoId,
    holdMinutes: check.holdMinutes,
  };

  return {
    ok: true,
    drop: updatedDrop,
    state: {
      ...state,
      items: mergeFeedItem(state.items, updatedDrop),
    },
  };
}

export function claimProductDrop(
  state: RoomState,
  params: {
    dropId: string;
    buyerId: string;
    buyerName: string;
    claimedAt: number;
    claimCode: string;
    noticeId: string;
  }
):
  | {
      ok: true;
      state: RoomState;
      drop: ProductDropItem;
      notice: SystemNoticeItem;
    }
  | {
      ok: false;
      code: 'NOT_FOUND' | 'ALREADY_CLAIMED' | 'INVALID_BUYER';
      message: string;
      existingDrop?: ProductDropItem;
    } {
  const buyerName = params.buyerName.replace(/\s+/g, ' ').trim().slice(0, MAX_NAME_LENGTH);
  if (!buyerName) {
    return {
      ok: false,
      code: 'INVALID_BUYER',
      message: 'Enter your name before buying.',
    };
  }

  const target = state.items.find(
    (item): item is ProductDropItem => item.kind === 'product' && item.id === params.dropId
  );

  if (!target) {
    return {
      ok: false,
      code: 'NOT_FOUND',
      message: 'This book listing is no longer in the session.',
    };
  }

  const holdState = getHoldStatus(target, params.claimedAt);
  const canTakeOverExpired = target.status === 'claimed' && holdState.state === 'expired';

  if (target.status === 'claimed' && !canTakeOverExpired) {
    return {
      ok: false,
      code: 'ALREADY_CLAIMED',
      message: `Already claimed by ${target.claimedBy ?? 'another buyer'}.`,
      existingDrop: target,
    };
  }

  const updatedDrop: ProductDropItem = {
    ...target,
    status: 'claimed',
    claimConfirmed: false,
    claimedBy: buyerName,
    claimedById: params.buyerId,
    claimedAt: params.claimedAt,
    claimCode: params.claimCode,
  };

  const notice: SystemNoticeItem = {
    id: params.noticeId,
    kind: 'notice',
    text: `${buyerName} claimed ${target.title} · Ref ${params.claimCode}`,
    createdAt: params.claimedAt,
    relatedDropId: target.id,
  };

  const itemsAfterDrop = mergeFeedItem(state.items, updatedDrop);
  const itemsAfterNotice = mergeFeedItem(itemsAfterDrop, notice);

  return {
    ok: true,
    drop: updatedDrop,
    notice,
    state: {
      ...state,
      items: itemsAfterNotice,
    },
  };
}

export function relistProductDrop(
  state: RoomState,
  params: {
    dropId: string;
    relistedAt: number;
    noticeId: string;
  }
):
  | {
      ok: true;
      state: RoomState;
      drop: ProductDropItem;
      notice: SystemNoticeItem;
    }
  | { ok: false; message: string } {
  const target = state.items.find(
    (item): item is ProductDropItem => item.kind === 'product' && item.id === params.dropId
  );

  if (!target) {
    return { ok: false, message: 'Book listing not found.' };
  }

  if (target.status === 'available') {
    return { ok: false, message: 'Book is already available.' };
  }

  const updatedDrop: ProductDropItem = {
    ...target,
    status: 'available',
    claimConfirmed: false,
    claimedBy: undefined,
    claimedById: undefined,
    claimedAt: undefined,
    claimCode: undefined,
  };

  const notice: SystemNoticeItem = {
    id: params.noticeId,
    kind: 'notice',
    text: `${target.title} is available again`,
    createdAt: params.relistedAt,
    relatedDropId: target.id,
  };

  const itemsAfterDrop = mergeFeedItem(state.items, updatedDrop);
  const itemsAfterNotice = mergeFeedItem(itemsAfterDrop, notice);

  return {
    ok: true,
    drop: updatedDrop,
    notice,
    state: {
      ...state,
      items: itemsAfterNotice,
    },
  };
}

export function removeProductDrop(
  state: RoomState,
  dropId: string
): { ok: true; state: RoomState; removed: ProductDropItem } | { ok: false; message: string } {
  const target = state.items.find(
    (item): item is ProductDropItem => item.kind === 'product' && item.id === dropId
  );

  if (!target) {
    return { ok: false, message: 'Book listing not found.' };
  }

  const nextItems = state.items.filter(
    (item) =>
      !(item.kind === 'product' && item.id === dropId) &&
      !(item.kind === 'notice' && item.relatedDropId === dropId)
  );

  return {
    ok: true,
    removed: target,
    state: {
      ...state,
      items: nextItems,
    },
  };
}

export function matchesBookSearch(
  drop: Pick<ProductDropItem, 'title' | 'author' | 'note' | 'condition'>,
  rawQuery: string
): boolean {
  const query = rawQuery.trim().toLowerCase();
  if (!query) return true;
  const haystack = [
    drop.title,
    drop.author ?? '',
    drop.condition ?? '',
    drop.note ?? '',
  ]
    .join(' ')
    .toLowerCase();
  return query.split(/\s+/).every((term) => haystack.includes(term));
}

export function filterFeedItems(
  items: FeedItem[],
  filter: FeedFilter,
  searchQuery = ''
): FeedItem[] {
  const normalizedQuery = searchQuery.trim();
  const baseItems =
    filter === 'all'
      ? items
      : filter === 'available'
        ? items.filter(
            (item): item is ProductDropItem =>
              item.kind === 'product' && item.status === 'available'
          )
        : items.filter(
            (item): item is ProductDropItem =>
              item.kind === 'product' && item.status === 'claimed'
          );

  if (!normalizedQuery) {
    return baseItems;
  }

  return baseItems.filter(
    (item): item is ProductDropItem =>
      item.kind === 'product' && matchesBookSearch(item, normalizedQuery)
  );
}

export function getProductCounts(items: FeedItem[]): {
  available: number;
  claimed: number;
  totalDrops: number;
} {
  let available = 0;
  let claimed = 0;
  for (const item of items) {
    if (item.kind === 'product') {
      if (item.status === 'available') {
        available += 1;
      } else {
        claimed += 1;
      }
    }
  }
  return { available, claimed, totalDrops: available + claimed };
}

export function normalizeWhatsAppInput(raw: string): string {
  const trimmed = raw.trim();
  if (!trimmed) return '';
  const hasLeadingPlus = trimmed.startsWith('+');
  const stripped = trimmed.replace(/[\s\-().]/g, '');
  if (hasLeadingPlus) {
    return `+${stripped.slice(1)}`;
  }
  return stripped;
}

export function validateWhatsAppNumber(
  raw: string,
  options?: { allowEmpty?: boolean }
):
  | { valid: true; normalized: string; digits: string }
  | { valid: false; error: string } {
  const normalized = normalizeWhatsAppInput(raw);
  if (!normalized) {
    if (options?.allowEmpty) {
      return { valid: true, normalized: '', digits: '' };
    }
    return {
      valid: false,
      error: 'Enter your WhatsApp number with country code (e.g. +1 555 019 2834).',
    };
  }
  if (!WHATSAPP_NUMBER_PATTERN.test(normalized)) {
    return {
      valid: false,
      error: 'Enter a valid WhatsApp number (7 to 15 digits, optional leading +).',
    };
  }
  const digits = normalized.replace(/^\+/, '');
  return { valid: true, normalized, digits };
}

export interface CartCurrencyTotal {
  currency: CurrencyCode;
  total: number;
  formatted: string;
}

export function getCartTotalsByCurrency(
  items: readonly ProductDropItem[]
): CartCurrencyTotal[] {
  const map = new Map<CurrencyCode, number>();
  for (const item of items) {
    map.set(item.currency, (map.get(item.currency) ?? 0) + item.price);
  }
  return Array.from(map.entries()).map(([currency, total]) => {
    const rounded = Math.round(total * 100) / 100;
    return {
      currency,
      total: rounded,
      formatted: formatPrice(rounded, currency),
    };
  });
}

export function buildWhatsAppCartMessage(params: {
  groupName: string;
  buyerName: string;
  buyerWhatsapp?: string;
  items: readonly ProductDropItem[];
}): string {
  const safeBuyer = sanitizeDisplayName(params.buyerName, 'Buyer');
  const lines: string[] = [
    `Hi! Here are my Book Store for tiny reader cart details (${params.groupName}):`,
    '',
  ];

  params.items.forEach((item, index) => {
    const authorPart = item.author ? ` by ${item.author}` : '';
    const refPart = item.claimCode ? ` · Ref ${item.claimCode}` : '';
    const statePart = item.claimConfirmed ? ' (Confirmed)' : '';
    lines.push(
      `${index + 1}. ${item.title}${authorPart} - ${formatPrice(item.price, item.currency)}${refPart}${statePart}`
    );
  });

  const totals = getCartTotalsByCurrency(params.items);
  if (totals.length > 0) {
    lines.push('');
    lines.push(`Total: ${totals.map((t) => t.formatted).join(' + ')}`);
  }

  lines.push(`Buyer: ${safeBuyer}`);
  if (params.buyerWhatsapp && params.buyerWhatsapp.trim()) {
    lines.push(`WhatsApp: ${params.buyerWhatsapp.trim()}`);
  }

  return lines.join('\n');
}

export function buildWhatsAppCartUrl(params: {
  recipientPhone?: string;
  message: string;
}): string {
  const encoded = encodeURIComponent(params.message);
  if (params.recipientPhone) {
    const check = validateWhatsAppNumber(params.recipientPhone, { allowEmpty: true });
    if (check.valid && check.digits.length >= 7) {
      return `https://wa.me/${check.digits}?text=${encoded}`;
    }
  }
  return `https://wa.me/?text=${encoded}`;
}
