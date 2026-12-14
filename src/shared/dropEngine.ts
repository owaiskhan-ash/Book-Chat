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

export const AGE_GROUPS = ['', '0-2 yrs', '3-5 yrs', '6-8 yrs', '9+ yrs'] as const;
export type AgeGroup = (typeof AGE_GROUPS)[number];
export type AgeGroupFilter = 'all' | Exclude<AgeGroup, ''>;

export const AGE_GROUP_LABELS: Record<Exclude<AgeGroup, ''>, { short: string; full: string }> = {
  '0-2 yrs': { short: '0-2 yrs', full: '0-2 yrs (Board Books)' },
  '3-5 yrs': { short: '3-5 yrs', full: '3-5 yrs (Picture Books)' },
  '6-8 yrs': { short: '6-8 yrs', full: '6-8 yrs (Early Readers)' },
  '9+ yrs': { short: '9+ yrs', full: '9+ yrs (Chapter Books)' },
};

export const HOLD_DURATION_OPTIONS = [0, 10, 15, 30, 60] as const;
export type HoldMinutes = (typeof HOLD_DURATION_OPTIONS)[number];

export const FULFILLMENT_STATUSES = ['pending', 'paid', 'packed', 'shipped'] as const;
export type FulfillmentStatus = (typeof FULFILLMENT_STATUSES)[number];
export type FulfillmentFilter = 'all' | FulfillmentStatus;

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
export const MAX_VIDEO_URL_LENGTH = 500;
export const MAX_VIDEO_DATA_URL_LENGTH = 900_000;
export const MAX_MESSAGE_LENGTH = 500;
export const MAX_THREAD_PREVIEW_LENGTH = 200;
export const MAX_COURIER_NAME_LENGTH = 40;
export const MAX_TRACKING_CODE_LENGTH = 80;
export const MAX_NAME_LENGTH = 32;
export const HTTPS_IMAGE_URL_PATTERN = /^https:\/\/.+$/;
export const HTTPS_VIDEO_URL_PATTERN = /^https:\/\/.+$/;
export const PHOTO_DATA_URL_PATTERN =
  /^data:image\/(jpeg|webp|png);base64,[A-Za-z0-9+/=]+$/;
export const VIDEO_DATA_URL_PATTERN =
  /^data:video\/(mp4|webm);base64,[A-Za-z0-9+/=]+$/;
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
  ageGroup?: AgeGroup;
  condition?: BookCondition;
  price: number;
  currency: CurrencyCode;
  note: string;
  imageUrl?: string;
  photoId?: string;
  videoUrl?: string;
  videoId?: string;
  holdMinutes: HoldMinutes;
  claimConfirmed: boolean;
  fulfillmentStatus?: FulfillmentStatus;
  courierName?: string;
  trackingCode?: string;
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
  ageGroup?: AgeGroup;
  condition?: BookCondition;
  price: number;
  currency: CurrencyCode;
  note: string;
  imageUrl?: string;
  photoId?: string;
  videoUrl?: string;
  videoId?: string;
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

export function isValidAgeGroup(value: unknown): value is AgeGroup {
  return (
    typeof value === 'string' &&
    (AGE_GROUPS as readonly string[]).includes(value)
  );
}

export function isValidHoldMinutes(value: unknown): value is HoldMinutes {
  return (
    typeof value === 'number' &&
    (HOLD_DURATION_OPTIONS as readonly number[]).includes(value)
  );
}

export type ParsedBookVideo =
  | { kind: 'native'; src: string; externalUrl?: string }
  | {
      kind: 'iframe';
      embedUrl: string;
      externalUrl: string;
      provider: 'YouTube' | 'Vimeo' | 'Google Drive' | 'Instagram';
      aspect: 'landscape' | 'portrait';
    };

export function parseBookVideoSource(rawSource?: string | null): ParsedBookVideo | null {
  const source = (rawSource ?? '').trim();
  if (!source) return null;

  if (VIDEO_DATA_URL_PATTERN.test(source)) {
    return { kind: 'native', src: source };
  }

  if (!HTTPS_VIDEO_URL_PATTERN.test(source)) {
    return null;
  }

  let parsed: URL;
  try {
    parsed = new URL(source);
  } catch {
    return null;
  }

  if (parsed.protocol !== 'https:') {
    return null;
  }

  const host = parsed.hostname.replace(/^www\./, '').toLowerCase();
  const path = parsed.pathname;

  // YouTube / YouTube Shorts
  if (host === 'youtube.com' || host === 'm.youtube.com' || host === 'youtu.be') {
    let videoId = '';
    let isShort = false;
    if (host === 'youtu.be') {
      videoId = path.replace(/^\/+/, '').split('/')[0] ?? '';
    } else if (path.startsWith('/shorts/')) {
      videoId = path.slice('/shorts/'.length).split('/')[0] ?? '';
      isShort = true;
    } else if (path.startsWith('/embed/')) {
      videoId = path.slice('/embed/'.length).split('/')[0] ?? '';
    } else if (path === '/watch') {
      videoId = parsed.searchParams.get('v') ?? '';
    }
    if (/^[a-zA-Z0-9_-]{6,20}$/.test(videoId)) {
      return {
        kind: 'iframe',
        embedUrl: `https://www.youtube.com/embed/${videoId}?rel=0&playsinline=1`,
        externalUrl: source,
        provider: 'YouTube',
        aspect: isShort ? 'portrait' : 'landscape',
      };
    }
  }

  // Vimeo
  if (host === 'vimeo.com' || host === 'player.vimeo.com') {
    const match = path.match(/(?:\/video)?\/(\d{5,15})/);
    if (match?.[1]) {
      return {
        kind: 'iframe',
        embedUrl: `https://player.vimeo.com/video/${match[1]}`,
        externalUrl: source,
        provider: 'Vimeo',
        aspect: 'landscape',
      };
    }
  }

  // Google Drive shared video link
  if (host === 'drive.google.com') {
    const fileMatch = path.match(/\/file\/d\/([a-zA-Z0-9_-]{10,100})/);
    const driveId = fileMatch?.[1] ?? parsed.searchParams.get('id') ?? '';
    if (/^[a-zA-Z0-9_-]{10,100}$/.test(driveId)) {
      return {
        kind: 'iframe',
        embedUrl: `https://drive.google.com/file/d/${driveId}/preview`,
        externalUrl: source,
        provider: 'Google Drive',
        aspect: 'landscape',
      };
    }
  }

  // Instagram Reel / Post
  if (host === 'instagram.com') {
    const igMatch = path.match(/^\/(reel|reels|p)\/([a-zA-Z0-9_-]{5,40})/);
    if (igMatch?.[2]) {
      const kindSeg = igMatch[1] === 'p' ? 'p' : 'reel';
      return {
        kind: 'iframe',
        embedUrl: `https://www.instagram.com/${kindSeg}/${igMatch[2]}/embed/`,
        externalUrl: source,
        provider: 'Instagram',
        aspect: 'portrait',
      };
    }
  }

  // Direct HTTPS video URL (MP4 / WebM / MOV / CDN stream)
  return { kind: 'native', src: source, externalUrl: source };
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
  ageGroup?: string;
  condition?: string;
  price: string | number;
  currency?: string;
  note?: string;
  imageUrl?: string;
  videoUrl?: string;
  holdMinutes?: number;
}):
  | {
      valid: true;
      title: string;
      author: string;
      ageGroup: AgeGroup;
      condition: BookCondition;
      price: number;
      currency: CurrencyCode;
      note: string;
      imageUrl: string;
      videoUrl: string;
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

  const rawAgeGroup = (input.ageGroup ?? '').trim();
  if (!isValidAgeGroup(rawAgeGroup)) {
    return { valid: false, error: 'Select a valid age group.' };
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

  const videoUrl = (input.videoUrl ?? '').trim();
  if (videoUrl.length > MAX_VIDEO_URL_LENGTH) {
    return {
      valid: false,
      error: `Video URL must be ${MAX_VIDEO_URL_LENGTH} characters or fewer.`,
    };
  }
  if (videoUrl.length > 0 && !HTTPS_VIDEO_URL_PATTERN.test(videoUrl)) {
    return {
      valid: false,
      error: 'Video URL must start with https://',
    };
  }

  return {
    valid: true,
    title,
    author,
    ageGroup: rawAgeGroup,
    condition: rawCondition,
    price: normalizedPrice,
    currency: rawCurrency,
    note,
    imageUrl,
    videoUrl,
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
    ageGroup?: AgeGroup;
    condition?: BookCondition;
    price: string | number;
    note?: string;
    imageUrl?: string;
    photoId?: string;
    videoUrl?: string;
    videoId?: string;
    holdMinutes?: HoldMinutes;
    postedBy: string;
    createdAt: number;
    currency?: CurrencyCode;
  }
): { ok: true; state: RoomState; item: ProductDropItem } | { ok: false; error: string } {
  const check = validateDropInput({
    title: params.title,
    author: params.author,
    ageGroup: params.ageGroup,
    condition: params.condition,
    price: params.price,
    currency: params.currency,
    note: params.note,
    imageUrl: params.imageUrl,
    videoUrl: params.videoUrl,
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
    ageGroup: check.ageGroup || undefined,
    condition: check.condition || undefined,
    price: check.price,
    currency: check.currency,
    note: check.note,
    imageUrl: check.imageUrl || undefined,
    photoId: params.photoId || undefined,
    videoUrl: check.videoUrl || undefined,
    videoId: params.videoId || undefined,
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
    ageGroup?: AgeGroup;
    condition?: BookCondition;
    price: string | number;
    currency?: CurrencyCode;
    note?: string;
    imageUrl?: string;
    photoId?: string;
    videoUrl?: string;
    videoId?: string;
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
    ageGroup: updates.ageGroup ?? target.ageGroup,
    condition: updates.condition,
    price: updates.price,
    currency: updates.currency ?? target.currency,
    note: updates.note,
    imageUrl: updates.imageUrl,
    videoUrl: updates.videoUrl ?? target.videoUrl,
    holdMinutes: updates.holdMinutes ?? target.holdMinutes,
  });
  if (!check.valid) {
    return { ok: false, error: check.error };
  }

  const updatedDrop: ProductDropItem = {
    ...target,
    title: check.title,
    author: check.author || undefined,
    ageGroup: check.ageGroup || undefined,
    condition: check.condition || undefined,
    price: check.price,
    currency: check.currency,
    note: check.note,
    imageUrl: check.imageUrl || undefined,
    photoId: updates.photoId !== undefined ? updates.photoId || undefined : target.photoId,
    videoUrl: check.videoUrl || undefined,
    videoId: updates.videoId !== undefined ? updates.videoId || undefined : target.videoId,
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

  if (target.status === 'claimed') {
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
  drop: Pick<ProductDropItem, 'title' | 'author' | 'ageGroup' | 'note' | 'condition'>,
  rawQuery: string
): boolean {
  const query = rawQuery.trim().toLowerCase();
  if (!query) return true;
  const ageLabel =
    drop.ageGroup && drop.ageGroup in AGE_GROUP_LABELS
      ? AGE_GROUP_LABELS[drop.ageGroup].full
      : drop.ageGroup ?? '';
  const haystack = [
    drop.title,
    drop.author ?? '',
    ageLabel,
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
  searchQuery = '',
  ageGroupFilter: AgeGroupFilter = 'all'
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

  const ageFiltered =
    ageGroupFilter === 'all'
      ? baseItems
      : baseItems.filter(
          (item): item is ProductDropItem =>
            item.kind === 'product' && item.ageGroup === ageGroupFilter
        );

  if (!normalizedQuery) {
    return ageFiltered;
  }

  return ageFiltered.filter(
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
  shippingAddress?: string;
  deliveryNote?: string;
  items: readonly ProductDropItem[];
}): string {
  const safeBuyer = sanitizeDisplayName(params.buyerName, 'Buyer');
  const lines: string[] = [
    `Hi! Here are my Book Store for tiny reader cart details (${params.groupName}):`,
    '',
  ];

  params.items.forEach((item, index) => {
    const authorPart = item.author ? ` by ${item.author}` : '';
    const agePart = item.ageGroup ? ` (${item.ageGroup})` : '';
    const refPart = item.claimCode ? ` · Ref ${item.claimCode}` : '';
    const statePart = item.claimConfirmed ? ' [Confirmed]' : '';
    lines.push(
      `${index + 1}. ${item.title}${authorPart}${agePart} - ${formatPrice(item.price, item.currency)}${refPart}${statePart}`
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
  if (params.shippingAddress && params.shippingAddress.trim()) {
    lines.push(`Delivery: ${params.shippingAddress.trim().replace(/\s*\n+\s*/g, ', ')}`);
  }
  if (params.deliveryNote && params.deliveryNote.trim()) {
    lines.push(`Note: ${params.deliveryNote.trim()}`);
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

export function findContextualDropForMessage(
  feedItems: readonly FeedItem[],
  messageId: string
): ProductDropItem | null {
  const msgIndex = feedItems.findIndex(
    (item) => item.kind === 'chat' && item.id === messageId
  );

  if (msgIndex > 0) {
    for (let i = msgIndex - 1; i >= 0; i--) {
      const candidate = feedItems[i];
      if (candidate.kind === 'product' && candidate.status === 'available') {
        return candidate;
      }
    }
  }

  // Fall back to the newest available drop in the room
  for (let i = feedItems.length - 1; i >= 0; i--) {
    const candidate = feedItems[i];
    if (candidate.kind === 'product' && candidate.status === 'available') {
      return candidate;
    }
  }

  return null;
}

export interface DirectMessageItem {
  id: string;
  customerId: string;
  senderId: string;
  senderName: string;
  senderRole: UserRole;
  text: string;
  createdAt: number;
}

export interface CustomerPurchaseRecord {
  roomId: DropGroupId;
  roomName: string;
  drop: ProductDropItem;
  delivery?: DeliveryDetailsItem | null;
}

export interface CustomerHistorySummary {
  totalBooks: number;
  confirmedBooks: number;
  pendingBooks: number;
  totalsByCurrency: CartCurrencyTotal[];
  purchases: CustomerPurchaseRecord[];
}

export function summarizeCustomerPurchases(
  records: readonly CustomerPurchaseRecord[]
): CustomerHistorySummary {
  const purchases = [...records].sort((a, b) => {
    const aTime = a.drop.claimedAt ?? a.drop.createdAt;
    const bTime = b.drop.claimedAt ?? b.drop.createdAt;
    if (bTime !== aTime) return bTime - aTime;
    return b.drop.id.localeCompare(a.drop.id);
  });

  let confirmedBooks = 0;
  for (const rec of purchases) {
    if (rec.drop.claimConfirmed) {
      confirmedBooks += 1;
    }
  }

  return {
    totalBooks: purchases.length,
    confirmedBooks,
    pendingBooks: purchases.length - confirmedBooks,
    totalsByCurrency: getCartTotalsByCurrency(purchases.map((p) => p.drop)),
    purchases,
  };
}

export function sortDirectMessages(
  messages: readonly DirectMessageItem[]
): DirectMessageItem[] {
  return [...messages].sort((a, b) => {
    if (a.createdAt !== b.createdAt) return a.createdAt - b.createdAt;
    return a.id.localeCompare(b.id);
  });
}

export function countUnreadDirectMessages(
  messages: readonly DirectMessageItem[],
  viewerRole: UserRole,
  lastReadMs: number
): number {
  let unread = 0;
  for (const msg of messages) {
    if (msg.senderRole !== viewerRole && msg.createdAt > lastReadMs) {
      unread += 1;
    }
  }
  return unread;
}

export function isValidFulfillmentStatus(value: unknown): value is FulfillmentStatus {
  return (
    typeof value === 'string' &&
    (FULFILLMENT_STATUSES as readonly string[]).includes(value)
  );
}

export function resolveFulfillmentStatus(
  drop: Pick<ProductDropItem, 'fulfillmentStatus' | 'claimConfirmed'>
): FulfillmentStatus {
  if (drop.fulfillmentStatus && isValidFulfillmentStatus(drop.fulfillmentStatus)) {
    return drop.fulfillmentStatus;
  }
  return drop.claimConfirmed ? 'paid' : 'pending';
}

export const FULFILLMENT_STATUS_LABELS: Record<FulfillmentStatus, string> = {
  pending: 'Pending',
  paid: 'Paid',
  packed: 'Packed',
  shipped: 'Shipped',
};

export interface DirectMessageThreadItem {
  customerId: string;
  customerName: string;
  lastMessageText: string;
  lastSenderRole: UserRole;
  lastMessageAt: number;
  adminLastReadAt?: number;
  updatedAt: number;
}

export function truncateThreadPreview(text: string): string {
  const clean = text.replace(/\s+/g, ' ').trim();
  if (clean.length <= MAX_THREAD_PREVIEW_LENGTH) return clean;
  return `${clean.slice(0, MAX_THREAD_PREVIEW_LENGTH - 3).trimEnd()}...`;
}

export function isDirectMessageThreadUnread(
  thread: Pick<DirectMessageThreadItem, 'lastSenderRole' | 'lastMessageAt' | 'adminLastReadAt'>
): boolean {
  if (thread.lastSenderRole !== 'buyer') return false;
  return thread.lastMessageAt > (thread.adminLastReadAt ?? 0);
}

export function sortDirectMessageThreads(
  threads: readonly DirectMessageThreadItem[]
): DirectMessageThreadItem[] {
  return [...threads].sort((a, b) => {
    const aUnread = isDirectMessageThreadUnread(a) ? 1 : 0;
    const bUnread = isDirectMessageThreadUnread(b) ? 1 : 0;
    if (bUnread !== aUnread) return bUnread - aUnread;
    if (b.lastMessageAt !== a.lastMessageAt) return b.lastMessageAt - a.lastMessageAt;
    return a.customerName.localeCompare(b.customerName);
  });
}

export function countUnreadAdminThreads(
  threads: readonly DirectMessageThreadItem[]
): number {
  let count = 0;
  for (const thread of threads) {
    if (isDirectMessageThreadUnread(thread)) {
      count += 1;
    }
  }
  return count;
}

export interface CustomerOrderGroup {
  customerId: string;
  customerName: string;
  whatsappNumber: string;
  shippingAddress: string;
  deliveryNote: string;
  records: CustomerPurchaseRecord[];
  totalsByCurrency: CartCurrencyTotal[];
  latestClaimedAt: number;
  countsByStatus: Record<FulfillmentStatus, number>;
}

export function groupCustomerOrders(params: {
  records: readonly CustomerPurchaseRecord[];
  whatsappByCustomerId?: Readonly<Record<string, string>>;
}): CustomerOrderGroup[] {
  const byCustomer = new Map<string, CustomerPurchaseRecord[]>();

  for (const record of params.records) {
    if (record.drop.status !== 'claimed') continue;
    const customerId = record.drop.claimedById || `guest-${record.drop.claimedBy || record.drop.id}`;
    const list = byCustomer.get(customerId);
    if (list) {
      list.push(record);
    } else {
      byCustomer.set(customerId, [record]);
    }
  }

  const groups: CustomerOrderGroup[] = [];

  for (const [customerId, rawRecords] of byCustomer.entries()) {
    const records = [...rawRecords].sort((a, b) => {
      const aTs = a.drop.claimedAt ?? a.drop.createdAt;
      const bTs = b.drop.claimedAt ?? b.drop.createdAt;
      if (bTs !== aTs) return bTs - aTs;
      return b.drop.id.localeCompare(a.drop.id);
    });

    const latestRecord = records[0];
    const customerName =
      latestRecord.drop.claimedBy?.trim() || 'Buyer';

    const deliveries = records
      .map((r) => r.delivery)
      .filter((d): d is DeliveryDetailsItem => Boolean(d))
      .sort((a, b) => b.updatedAt - a.updatedAt);

    const latestDelivery = deliveries[0] ?? null;
    const whatsappNumber =
      params.whatsappByCustomerId?.[customerId]?.trim() ||
      latestDelivery?.contactHandle?.trim() ||
      '';
    const shippingAddress = latestDelivery?.shippingAddress?.trim() || '';
    const deliveryNote = latestDelivery?.deliveryNote?.trim() || '';

    const countsByStatus: Record<FulfillmentStatus, number> = {
      pending: 0,
      paid: 0,
      packed: 0,
      shipped: 0,
    };

    for (const rec of records) {
      const status = resolveFulfillmentStatus(rec.drop);
      countsByStatus[status] += 1;
    }

    groups.push({
      customerId,
      customerName,
      whatsappNumber,
      shippingAddress,
      deliveryNote,
      records,
      totalsByCurrency: getCartTotalsByCurrency(records.map((r) => r.drop)),
      latestClaimedAt: latestRecord.drop.claimedAt ?? latestRecord.drop.createdAt,
      countsByStatus,
    });
  }

  return groups.sort((a, b) => {
    if (b.latestClaimedAt !== a.latestClaimedAt) {
      return b.latestClaimedAt - a.latestClaimedAt;
    }
    return a.customerName.localeCompare(b.customerName);
  });
}

export function filterCustomerOrderGroups(params: {
  groups: readonly CustomerOrderGroup[];
  statusFilter: FulfillmentFilter;
  roomFilter: 'all' | DropGroupId;
  searchQuery: string;
}): CustomerOrderGroup[] {
  const query = params.searchQuery.trim().toLowerCase();
  const terms = query ? query.split(/\s+/) : [];

  const filtered: CustomerOrderGroup[] = [];

  for (const group of params.groups) {
    const matchingRecords = group.records.filter((rec) => {
      if (params.roomFilter !== 'all' && rec.roomId !== params.roomFilter) {
        return false;
      }
      if (
        params.statusFilter !== 'all' &&
        resolveFulfillmentStatus(rec.drop) !== params.statusFilter
      ) {
        return false;
      }
      if (terms.length > 0) {
        const haystack = [
          group.customerName,
          group.whatsappNumber,
          group.shippingAddress,
          rec.roomName,
          rec.drop.title,
          rec.drop.author ?? '',
          rec.drop.claimCode ?? '',
          rec.drop.courierName ?? '',
          rec.drop.trackingCode ?? '',
        ]
          .join(' ')
          .toLowerCase();
        if (!terms.every((t) => haystack.includes(t))) {
          return false;
        }
      }
      return true;
    });

    if (matchingRecords.length === 0) continue;

    const countsByStatus: Record<FulfillmentStatus, number> = {
      pending: 0,
      paid: 0,
      packed: 0,
      shipped: 0,
    };
    for (const rec of matchingRecords) {
      countsByStatus[resolveFulfillmentStatus(rec.drop)] += 1;
    }

    filtered.push({
      ...group,
      records: matchingRecords,
      totalsByCurrency: getCartTotalsByCurrency(matchingRecords.map((r) => r.drop)),
      countsByStatus,
    });
  }

  return filtered;
}

export function buildCustomerPackingSlip(order: CustomerOrderGroup): string {
  const lines: string[] = [
    `Book Store for tiny reader - Packing Slip`,
    `Customer: ${order.customerName}`,
  ];
  if (order.whatsappNumber) {
    lines.push(`WhatsApp: ${order.whatsappNumber}`);
  }
  if (order.shippingAddress) {
    lines.push(`Address: ${order.shippingAddress.replace(/\s*\n+\s*/g, ', ')}`);
  }
  if (order.deliveryNote) {
    lines.push(`Note: ${order.deliveryNote}`);
  }
  lines.push('');
  order.records.forEach((rec, idx) => {
    const status = FULFILLMENT_STATUS_LABELS[resolveFulfillmentStatus(rec.drop)];
    const refPart = rec.drop.claimCode ? ` · Ref ${rec.drop.claimCode}` : '';
    const trackingPart = rec.drop.trackingCode
      ? ` · Tracking: ${rec.drop.courierName ? `${rec.drop.courierName} ` : ''}${rec.drop.trackingCode}`
      : '';
    lines.push(
      `${idx + 1}. ${rec.drop.title} (${rec.roomName}) - ${formatPrice(rec.drop.price, rec.drop.currency)}${refPart} [${status}]${trackingPart}`
    );
  });
  if (order.totalsByCurrency.length > 0) {
    lines.push('');
    lines.push(
      `Total: ${order.totalsByCurrency.map((t) => t.formatted).join(' + ')}`
    );
  }
  return lines.join('\n');
}

function escapeCsvCell(value: string | number | undefined | null): string {
  const raw = String(value ?? '');
  if (/[",\r\n]/.test(raw)) {
    return `"${raw.replace(/"/g, '""')}"`;
  }
  return raw;
}

export function buildOrdersCsv(groups: readonly CustomerOrderGroup[]): string {
  const headers = [
    'Customer',
    'WhatsApp',
    'Address',
    'Delivery Note',
    'Drop Room',
    'Book Title',
    'Author',
    'Ref Code',
    'Price',
    'Currency',
    'Status',
    'Courier',
    'Tracking Code',
    'Claimed At',
  ];
  const rows: string[] = [headers.map(escapeCsvCell).join(',')];

  for (const group of groups) {
    for (const rec of group.records) {
      const status = FULFILLMENT_STATUS_LABELS[resolveFulfillmentStatus(rec.drop)];
      const claimedIso = new Date(
        rec.drop.claimedAt ?? rec.drop.createdAt
      ).toISOString();
      rows.push(
        [
          group.customerName,
          group.whatsappNumber,
          group.shippingAddress.replace(/\s*\n+\s*/g, ', '),
          group.deliveryNote,
          rec.roomName,
          rec.drop.title,
          rec.drop.author ?? '',
          rec.drop.claimCode ?? '',
          rec.drop.price,
          rec.drop.currency,
          status,
          rec.drop.courierName ?? '',
          rec.drop.trackingCode ?? '',
          claimedIso,
        ]
          .map(escapeCsvCell)
          .join(',')
      );
    }
  }

  return rows.join('\n');
}

