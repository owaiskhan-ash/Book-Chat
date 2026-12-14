import test from 'node:test';
import assert from 'node:assert/strict';
import {
  addChatMessage,
  addProductDrop,
  claimProductDrop,
  createEmptyRoomState,
  createInitialRoomState,
  filterFeedItems,
  formatPrice,
  getProductCounts,
  mergeFeedItem,
  relistProductDrop,
  validateDropInput,
} from './dropEngine';

test('validateDropInput rejects empty title and invalid prices', () => {
  assert.equal(validateDropInput({ title: '   ', price: '50' }).valid, false);
  assert.equal(validateDropInput({ title: 'Bowl', price: '0' }).valid, false);
  assert.equal(validateDropInput({ title: 'Bowl', price: '-12' }).valid, false);
  assert.equal(validateDropInput({ title: 'Bowl', price: 'abc' }).valid, false);

  const valid = validateDropInput({ title: '  Tea Bowl ', price: '$68.50', note: 'Single piece' });
  assert.equal(valid.valid, true);
  if (valid.valid) {
    assert.equal(valid.title, 'Tea Bowl');
    assert.equal(valid.price, 68.5);
    assert.equal(valid.note, 'Single piece');
  }
});

test('first buyer gets the product atomically and second buyer is rejected', () => {
  const initial = createEmptyRoomState('test-session');
  const dropResult = addProductDrop(initial, {
    id: 'drop-1',
    title: 'Brushed Brass Lamp',
    price: 195,
    note: 'Opal glass diffuser',
    postedBy: 'Host',
    createdAt: 1000,
  });

  assert.equal(dropResult.ok, true);
  if (!dropResult.ok) return;

  const firstClaim = claimProductDrop(dropResult.state, {
    dropId: 'drop-1',
    buyerId: 'buyer-clara',
    buyerName: 'Clara',
    claimedAt: 1005,
    claimCode: 'AR-5510',
    noticeId: 'notice-1',
  });

  assert.equal(firstClaim.ok, true);
  if (!firstClaim.ok) return;
  assert.equal(firstClaim.drop.status, 'claimed');
  assert.equal(firstClaim.drop.claimedBy, 'Clara');
  assert.equal(firstClaim.drop.claimCode, 'AR-5510');

  const secondClaim = claimProductDrop(firstClaim.state, {
    dropId: 'drop-1',
    buyerId: 'buyer-marcus',
    buyerName: 'Marcus',
    claimedAt: 1006,
    claimCode: 'AR-9999',
    noticeId: 'notice-2',
  });

  assert.equal(secondClaim.ok, false);
  if (!secondClaim.ok) {
    assert.equal(secondClaim.code, 'ALREADY_CLAIMED');
    assert.match(secondClaim.message, /Clara/);
  }
});

test('claimProductDrop rejects empty buyer name without silently substituting', () => {
  const state = createInitialRoomState('test-session', 10000);
  const res = claimProductDrop(state, {
    dropId: 'seed-drop-2',
    buyerId: 'b-1',
    buyerName: '   ',
    claimedAt: 10001,
    claimCode: 'AR-1234',
    noticeId: 'n-1',
  });
  assert.equal(res.ok, false);
  if (!res.ok) {
    assert.equal(res.code, 'INVALID_BUYER');
  }
});

test('admin can relist a claimed product back to available', () => {
  const state = createInitialRoomState('test-session', 10000);
  const relisted = relistProductDrop(state, {
    dropId: 'seed-drop-1',
    relistedAt: 10050,
    noticeId: 'notice-relist',
  });

  assert.equal(relisted.ok, true);
  if (!relisted.ok) return;
  assert.equal(relisted.drop.status, 'available');
  assert.equal(relisted.drop.claimedBy, undefined);
  assert.equal(getProductCounts(relisted.state.items).available, 2);
});

test('mergeFeedItem is idempotent on duplicate IDs and filters work accurately', () => {
  const base = createInitialRoomState('test-session', 10000);
  const chat = addChatMessage(base, {
    id: 'msg-1',
    authorName: 'Maya',
    authorRole: 'buyer',
    authorId: 'buyer-maya',
    text: 'Is local pickup available?',
    createdAt: 10010,
  });
  assert.equal(chat.ok, true);
  if (!chat.ok) return;

  const deduped = mergeFeedItem(chat.state.items, chat.item);
  assert.equal(deduped.length, chat.state.items.length);

  assert.equal(filterFeedItems(deduped, 'available').length, 1);
  assert.equal(filterFeedItems(deduped, 'claimed').length, 1);
  assert.equal(filterFeedItems(deduped, 'all').length, deduped.length);
  assert.equal(formatPrice(74), '$74');
  assert.equal(formatPrice(74.5), '$74.50');
});
