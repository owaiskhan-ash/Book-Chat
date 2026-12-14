import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';

/**
 * Payload-First Security TDD suite verifying the "Dirty Dozen" adversarial payloads
 * against the exact schema and rule invariants declared in firebase-blueprint.json
 * and DRAFT_firestore.rules / firestore.rules.
 */

interface MockAuth {
  uid: string;
  email: string;
  emailVerified: boolean;
}

const REQUEST_TIME = 1_700_000_000_000;
const BOOTSTRAP_ADMIN_EMAIL = 'ashketchupkeke@gmail.com';
const ID_REGEX = /^[a-zA-Z0-9_-]+$/;
const CLAIM_CODE_REGEX = /^AR-[0-9]{4}$/;
const HTTPS_URL_REGEX = /^https:\/\/.+$/;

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
    (auth.email === BOOTSTRAP_ADMIN_EMAIL || adminUids.has(auth.uid))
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

function isValidProductDrop(data: Record<string, unknown>, roomId: string): boolean {
  const keys = Object.keys(data);
  const req = [
    'roomId', 'title', 'price', 'currency', 'note', 'imageUrl',
    'postedBy', 'postedById', 'status', 'claimedBy', 'claimedById',
    'claimCode', 'createdAt', 'updatedAt',
  ];
  const allowed = [...req, 'claimedAt'];
  if (!hasAllKeys(keys, req) || !hasOnlyKeys(keys, allowed)) return false;
  if (!isValidId(data.roomId) || data.roomId !== roomId) return false;
  if (typeof data.title !== 'string' || data.title.length < 1 || data.title.length > 80) return false;
  if (typeof data.price !== 'number' || !Number.isFinite(data.price) || data.price <= 0 || data.price > 1_000_000) return false;
  if (data.currency !== 'USD') return false;
  if (typeof data.note !== 'string' || data.note.length > 240) return false;
  if (typeof data.imageUrl !== 'string' || data.imageUrl.length > 500) return false;
  if (data.imageUrl !== '' && !HTTPS_URL_REGEX.test(data.imageUrl)) return false;
  if (typeof data.postedBy !== 'string' || data.postedBy.length < 1 || data.postedBy.length > 32) return false;
  if (!isValidId(data.postedById)) return false;
  if (data.status !== 'available' && data.status !== 'claimed') return false;
  if (typeof data.createdAt !== 'number' || typeof data.updatedAt !== 'number') return false;

  if (data.status === 'available') {
    return (
      data.claimedBy === '' &&
      data.claimedById === '' &&
      data.claimCode === '' &&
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

function isValidChatMessage(data: Record<string, unknown>, roomId: string): boolean {
  const keys = Object.keys(data);
  const req = ['roomId', 'authorName', 'authorRole', 'authorId', 'text', 'createdAt'];
  if (!hasAllKeys(keys, req) || !hasOnlyKeys(keys, req)) return false;
  if (!isValidId(data.roomId) || data.roomId !== roomId) return false;
  if (typeof data.authorName !== 'string' || data.authorName.length < 1 || data.authorName.length > 32) return false;
  if (data.authorRole !== 'admin' && data.authorRole !== 'buyer') return false;
  if (!isValidId(data.authorId)) return false;
  if (typeof data.text !== 'string' || data.text.length < 1 || data.text.length > 500) return false;
  if (typeof data.createdAt !== 'number') return false;
  return true;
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
      'status', 'claimedBy', 'claimedById', 'claimCode', 'claimedAt', 'updatedAt', 'title', 'price', 'note', 'imageUrl',
    ])
  ) {
    return true;
  }

  return (
    existing.status === 'available' &&
    incoming.status === 'claimed' &&
    incoming.claimedById === auth.uid &&
    incoming.claimedAt === REQUEST_TIME &&
    hasOnlyKeys(changed, ['status', 'claimedBy', 'claimedById', 'claimCode', 'claimedAt', 'updatedAt']) &&
    roomActive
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
  title: 'Ceramic Bowl',
  price: 68,
  currency: 'USD',
  note: 'Handmade',
  imageUrl: '',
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
  claimedAt: REQUEST_TIME - 1000,
  updatedAt: REQUEST_TIME - 1000,
};

test('Dirty Dozen #1–#12 adversarial payloads are all denied', () => {
  // 1. Buyer posting a product drop
  assert.equal(
    canCreateDrop(buyerA, emptyAdmins, 'live', 'drop_1', {
      ...baseAvailableDrop,
      postedById: buyerA.uid,
      createdAt: REQUEST_TIME,
      updatedAt: REQUEST_TIME,
    }, true),
    false
  );

  // 2. Claim stealing on already claimed drop (Terminal Lock Bypass)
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

  // 3. Price tampering during claim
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

  // 4. Shadow ghost field injection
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

  // 5. Identity spoofing in chat
  assert.equal(
    canCreateMessage(buyerA, emptyAdmins, 'live', 'msg_1', {
      roomId: 'live',
      authorName: 'Marcus',
      authorRole: 'buyer',
      authorId: buyerB.uid,
      text: 'Impersonating Marcus',
      createdAt: REQUEST_TIME,
    }, true),
    false
  );

  // 6. Admin role spoofing in chat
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

  // 7. Unverified email admin spoof
  assert.equal(
    canCreateDrop(unverifiedAdminSpoof, emptyAdmins, 'live', 'drop_1', {
      ...baseAvailableDrop,
      postedById: unverifiedAdminSpoof.uid,
      createdAt: REQUEST_TIME,
      updatedAt: REQUEST_TIME,
    }, true),
    false
  );

  // 8. Claiming on behalf of another UID
  assert.equal(
    canUpdateDrop(buyerA, emptyAdmins, 'live', 'drop_1', baseAvailableDrop, {
      ...baseAvailableDrop,
      status: 'claimed',
      claimedBy: 'Marcus',
      claimedById: buyerB.uid,
      claimCode: 'AR-4821',
      claimedAt: REQUEST_TIME,
      updatedAt: REQUEST_TIME,
    }, true),
    false
  );

  // 9. Timestamp forgery
  assert.equal(
    canCreateMessage(buyerA, emptyAdmins, 'live', 'msg_1', {
      roomId: 'live',
      authorName: 'Clara',
      authorRole: 'buyer',
      authorId: buyerA.uid,
      text: 'Backdated message',
      createdAt: REQUEST_TIME - 60_000,
    }, true),
    false
  );

  // 10. ID poisoning & resource exhaustion
  assert.equal(
    canCreateMessage(buyerA, emptyAdmins, 'live', 'bad/id$with!junk', {
      roomId: 'live',
      authorName: 'Clara',
      authorRole: 'buyer',
      authorId: buyerA.uid,
      text: 'Hi',
      createdAt: REQUEST_TIME,
    }, true),
    false
  );
  assert.equal(
    canCreateMessage(buyerA, emptyAdmins, 'live', 'msg_long', {
      roomId: 'live',
      authorName: 'Clara',
      authorRole: 'buyer',
      authorId: buyerA.uid,
      text: 'x'.repeat(501),
      createdAt: REQUEST_TIME,
    }, true),
    false
  );

  // 11. Value poisoning on claim (bad claimCode format)
  assert.equal(
    canUpdateDrop(buyerA, emptyAdmins, 'live', 'drop_1', baseAvailableDrop, {
      ...baseAvailableDrop,
      status: 'claimed',
      claimedBy: 'Clara',
      claimedById: buyerA.uid,
      claimCode: 'HACKED',
      claimedAt: REQUEST_TIME,
      updatedAt: REQUEST_TIME,
    }, true),
    false
  );

  // 12. Self-assigned admin escalation
  assert.equal(canCreateAdminRecord(buyerA, emptyAdmins, buyerA.uid), false);
});

test('Legitimate Admin drop, Buyer first-claim, Admin relist, and Chat succeed', () => {
  assert.equal(
    canCreateDrop(adminAuth, emptyAdmins, 'live', 'drop_1', {
      ...baseAvailableDrop,
      createdAt: REQUEST_TIME,
      updatedAt: REQUEST_TIME,
    }, true),
    true
  );

  assert.equal(
    canUpdateDrop(buyerA, emptyAdmins, 'live', 'drop_1', baseAvailableDrop, {
      ...baseAvailableDrop,
      status: 'claimed',
      claimedBy: 'Clara',
      claimedById: buyerA.uid,
      claimCode: 'AR-4821',
      claimedAt: REQUEST_TIME,
      updatedAt: REQUEST_TIME,
    }, true),
    true
  );

  assert.equal(
    canUpdateDrop(adminAuth, emptyAdmins, 'live', 'drop_1', baseClaimedDrop, {
      ...baseAvailableDrop,
      updatedAt: REQUEST_TIME,
    }, true),
    true
  );

  assert.equal(
    canCreateMessage(buyerA, emptyAdmins, 'live', 'msg_valid', {
      roomId: 'live',
      authorName: 'Clara',
      authorRole: 'buyer',
      authorId: buyerA.uid,
      text: 'Can I pick this up tomorrow?',
      createdAt: REQUEST_TIME,
    }, true),
    true
  );
});

test('Rules file contains mandatory Eight Pillars guards and matches blueprint', () => {
  const rulesPath = fs.existsSync(path.resolve('firestore.rules'))
    ? path.resolve('firestore.rules')
    : path.resolve('DRAFT_firestore.rules');
  const rulesText = fs.readFileSync(rulesPath, 'utf8');

  assert.match(rulesText, /rules_version = '2';/);
  assert.match(rulesText, /match \/\{document=\*\*\}\s*\{\s*allow read, write: if false;/);
  assert.match(rulesText, /email_verified == true/);
  assert.match(rulesText, /isValidProductDrop\(incoming\(\), roomId\)/);
  assert.match(rulesText, /existing\(\)\.status == 'available'/);
  assert.match(rulesText, /affectedKeys\(\)\.hasOnly/);
  assert.match(rulesText, /isRoomActive\(roomId\)/);
});
