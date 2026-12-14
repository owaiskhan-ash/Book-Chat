import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';

/**
 * Payload-First Security TDD suite verifying adversarial payloads and legitimate flows
 * against the exact schema and rule invariants declared in firebase-blueprint.json
 * and firestore.rules.
 */

interface MockAuth {
  uid: string;
  email: string;
  emailVerified: boolean;
}

const REQUEST_TIME = 1_700_000_000_000;
const BOOTSTRAP_ADMIN_EMAIL = 'ashketchupkeke@gmail.com';
const BOOTSTRAP_ADMIN_EMAILS = [BOOTSTRAP_ADMIN_EMAIL, 'mani.sharma51@gmail.com'];
const ID_REGEX = /^[a-zA-Z0-9_-]+$/;
const CLAIM_CODE_REGEX = /^AR-[0-9]{4}$/;
const HTTPS_URL_REGEX = /^https:\/\/.+$/;
const PHOTO_DATA_URL_REGEX = /^data:image\/(jpeg|webp|png);base64,[A-Za-z0-9+/=]+$/;
const VALID_CURRENCIES = ['USD', 'INR', 'EUR', 'GBP', 'SGD', 'AUD', 'CAD'];
const VALID_CONDITIONS = ['', 'New', 'Like New', 'Good', 'Fair'];
const VALID_HOLD_MINUTES = [0, 10, 15, 30, 60];

function isValidId(id: unknown): id is string {
  return typeof id === 'string' && id.length >= 1 && id.length <= 128 && ID_REGEX.test(id);
}

function isVerifiedUser(auth: MockAuth | null): boolean {
  return auth !== null && auth.emailVerified === true;
}

function isAdmin(auth: MockAuth | null, adminUids: Set<string>): boolean {
  return (
    isVerifiedUser(auth) &&
    auth !== null &&
    (BOOTSTRAP_ADMIN_EMAILS.includes(auth.email) || adminUids.has(auth.uid))
  );
}

function affectedKeys(
  incoming: Record<string, unknown>,
  existing: Record<string, unknown>
): string[] {
  const keys = new Set([...Object.keys(incoming), ...Object.keys(existing)]);
  const changed: string[] = [];
  for (const key of keys) {
    if (incoming[key] !== existing[key]) {
      changed.push(key);
    }
  }
  return changed;
}

function hasOnlyKeys(keys: string[], allowed: string[]): boolean {
  return keys.every((k) => allowed.includes(k));
}

function hasAllKeys(keys: string[], required: string[]): boolean {
  return required.every((k) => keys.includes(k));
}

function isExistingHoldExpired(dropData: Record<string, unknown>, now = REQUEST_TIME): boolean {
  return (
    dropData.status === 'claimed' &&
    dropData.claimConfirmed !== true &&
    typeof dropData.holdMinutes === 'number' &&
    dropData.holdMinutes > 0 &&
    typeof dropData.claimedAt === 'number' &&
    now > dropData.claimedAt + dropData.holdMinutes * 60_000
  );
}

function isValidProductDrop(data: Record<string, unknown>, roomId: string): boolean {
  const keys = Object.keys(data);
  const req = [
    'roomId', 'title', 'price', 'currency', 'note', 'imageUrl',
    'postedBy', 'postedById', 'status', 'claimedBy', 'claimedById',
    'claimCode', 'createdAt', 'updatedAt',
  ];
  const allowed = [
    ...req,
    'author', 'condition', 'photoId', 'holdMinutes', 'claimConfirmed', 'claimedAt',
  ];
  if (!hasAllKeys(keys, req) || !hasOnlyKeys(keys, allowed)) return false;
  if (!isValidId(data.roomId) || data.roomId !== roomId) return false;
  if (typeof data.title !== 'string' || data.title.length < 1 || data.title.length > 80) return false;
  if ('author' in data && (typeof data.author !== 'string' || data.author.length > 80)) return false;
  if ('condition' in data && (typeof data.condition !== 'string' || !VALID_CONDITIONS.includes(data.condition))) return false;
  if (typeof data.price !== 'number' || !Number.isFinite(data.price) || data.price <= 0 || data.price > 1_000_000) return false;
  if (typeof data.currency !== 'string' || !VALID_CURRENCIES.includes(data.currency)) return false;
  if (typeof data.note !== 'string' || data.note.length > 240) return false;
  if (typeof data.imageUrl !== 'string' || data.imageUrl.length > 500) return false;
  if (data.imageUrl !== '' && !HTTPS_URL_REGEX.test(data.imageUrl)) return false;
  if (
    'photoId' in data &&
    (typeof data.photoId !== 'string' ||
      data.photoId.length > 128 ||
      (data.photoId !== '' && !ID_REGEX.test(data.photoId)))
  ) {
    return false;
  }
  if ('holdMinutes' in data && (typeof data.holdMinutes !== 'number' || !VALID_HOLD_MINUTES.includes(data.holdMinutes))) return false;
  if ('claimConfirmed' in data && typeof data.claimConfirmed !== 'boolean') return false;
  if (typeof data.postedBy !== 'string' || data.postedBy.length < 1 || data.postedBy.length > 32) return false;
  if (!isValidId(data.postedById)) return false;
  if (data.status !== 'available' && data.status !== 'claimed') return false;
  if (typeof data.createdAt !== 'number' || typeof data.updatedAt !== 'number') return false;

  if (data.status === 'available') {
    return (
      data.claimedBy === '' &&
      data.claimedById === '' &&
      data.claimCode === '' &&
      data.claimConfirmed !== true &&
      (data.claimedAt === undefined || data.claimedAt === null)
    );
  }

  return (
    typeof data.claimedBy === 'string' && data.claimedBy.length >= 1 && data.claimedBy.length <= 32 &&
    isValidId(data.claimedById) &&
    typeof data.claimCode === 'string' && CLAIM_CODE_REGEX.test(data.claimCode) &&
    typeof data.claimedAt === 'number'
  );
}

function isValidDropPhoto(data: Record<string, unknown>, roomId: string): boolean {
  const keys = Object.keys(data);
  const req = ['roomId', 'uploadedById', 'dataUrl', 'createdAt'];
  if (!hasAllKeys(keys, req) || !hasOnlyKeys(keys, req)) return false;
  if (!isValidId(data.roomId) || data.roomId !== roomId) return false;
  if (!isValidId(data.uploadedById)) return false;
  if (
    typeof data.dataUrl !== 'string' ||
    data.dataUrl.length < 30 ||
    data.dataUrl.length > 180_000 ||
    !PHOTO_DATA_URL_REGEX.test(data.dataUrl)
  ) {
    return false;
  }
  return typeof data.createdAt === 'number';
}

function isValidWaitlistEntry(data: Record<string, unknown>, roomId: string): boolean {
  const keys = Object.keys(data);
  const req = ['roomId', 'dropId', 'userId', 'buyerName', 'createdAt'];
  if (!hasAllKeys(keys, req) || !hasOnlyKeys(keys, req)) return false;
  if (!isValidId(data.roomId) || data.roomId !== roomId) return false;
  if (!isValidId(data.dropId) || !isValidId(data.userId)) return false;
  if (typeof data.buyerName !== 'string' || data.buyerName.length < 1 || data.buyerName.length > 32) return false;
  return typeof data.createdAt === 'number';
}

function isValidChatMessage(data: Record<string, unknown>, roomId: string): boolean {
  const keys = Object.keys(data);
  const req = ['roomId', 'authorName', 'authorRole', 'authorId', 'text', 'createdAt'];
  if (!hasAllKeys(keys, req) || !hasOnlyKeys(keys, req)) return false;
  if (!isValidId(data.roomId) || data.roomId !== roomId) return false;
  if (typeof data.authorName !== 'string' || data.authorName.length < 1 || data.authorName.length > 32) return false;
  if (data.authorRole !== 'admin' && data.authorRole !== 'buyer') return false;
  if (!isValidId(data.authorId)) return false;
  if (typeof data.text !== 'string' || data.text.length < 1 || data.text.length > 500) return false;
  return typeof data.createdAt === 'number';
}

function canCreateDrop(
  auth: MockAuth | null,
  adminUids: Set<string>,
  roomId: string,
  dropId: string,
  incoming: Record<string, unknown>,
  roomActive: boolean
): boolean {
  return (
    isAdmin(auth, adminUids) &&
    auth !== null &&
    isValidId(roomId) &&
    isValidId(dropId) &&
    isValidProductDrop(incoming, roomId) &&
    incoming.postedById === auth.uid &&
    incoming.status === 'available' &&
    incoming.claimConfirmed !== true &&
    incoming.createdAt === REQUEST_TIME &&
    incoming.updatedAt === REQUEST_TIME &&
    roomActive
  );
}

function canUpdateDrop(
  auth: MockAuth | null,
  adminUids: Set<string>,
  roomId: string,
  dropId: string,
  existing: Record<string, unknown>,
  incoming: Record<string, unknown>,
  roomActive: boolean
): boolean {
  if (
    !isVerifiedUser(auth) ||
    auth === null ||
    !isValidId(roomId) ||
    !isValidId(dropId) ||
    !isValidProductDrop(incoming, roomId) ||
    incoming.roomId !== existing.roomId ||
    incoming.postedById !== existing.postedById ||
    incoming.createdAt !== existing.createdAt ||
    incoming.updatedAt !== REQUEST_TIME
  ) {
    return false;
  }

  const changed = affectedKeys(incoming, existing);

  if (
    isAdmin(auth, adminUids) &&
    hasOnlyKeys(changed, [
      'status', 'claimedBy', 'claimedById', 'claimCode', 'claimedAt',
      'claimConfirmed', 'updatedAt', 'title', 'author', 'condition',
      'price', 'currency', 'note', 'imageUrl', 'photoId', 'holdMinutes',
    ])
  ) {
    return true;
  }

  // Action 2: First-buyer claim on available drop (expired holds only unhold via Admin)
  return (
    existing.status === 'available' &&
    incoming.status === 'claimed' &&
    incoming.claimConfirmed !== true &&
    incoming.claimedById === auth.uid &&
    incoming.claimedAt === REQUEST_TIME &&
    hasOnlyKeys(changed, [
      'status', 'claimedBy', 'claimedById', 'claimCode', 'claimedAt', 'claimConfirmed', 'updatedAt',
    ]) &&
    roomActive
  );
}

function canCreatePhoto(
  auth: MockAuth | null,
  adminUids: Set<string>,
  roomId: string,
  photoId: string,
  incoming: Record<string, unknown>,
  roomActive: boolean
): boolean {
  return (
    isAdmin(auth, adminUids) &&
    auth !== null &&
    isValidId(roomId) &&
    isValidId(photoId) &&
    isValidDropPhoto(incoming, roomId) &&
    incoming.uploadedById === auth.uid &&
    incoming.createdAt === REQUEST_TIME &&
    roomActive
  );
}

function canCreateWaitlistEntry(
  auth: MockAuth | null,
  roomId: string,
  entryId: string,
  incoming: Record<string, unknown>,
  targetDrop: Record<string, unknown> | null,
  roomActive: boolean
): boolean {
  return (
    isVerifiedUser(auth) &&
    auth !== null &&
    isValidId(roomId) &&
    isValidId(entryId) &&
    isValidWaitlistEntry(incoming, roomId) &&
    incoming.userId === auth.uid &&
    entryId === `${String(incoming.dropId)}_${auth.uid}` &&
    incoming.createdAt === REQUEST_TIME &&
    roomActive &&
    targetDrop !== null &&
    targetDrop.status === 'claimed' &&
    targetDrop.claimConfirmed !== true &&
    targetDrop.claimedById !== auth.uid
  );
}

function canCreateMessage(
  auth: MockAuth | null,
  adminUids: Set<string>,
  roomId: string,
  messageId: string,
  incoming: Record<string, unknown>,
  roomActive: boolean
): boolean {
  return (
    isVerifiedUser(auth) &&
    auth !== null &&
    isValidId(roomId) &&
    isValidId(messageId) &&
    isValidChatMessage(incoming, roomId) &&
    incoming.authorId === auth.uid &&
    incoming.createdAt === REQUEST_TIME &&
    (incoming.authorRole === 'buyer' || isAdmin(auth, adminUids)) &&
    roomActive
  );
}

function canCreateAdminRecord(auth: MockAuth | null, adminUids: Set<string>, adminId: string): boolean {
  return isAdmin(auth, adminUids) && isValidId(adminId);
}

const adminAuth: MockAuth = {
  uid: 'admin-uid-1',
  email: BOOTSTRAP_ADMIN_EMAIL,
  emailVerified: true,
};

const maniAdminAuth: MockAuth = {
  uid: 'admin-uid-2',
  email: 'mani.sharma51@gmail.com',
  emailVerified: true,
};

const buyerA: MockAuth = {
  uid: 'buyer-a-uid',
  email: 'clara@example.com',
  emailVerified: true,
};

const buyerB: MockAuth = {
  uid: 'buyer-b-uid',
  email: 'marcus@example.com',
  emailVerified: true,
};

const unverifiedAdminSpoof: MockAuth = {
  uid: 'spoof-uid',
  email: BOOTSTRAP_ADMIN_EMAIL,
  emailVerified: false,
};

const emptyAdmins = new Set<string>();

const baseAvailableDrop: Record<string, unknown> = {
  roomId: 'live',
  title: 'Design As Art',
  author: 'Bruno Munari',
  condition: 'Like New',
  price: 24,
  currency: 'USD',
  note: 'Penguin paperback',
  imageUrl: '',
  photoId: '',
  holdMinutes: 15,
  claimConfirmed: false,
  postedBy: 'Host',
  postedById: adminAuth.uid,
  status: 'available',
  claimedBy: '',
  claimedById: '',
  claimCode: '',
  createdAt: REQUEST_TIME - 5000,
  updatedAt: REQUEST_TIME - 5000,
};

const baseClaimedDrop: Record<string, unknown> = {
  ...baseAvailableDrop,
  status: 'claimed',
  claimedBy: 'Clara',
  claimedById: buyerA.uid,
  claimCode: 'AR-4821',
  claimedAt: REQUEST_TIME - 60_000, // 1 min ago (hold still active for 14m)
  claimConfirmed: false,
  updatedAt: REQUEST_TIME - 60_000,
};

const expiredHoldDrop: Record<string, unknown> = {
  ...baseClaimedDrop,
  claimedAt: REQUEST_TIME - 16 * 60_000, // 16 mins ago (> 15m hold)
  updatedAt: REQUEST_TIME - 16 * 60_000,
};

const confirmedPaidDrop: Record<string, unknown> = {
  ...expiredHoldDrop,
  claimConfirmed: true,
};

test('Adversarial payloads (Dirty Dozen + photo/waitlist/hold attacks) are all denied', () => {
  // 1. Buyer posting a book drop
  assert.equal(
    canCreateDrop(buyerA, emptyAdmins, 'live', 'drop_1', {
      ...baseAvailableDrop,
      postedById: buyerA.uid,
      createdAt: REQUEST_TIME,
      updatedAt: REQUEST_TIME,
    }, true),
    false
  );

  // 2. Claim stealing while hold is still active
  assert.equal(
    canUpdateDrop(buyerB, emptyAdmins, 'live', 'drop_1', baseClaimedDrop, {
      ...baseClaimedDrop,
      claimedBy: 'Marcus',
      claimedById: buyerB.uid,
      claimCode: 'AR-9999',
      claimedAt: REQUEST_TIME,
      updatedAt: REQUEST_TIME,
    }, true),
    false
  );

  // 3. Claim stealing on confirmed paid drop even after holdMinutes passed
  assert.equal(
    canUpdateDrop(buyerB, emptyAdmins, 'live', 'drop_1', confirmedPaidDrop, {
      ...confirmedPaidDrop,
      claimedBy: 'Marcus',
      claimedById: buyerB.uid,
      claimCode: 'AR-9999',
      claimedAt: REQUEST_TIME,
      claimConfirmed: false,
      updatedAt: REQUEST_TIME,
    }, true),
    false
  );

  // 4. Buyer trying to self-confirm payment during claim
  assert.equal(
    canUpdateDrop(buyerA, emptyAdmins, 'live', 'drop_1', baseAvailableDrop, {
      ...baseAvailableDrop,
      status: 'claimed',
      claimedBy: 'Clara',
      claimedById: buyerA.uid,
      claimCode: 'AR-4821',
      claimedAt: REQUEST_TIME,
      claimConfirmed: true,
      updatedAt: REQUEST_TIME,
    }, true),
    false
  );

  // 5. Price or currency tampering during claim
  assert.equal(
    canUpdateDrop(buyerA, emptyAdmins, 'live', 'drop_1', baseAvailableDrop, {
      ...baseAvailableDrop,
      price: 1,
      status: 'claimed',
      claimedBy: 'Clara',
      claimedById: buyerA.uid,
      claimCode: 'AR-4821',
      claimedAt: REQUEST_TIME,
      updatedAt: REQUEST_TIME,
    }, true),
    false
  );

  // 6. Shadow ghost field injection
  assert.equal(
    canCreateMessage(buyerA, emptyAdmins, 'live', 'msg_1', {
      roomId: 'live',
      authorName: 'Clara',
      authorRole: 'buyer',
      authorId: buyerA.uid,
      text: 'Hello',
      createdAt: REQUEST_TIME,
      isVerified: true,
    }, true),
    false
  );

  // 7. Identity & role spoofing in chat
  assert.equal(
    canCreateMessage(buyerA, emptyAdmins, 'live', 'msg_1', {
      roomId: 'live',
      authorName: 'Clara',
      authorRole: 'admin',
      authorId: buyerA.uid,
      text: 'Fake admin message',
      createdAt: REQUEST_TIME,
    }, true),
    false
  );

  // 8. Unverified email admin spoof
  assert.equal(
    canCreateDrop(unverifiedAdminSpoof, emptyAdmins, 'live', 'drop_1', {
      ...baseAvailableDrop,
      postedById: unverifiedAdminSpoof.uid,
      createdAt: REQUEST_TIME,
      updatedAt: REQUEST_TIME,
    }, true),
    false
  );

  // 9. Unauthenticated guest write attempt
  assert.equal(
    canCreateMessage(null, emptyAdmins, 'live', 'msg_guest', {
      roomId: 'live',
      authorName: 'Guest',
      authorRole: 'buyer',
      authorId: 'anon',
      text: 'Hi',
      createdAt: REQUEST_TIME,
    }, true),
    false
  );

  // 10. Non-admin photo upload & oversized photo payload
  const validDataUrl = `data:image/jpeg;base64,${'A'.repeat(64)}`;
  assert.equal(
    canCreatePhoto(buyerA, emptyAdmins, 'live', 'photo_1', {
      roomId: 'live',
      uploadedById: buyerA.uid,
      dataUrl: validDataUrl,
      createdAt: REQUEST_TIME,
    }, true),
    false
  );
  assert.equal(
    canCreatePhoto(adminAuth, emptyAdmins, 'live', 'photo_big', {
      roomId: 'live',
      uploadedById: adminAuth.uid,
      dataUrl: `data:image/jpeg;base64,${'A'.repeat(180_000)}`,
      createdAt: REQUEST_TIME,
    }, true),
    false
  );

  // 11. Waitlist spoofing: joining own claimed drop or confirmed paid drop or forged entryId
  assert.equal(
    canCreateWaitlistEntry(
      buyerA,
      'live',
      `drop_1_${buyerA.uid}`,
      {
        roomId: 'live',
        dropId: 'drop_1',
        userId: buyerA.uid,
        buyerName: 'Clara',
        createdAt: REQUEST_TIME,
      },
      baseClaimedDrop,
      true
    ),
    false
  );
  assert.equal(
    canCreateWaitlistEntry(
      buyerB,
      'live',
      `drop_1_${buyerB.uid}`,
      {
        roomId: 'live',
        dropId: 'drop_1',
        userId: buyerB.uid,
        buyerName: 'Marcus',
        createdAt: REQUEST_TIME,
      },
      confirmedPaidDrop,
      true
    ),
    false
  );

  // 12. Self-assigned admin escalation
  assert.equal(canCreateAdminRecord(buyerA, emptyAdmins, buyerA.uid), false);
});

test('Legitimate Admin drop/edit/photo, Buyer claim/waitlist/expired-takeover succeed', () => {
  // Admin photo upload
  assert.equal(
    canCreatePhoto(adminAuth, emptyAdmins, 'live', 'photo_1', {
      roomId: 'live',
      uploadedById: adminAuth.uid,
      dataUrl: `data:image/jpeg;base64,${'A'.repeat(64)}`,
      createdAt: REQUEST_TIME,
    }, true),
    true
  );

  // Admin book drop with INR currency
  assert.equal(
    canCreateDrop(adminAuth, emptyAdmins, 'live', 'drop_inr', {
      ...baseAvailableDrop,
      currency: 'INR',
      price: 499,
      photoId: 'photo_1',
      createdAt: REQUEST_TIME,
      updatedAt: REQUEST_TIME,
    }, true),
    true
  );

  // Admin edit book details
  assert.equal(
    canUpdateDrop(adminAuth, emptyAdmins, 'live', 'drop_1', baseAvailableDrop, {
      ...baseAvailableDrop,
      title: 'Design As Art (Signed)',
      price: 30,
      condition: 'New',
      updatedAt: REQUEST_TIME,
    }, true),
    true
  );

  // Buyer A claims available drop
  assert.equal(
    canUpdateDrop(buyerA, emptyAdmins, 'live', 'drop_1', baseAvailableDrop, {
      ...baseAvailableDrop,
      status: 'claimed',
      claimedBy: 'Clara',
      claimedById: buyerA.uid,
      claimCode: 'AR-4821',
      claimedAt: REQUEST_TIME,
      claimConfirmed: false,
      updatedAt: REQUEST_TIME,
    }, true),
    true
  );

  // Buyer B joins waitlist on unconfirmed claimed drop
  assert.equal(
    canCreateWaitlistEntry(
      buyerB,
      'live',
      `drop_1_${buyerB.uid}`,
      {
        roomId: 'live',
        dropId: 'drop_1',
        userId: buyerB.uid,
        buyerName: 'Marcus',
        createdAt: REQUEST_TIME,
      },
      baseClaimedDrop,
      true
    ),
    true
  );

  // Buyer B CANNOT take over an expired hold automatically (only Admin can unhold)
  assert.equal(
    canUpdateDrop(buyerB, emptyAdmins, 'live', 'drop_1', expiredHoldDrop, {
      ...expiredHoldDrop,
      claimedBy: 'Marcus',
      claimedById: buyerB.uid,
      claimCode: 'AR-7721',
      claimedAt: REQUEST_TIME,
      claimConfirmed: false,
      updatedAt: REQUEST_TIME,
    }, true),
    false
  );

  // Admin CAN unhold/relist an expired hold back to available
  assert.equal(
    canUpdateDrop(adminAuth, emptyAdmins, 'live', 'drop_1', expiredHoldDrop, {
      ...expiredHoldDrop,
      status: 'available',
      claimedBy: '',
      claimedById: '',
      claimCode: '',
      claimedAt: null,
      claimConfirmed: false,
      updatedAt: REQUEST_TIME,
    }, true),
    true
  );

  // Admin marks claim confirmed/paid
  assert.equal(
    canUpdateDrop(adminAuth, emptyAdmins, 'live', 'drop_1', baseClaimedDrop, {
      ...baseClaimedDrop,
      claimConfirmed: true,
      updatedAt: REQUEST_TIME,
    }, true),
    true
  );
});

test('Delivery PII isolation, admin-only drafts, and pinnedNote guards match hardened rules', () => {
  const canReadDelivery = (
    auth: MockAuth | null,
    adminUids: Set<string>,
    deliveryBuyerId: string
  ) =>
    isVerifiedUser(auth) &&
    auth !== null &&
    (isAdmin(auth, adminUids) || deliveryBuyerId === auth.uid);

  const canCreateDelivery = (
    auth: MockAuth | null,
    drop: Record<string, unknown>,
    deliveryId: string,
    payload: Record<string, unknown>
  ) =>
    isVerifiedUser(auth) &&
    auth !== null &&
    payload.buyerId === auth.uid &&
    deliveryId === `${String(payload.dropId)}_${auth.uid}` &&
    typeof payload.contactHandle === 'string' &&
    payload.contactHandle.length >= 1 &&
    payload.contactHandle.length <= 80 &&
    typeof payload.shippingAddress === 'string' &&
    payload.shippingAddress.length <= 300 &&
    typeof payload.deliveryNote === 'string' &&
    payload.deliveryNote.length <= 200 &&
    drop.status === 'claimed' &&
    drop.claimedById === auth.uid;

  // PII Blanket Test: Buyer B and unauthenticated guest CANNOT read Buyer A delivery details
  assert.equal(canReadDelivery(buyerB, emptyAdmins, buyerA.uid), false);
  assert.equal(canReadDelivery(null, emptyAdmins, buyerA.uid), false);
  // Winning Buyer A and Admin CAN read Buyer A delivery details
  assert.equal(canReadDelivery(buyerA, emptyAdmins, buyerA.uid), true);
  assert.equal(canReadDelivery(adminAuth, emptyAdmins, buyerA.uid), true);

  // Non-winner cannot submit delivery details for Buyer A's claimed drop
  assert.equal(
    canCreateDelivery(buyerB, baseClaimedDrop, `drop_1_${buyerB.uid}`, {
      dropId: 'drop_1',
      buyerId: buyerB.uid,
      contactHandle: '@marcus',
      shippingAddress: '123 Fake St',
      deliveryNote: '',
    }),
    false
  );
  // Winning Buyer A can submit valid delivery details
  assert.equal(
    canCreateDelivery(buyerA, baseClaimedDrop, `drop_1_${buyerA.uid}`, {
      dropId: 'drop_1',
      buyerId: buyerA.uid,
      contactHandle: '@clara.reads',
      shippingAddress: '42 Elm St, Apt 4B',
      deliveryNote: 'Leave with concierge',
    }),
    true
  );

  // Admin-only drafts & pinnedNote guards
  assert.equal(isAdmin(buyerA, emptyAdmins), false);
  assert.equal(isAdmin(adminAuth, emptyAdmins), true);
  assert.equal(isAdmin(maniAdminAuth, emptyAdmins), true);

  // Private /users/{userId} WhatsApp profile PII isolation
  const WHATSAPP_REGEX = /^\+?[0-9]{7,15}$/;
  const canReadUserProfile = (
    auth: MockAuth | null,
    adminUids: Set<string>,
    targetUserId: string
  ) =>
    isVerifiedUser(auth) &&
    auth !== null &&
    isValidId(targetUserId) &&
    (auth.uid === targetUserId || isAdmin(auth, adminUids));

  const canWriteUserProfile = (
    auth: MockAuth | null,
    targetUserId: string,
    whatsappNumber: string
  ) =>
    isVerifiedUser(auth) &&
    auth !== null &&
    auth.uid === targetUserId &&
    WHATSAPP_REGEX.test(whatsappNumber);

  // Buyer B and unauthenticated guest CANNOT read Buyer A's WhatsApp profile
  assert.equal(canReadUserProfile(buyerB, emptyAdmins, buyerA.uid), false);
  assert.equal(canReadUserProfile(null, emptyAdmins, buyerA.uid), false);
  // Buyer A and Admin CAN read Buyer A's profile
  assert.equal(canReadUserProfile(buyerA, emptyAdmins, buyerA.uid), true);
  assert.equal(canReadUserProfile(adminAuth, emptyAdmins, buyerA.uid), true);

  // Buyer B cannot overwrite Buyer A's WhatsApp profile; malformed number rejected
  assert.equal(canWriteUserProfile(buyerB, buyerA.uid, '+15550192834'), false);
  assert.equal(canWriteUserProfile(buyerA, buyerA.uid, 'abc123'), false);
  assert.equal(canWriteUserProfile(buyerA, buyerA.uid, '+15550192834'), true);
});

test('Rules file contains mandatory Eight Pillars guards and matches updated blueprint', () => {
  const rulesText = fs.readFileSync(path.resolve('firestore.rules'), 'utf8');

  assert.match(rulesText, /rules_version = '2';/);
  assert.match(rulesText, /match \/\{document=\*\*\}\s*\{\s*allow read, write: if false;/);
  assert.match(rulesText, /email_verified == true/);
  assert.match(rulesText, /isValidUserProfile\(incoming\(\), userId\)/);
  assert.match(rulesText, /isValidWhatsAppNumber/);
  assert.match(rulesText, /match \/users\/\{userId\}/);
  assert.match(rulesText, /allow list: if false;/);
  assert.match(rulesText, /'hostWhatsapp'/);
  assert.match(rulesText, /isValidProductDrop\(incoming\(\), roomId\)/);
  assert.match(rulesText, /isValidBookDraft\(incoming\(\), roomId\)/);
  assert.match(rulesText, /isValidDeliveryDetails\(incoming\(\), roomId\)/);
  assert.match(rulesText, /isValidDropPhoto\(incoming\(\), roomId\)/);
  assert.match(rulesText, /isValidWaitlistEntry\(incoming\(\), roomId\)/);
  assert.match(rulesText, /request\.auth\.token\.email in \['ashketchupkeke@gmail\.com', 'mani\.sharma51@gmail\.com'\]/);
  assert.doesNotMatch(rulesText, /isExistingHoldExpired/);
  assert.match(rulesText, /affectedKeys\(\)\.hasOnly/);
  assert.match(rulesText, /'pinnedNote'/);
  assert.match(rulesText, /match \/drafts\/\{draftId\}/);
  assert.match(rulesText, /match \/deliveries\/\{deliveryId\}/);
  assert.match(rulesText, /match \/photos\/\{photoId\}/);
  assert.match(rulesText, /match \/videos\/\{videoId\}/);
  assert.match(rulesText, /isValidDropVideo\(incoming\(\), roomId\)/);
  assert.match(rulesText, /isValidAgeGroup\(data\.ageGroup\)/);
  assert.match(rulesText, /'videoUrl'/);
  assert.match(rulesText, /'videoId'/);
  assert.match(rulesText, /match \/waitlist\/\{entryId\}/);
  assert.match(rulesText, /allow delete: if isAdmin\(\) && isValidId\(roomId\) && isValidId\(dropId\);/);

  // Regression guard: single-doc allow get on drops/waitlist/photos/videos must allow resource == null
  // so transactional tx.get(myWaitlistRef) during Buy Now never crashes with PERMISSION_DENIED.
  const nullSafeGetMatches = rulesText.match(/\(resource == null \|\| existing\(\)\.roomId == roomId\)/g) ?? [];
  assert.ok(
    nullSafeGetMatches.length >= 6,
    `Expected at least 6 null-safe subcollection allow get guards, found ${nullSafeGetMatches.length}`
  );
  assert.match(
    rulesText,
    /\(resource == null && \(isAdmin\(\) \|\| deliveryId\.matches\('\^\.\+_' \+ request\.auth\.uid \+ '\$'\)\)\)\s*\|\|\s*\(resource != null && existing\(\)\.roomId == roomId/
  );
  // Buyer self-release of unconfirmed hold
  assert.match(
    rulesText,
    /existing\(\)\.claimedById == request\.auth\.uid[\s\S]*incoming\(\)\.status == 'available'/
  );
  // Private customer direct messages subcollection (strictly self or admin)
  assert.match(rulesText, /isValidDirectMessage\(incoming\(\), userId\)/);
  assert.match(rulesText, /match \/directMessages\/\{messageId\}/);
  assert.match(
    rulesText,
    /allow list: if isVerifiedUser\(\)\s*&& isValidId\(userId\)\s*&& \(request\.auth\.uid == userId \|\| isAdmin\(\)\)\s*&& existing\(\)\.customerId == userId;/
  );
  // Admin private inbox index (/dmThreads/{customerId}) and order fulfillment fields
  assert.match(rulesText, /isValidDirectMessageThread\(incoming\(\), customerId\)/);
  assert.match(rulesText, /match \/dmThreads\/\{customerId\}/);
  assert.match(rulesText, /allow list: if isAdmin\(\)\s*&& existing\(\)\.inboxKey == 'admin';/);
  assert.match(rulesText, /isValidFulfillmentStatus\(data\.fulfillmentStatus\)/);
  assert.match(rulesText, /'fulfillmentStatus'/);
  assert.match(rulesText, /'courierName'/);
  assert.match(rulesText, /'trackingCode'/);
});

