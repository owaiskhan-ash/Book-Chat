import test from 'node:test';
import assert from 'node:assert/strict';
import {
  addChatMessage,
  addProductDrop,
  claimProductDrop,
  createEmptyRoomState,
  filterFeedItems,
  formatPrice,
  getProductCounts,
  mergeFeedItem,
  mergeLiveFeed,
  relistProductDrop,
  validateDropInput,
} from './dropEngine';

test('validateDropInput enforces blueprint bounds including HTTPS photo URLs', () => {
  assert.equal(validateDropInput({ title: '   ', price: '50' }).valid, false);
  assert.equal(validateDropInput({ title: 'Bowl', price: '0' }).valid, false);
  assert.equal(validateDropInput({ title: 'Bowl', price: '-12' }).valid, false);
  assert.equal(validateDropInput({ title: 'Bowl', price: 'abc' }).valid, false);
  assert.equal(
    validateDropInput({ title: 'Bowl', price: '50', imageUrl: 'http://insecure.example/a.jpg' }).valid,
    false
  );
  assert.equal(
    validateDropInput({ title: 'Bowl', price: '50', imageUrl: 'data:image/jpeg;base64,abc' }).valid,
    false
  );

  const valid = validateDropInput({
    title: '  Tea Bowl ',
    price: '$68.50',
    note: 'Single piece',
    imageUrl: 'https://example.com/tea-bowl.jpg',
  });
  assert.equal(valid.valid, true);
  if (valid.valid) {
    assert.equal(valid.title, 'Tea Bowl');
    assert.equal(valid.price, 68.5);
    assert.equal(valid.note, 'Single piece');
    assert.equal(valid.imageUrl, 'https://example.com/tea-bowl.jpg');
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
  const base = createEmptyRoomState('test-session');
  const added = addProductDrop(base, {
    id: 'drop-2',
    title: 'Ceramic Vase',
    price: 45,
    postedBy: 'Host',
    createdAt: 10000,
  });
  assert.equal(added.ok, true);
  if (!added.ok) return;

  const res = claimProductDrop(added.state, {
    dropId: 'drop-2',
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
  const base = createEmptyRoomState('test-session');
  const added = addProductDrop(base, {
    id: 'drop-relist',
    title: 'Linen Scarf',
    price: 40,
    postedBy: 'Host',
    createdAt: 10000,
  });
  assert.equal(added.ok, true);
  if (!added.ok) return;

  const claimed = claimProductDrop(added.state, {
    dropId: 'drop-relist',
    buyerId: 'b-1',
    buyerName: 'Elena',
    claimedAt: 10010,
    claimCode: 'AR-2020',
    noticeId: 'n-claim',
  });
  assert.equal(claimed.ok, true);
  if (!claimed.ok) return;

  const relisted = relistProductDrop(claimed.state, {
    dropId: 'drop-relist',
    relistedAt: 10050,
    noticeId: 'notice-relist',
  });

  assert.equal(relisted.ok, true);
  if (!relisted.ok) return;
  assert.equal(relisted.drop.status, 'available');
  assert.equal(relisted.drop.claimedBy, undefined);
  assert.equal(getProductCounts(relisted.state.items).available, 1);
});

test('mergeLiveFeed sorts drops, messages, and claim notices chronologically', () => {
  const feed = mergeLiveFeed(
    [
      {
        id: 'drop-1',
        kind: 'product',
        title: 'Lamp',
        price: 120,
        currency: 'USD',
        note: '',
        postedBy: 'Host',
        createdAt: 200,
        status: 'claimed',
        claimedBy: 'Clara',
        claimedById: 'uid-1',
        claimedAt: 400,
        claimCode: 'AR-1234',
      },
    ],
    [
      {
        id: 'msg-1',
        kind: 'chat',
        authorName: 'Host',
        authorRole: 'admin',
        authorId: 'uid-admin',
        text: 'Starting now',
        createdAt: 100,
      },
      {
        id: 'msg-2',
        kind: 'chat',
        authorName: 'Clara',
        authorRole: 'buyer',
        authorId: 'uid-1',
        text: 'Got it!',
        createdAt: 500,
      },
    ]
  );

  assert.equal(feed.length, 4);
  assert.equal(feed[0].id, 'msg-1');
  assert.equal(feed[1].id, 'drop-1');
  assert.equal(feed[2].kind, 'notice');
  assert.equal(feed[3].id, 'msg-2');
});

test('mergeFeedItem is idempotent on duplicate IDs and filters work accurately', () => {
  const base = createEmptyRoomState('test-session');
  const dropA = addProductDrop(base, {
    id: 'drop-a',
    title: 'Item A',
    price: 50,
    postedBy: 'Host',
    createdAt: 10000,
  });
  assert.equal(dropA.ok, true);
  if (!dropA.ok) return;

  const dropB = addProductDrop(dropA.state, {
    id: 'drop-b',
    title: 'Item B',
    price: 75,
    postedBy: 'Host',
    createdAt: 10001,
  });
  assert.equal(dropB.ok, true);
  if (!dropB.ok) return;

  const claimedB = claimProductDrop(dropB.state, {
    dropId: 'drop-b',
    buyerId: 'buyer-1',
    buyerName: 'Noah',
    claimedAt: 10002,
    claimCode: 'AR-1111',
    noticeId: 'notice-b',
  });
  assert.equal(claimedB.ok, true);
  if (!claimedB.ok) return;

  const chat = addChatMessage(claimedB.state, {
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
