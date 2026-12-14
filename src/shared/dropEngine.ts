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

export interface StudioSampleAsset {
  id: string;
  label: string;
  imageUrl: string;
}

export const STUDIO_SAMPLE_ASSETS: StudioSampleAsset[] = [
  {
    id: 'ceramic',
    label: 'Stoneware Carafe',
    imageUrl: '/src/assets/images/product_ceramic_vessel_1797232010658.jpg',
  },
  {
    id: 'linen',
    label: 'Linen Tote',
    imageUrl: '/src/assets/images/product_linen_tote_1797232014578.jpg',
  },
  {
    id: 'lamp',
    label: 'Brass Lamp',
    imageUrl: '/src/assets/images/product_brass_lamp_1797232011971.jpg',
  },
];

export const MAX_FEED_ITEMS = 200;

export function sanitizeDisplayName(raw: string, fallback = 'Guest'): string {
  const cleaned = raw.replace(/\s+/g, ' ').trim().slice(0, 32);
  return cleaned.length > 0 ? cleaned : fallback;
}

export function validateChatInput(
  rawText: string
): { valid: true; text: string } | { valid: false; error: string } {
  const text = rawText.trim();
  if (!text) {
    return { valid: false, error: 'Type a message before sending.' };
  }
  if (text.length > 500) {
    return { valid: false, error: 'Messages must be 500 characters or fewer.' };
  }
  return { valid: true, text };
}

export function validateDropInput(input: {
  title: string;
  price: string | number;
  note?: string;
}):
  | { valid: true; title: string; price: number; note: string }
  | { valid: false; error: string } {
  const title = input.title.replace(/\s+/g, ' ').trim();
  if (!title) {
    return { valid: false, error: 'Enter a product title.' };
  }
  if (title.length > 80) {
    return { valid: false, error: 'Product title must be 80 characters or fewer.' };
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
  const note = (input.note ?? '').trim().slice(0, 240);

  return {
    valid: true,
    title,
    price: normalizedPrice,
    note,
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

export function createInitialRoomState(
  sessionId = `sess_${Date.now()}`,
  now = Date.now()
): RoomState {
  return {
    sessionId,
    items: [
      {
        id: 'seed-chat-1',
        kind: 'chat',
        authorName: 'Host',
        authorRole: 'admin',
        authorId: 'seed-host',
        text: 'Welcome to today’s live drop. Pieces appear right here in chat—first buyer to claim takes the piece. Nothing is stored permanently.',
        createdAt: now - 1000 * 60 * 6,
      },
      {
        id: 'seed-drop-1',
        kind: 'product',
        title: 'Undyed Belgian Linen Tote',
        price: 58,
        currency: 'USD',
        note: 'Heavyweight 420gsm woven linen with reinforced handles. One available.',
        imageUrl: STUDIO_SAMPLE_ASSETS[1].imageUrl,
        postedBy: 'Host',
        createdAt: now - 1000 * 60 * 5,
        status: 'claimed',
        claimedBy: 'Elena',
        claimedById: 'seed-buyer-elena',
        claimedAt: now - 1000 * 60 * 4,
        claimCode: 'AR-2409',
      },
      {
        id: 'seed-notice-1',
        kind: 'notice',
        text: 'Elena claimed Undyed Belgian Linen Tote · Ref AR-2409',
        createdAt: now - 1000 * 60 * 4,
        relatedDropId: 'seed-drop-1',
      },
      {
        id: 'seed-drop-2',
        kind: 'product',
        title: 'Stoneware Pour-Over Carafe',
        price: 74,
        currency: 'USD',
        note: 'Wheel-thrown speckled stoneware carafe and dripper set, kiln-fired this week.',
        imageUrl: STUDIO_SAMPLE_ASSETS[0].imageUrl,
        postedBy: 'Host',
        createdAt: now - 1000 * 60 * 2,
        status: 'available',
      },
    ],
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
  });
  if (!check.valid) {
    return { ok: false, error: check.error };
  }

  const safeImageUrl =
    params.imageUrl &&
    (params.imageUrl.startsWith('/src/assets/images/') ||
      params.imageUrl.startsWith('data:image/'))
      ? params.imageUrl
      : undefined;

  const item: ProductDropItem = {
    id: params.id,
    kind: 'product',
    title: check.title,
    price: check.price,
    currency: params.currency ?? 'USD',
    note: check.note,
    imageUrl: safeImageUrl,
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
  const buyerName = params.buyerName.replace(/\s+/g, ' ').trim().slice(0, 32);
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
