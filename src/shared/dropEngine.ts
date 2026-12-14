export type UserRole = 'admin' | 'buyer';

export type FeedFilter = 'all' | 'available' | 'claimed';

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
  price: number;
  currency: string;
  note: string;
  imageUrl?: string;
  postedBy: string;
  postedById?: string;
  createdAt: number;
  status: 'available' | 'claimed';
  claimedBy?: string;
  claimedById?: string;
  claimedAt?: number;
  claimCode?: string;
}

export type FeedItem = ChatMessageItem | ProductDropItem | SystemNoticeItem;

export interface RoomState {
  sessionId: string;
  items: FeedItem[];
}

// Blueprint-synchronized constants (verbatim from firebase-blueprint.json)
export const MAX_FEED_ITEMS = 200;
export const MAX_TITLE_LENGTH = 80;
export const MAX_NOTE_LENGTH = 240;
export const MAX_IMAGE_URL_LENGTH = 500;
export const MAX_MESSAGE_LENGTH = 500;
export const MAX_NAME_LENGTH = 32;
export const HTTPS_IMAGE_URL_PATTERN = /^https:\/\/.+$/;
export const CLAIM_CODE_PATTERN = /^AR-[0-9]{4}$/;
export const VALID_ID_PATTERN = /^[a-zA-Z0-9_-]+$/;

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

export function validateDropInput(input: {
  title: string;
  price: string | number;
  note?: string;
  imageUrl?: string;
}):
  | { valid: true; title: string; price: number; note: string; imageUrl: string }
  | { valid: false; error: string } {
  const title = input.title.replace(/\s+/g, ' ').trim();
  if (!title) {
    return { valid: false, error: 'Enter a product title.' };
  }
  if (title.length > MAX_TITLE_LENGTH) {
    return {
      valid: false,
      error: `Product title must be ${MAX_TITLE_LENGTH} characters or fewer.`,
    };
  }

  const cleanedPriceStr =
    typeof input.price === 'number'
      ? String(input.price)
      : String(input.price).trim().replace(/^\$\s*/, '').replace(/,/g, '');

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
    price: normalizedPrice,
    note,
    imageUrl,
  };
}

export function formatPrice(price: number, currency = 'USD'): string {
  const hasCents = Math.abs(price - Math.round(price)) > 0.001;
  try {
    return new Intl.NumberFormat('en-US', {
      style: 'currency',
      currency,
      minimumFractionDigits: hasCents ? 2 : 0,
      maximumFractionDigits: hasCents ? 2 : 0,
    }).format(price);
  } catch {
    return `$${hasCents ? price.toFixed(2) : Math.round(price)}`;
  }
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
      text: `${d.claimedBy} claimed ${d.title} · Ref ${d.claimCode}`,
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

export function addProductDrop(
  state: RoomState,
  params: {
    id: string;
    title: string;
    price: string | number;
    note?: string;
    imageUrl?: string;
    postedBy: string;
    createdAt: number;
    currency?: string;
  }
): { ok: true; state: RoomState; item: ProductDropItem } | { ok: false; error: string } {
  const check = validateDropInput({
    title: params.title,
    price: params.price,
    note: params.note,
    imageUrl: params.imageUrl,
  });
  if (!check.valid) {
    return { ok: false, error: check.error };
  }

  const item: ProductDropItem = {
    id: params.id,
    kind: 'product',
    title: check.title,
    price: check.price,
    currency: params.currency ?? 'USD',
    note: check.note,
    imageUrl: check.imageUrl || undefined,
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
      message: 'This product drop is no longer in the session.',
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
    return { ok: false, message: 'Product drop not found.' };
  }

  if (target.status === 'available') {
    return { ok: false, message: 'Product is already available.' };
  }

  const updatedDrop: ProductDropItem = {
    ...target,
    status: 'available',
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

export function filterFeedItems(items: FeedItem[], filter: FeedFilter): FeedItem[] {
  if (filter === 'all') {
    return items;
  }
  if (filter === 'available') {
    return items.filter(
      (item): item is ProductDropItem => item.kind === 'product' && item.status === 'available'
    );
  }
  return items.filter(
    (item): item is ProductDropItem => item.kind === 'product' && item.status === 'claimed'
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
