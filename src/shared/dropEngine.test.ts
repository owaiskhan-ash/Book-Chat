import test from 'node:test';
import assert from 'node:assert/strict';
import {
  addChatMessage,
  addProductDrop,
  buildBuyerInviteUrl,
  buildCustomerPackingSlip,
  buildOrdersCsv,
  buildWhatsAppCartMessage,
  buildWhatsAppCartUrl,
  claimProductDrop,
  countUnreadAdminThreads,
  countUnreadDirectMessages,
  createEmptyRoomState,
  DROP_GROUPS,
  editProductDrop,
  filterCustomerOrderGroups,
  filterFeedItems,
  findContextualDropForMessage,
  formatCountdown,
  formatPrice,
  getCartTotalsByCurrency,
  getDropGroupById,
  getDropWaitlist,
  getHoldStatus,
  getProductCounts,
  groupCustomerOrders,
  isDirectMessageThreadUnread,
  matchesBookSearch,
  mergeFeedItem,
  mergeLiveFeed,
  parseBookVideoSource,
  parseGroupFromSearch,
  relistProductDrop,
  removeChatMessage,
  removeProductDrop,
  resolveFulfillmentStatus,
  sortDirectMessages,
  sortDirectMessageThreads,
  summarizeCustomerPurchases,
  truncateThreadPreview,
  validateDeliveryDetailsInput,
  validateDropInput,
  validatePinnedNoteInput,
  validateWhatsAppNumber,
} from './dropEngine';

test('validateDropInput enforces book fields, multi-currency, holdMinutes, and HTTPS URLs', () => {
  assert.equal(validateDropInput({ title: '   ', price: '50' }).valid, false);
  assert.equal(validateDropInput({ title: 'Book', price: '0' }).valid, false);
  assert.equal(validateDropInput({ title: 'Book', price: '-12' }).valid, false);
  assert.equal(validateDropInput({ title: 'Book', price: 'abc' }).valid, false);
  assert.equal(
    validateDropInput({ title: 'Book', price: '50', currency: 'BTC' }).valid,
    false
  );
  assert.equal(
    validateDropInput({ title: 'Book', price: '50', condition: 'Minty' }).valid,
    false
  );
  assert.equal(
    validateDropInput({ title: 'Book', price: '50', holdMinutes: 99 }).valid,
    false
  );
  assert.equal(
    validateDropInput({ title: 'Book', price: '50', imageUrl: 'http://insecure.example/a.jpg' }).valid,
    false
  );

  const valid = validateDropInput({
    title: '  Design As Art ',
    author: ' Bruno Munari ',
    condition: 'Like New',
    price: '₹499',
    currency: 'INR',
    note: 'First edition paperback',
    imageUrl: 'https://example.com/book.jpg',
    holdMinutes: 30,
  });
  assert.equal(valid.valid, true);
  if (valid.valid) {
    assert.equal(valid.title, 'Design As Art');
    assert.equal(valid.author, 'Bruno Munari');
    assert.equal(valid.condition, 'Like New');
    assert.equal(valid.price, 499);
    assert.equal(valid.currency, 'INR');
    assert.equal(valid.holdMinutes, 30);
    assert.equal(valid.imageUrl, 'https://example.com/book.jpg');
  }
});

test('first buyer claims atomically, active and expired holds block second buyer until admin unholds', () => {
  const initial = createEmptyRoomState('test-session');
  const dropResult = addProductDrop(initial, {
    id: 'drop-1',
    title: 'Ways of Seeing',
    author: 'John Berger',
    condition: 'Good',
    price: 18,
    currency: 'GBP',
    holdMinutes: 15,
    postedBy: 'Host',
    createdAt: 1000,
  });

  assert.equal(dropResult.ok, true);
  if (!dropResult.ok) return;

  const firstClaim = claimProductDrop(dropResult.state, {
    dropId: 'drop-1',
    buyerId: 'buyer-clara',
    buyerName: 'Clara',
    claimedAt: 10_000,
    claimCode: 'AR-5510',
    noticeId: 'notice-1',
  });

  assert.equal(firstClaim.ok, true);
  if (!firstClaim.ok) return;
  assert.equal(firstClaim.drop.status, 'claimed');

  // Active hold check at +5 mins
  const activeHold = getHoldStatus(firstClaim.drop, 10_000 + 5 * 60_000);
  assert.equal(activeHold.state, 'active');
  if (activeHold.state === 'active') {
    assert.equal(activeHold.formatted, '10:00');
  }

  // Second buyer rejected while hold is active
  const blockedClaim = claimProductDrop(firstClaim.state, {
    dropId: 'drop-1',
    buyerId: 'buyer-marcus',
    buyerName: 'Marcus',
    claimedAt: 10_000 + 5 * 60_000,
    claimCode: 'AR-9999',
    noticeId: 'notice-2',
  });
  assert.equal(blockedClaim.ok, false);

  // Hold expired check at +16 mins -> still blocked until admin decides to unhold/relist
  const expiredHold = getHoldStatus(firstClaim.drop, 10_000 + 16 * 60_000);
  assert.equal(expiredHold.state, 'expired');

  const blockedAfterExpiry = claimProductDrop(firstClaim.state, {
    dropId: 'drop-1',
    buyerId: 'buyer-marcus',
    buyerName: 'Marcus',
    claimedAt: 10_000 + 16 * 60_000,
    claimCode: 'AR-7777',
    noticeId: 'notice-3',
  });
  assert.equal(blockedAfterExpiry.ok, false);

  // Once admin explicitly relists/unholds, second buyer can claim
  const relisted = relistProductDrop(firstClaim.state, {
    dropId: 'drop-1',
    relistedAt: 10_000 + 16 * 60_000 + 30_000,
    noticeId: 'notice-relist',
  });
  assert.equal(relisted.ok, true);
  if (relisted.ok) {
    const claimAfterUnhold = claimProductDrop(relisted.state, {
      dropId: 'drop-1',
      buyerId: 'buyer-marcus',
      buyerName: 'Marcus',
      claimedAt: 10_000 + 17 * 60_000,
      claimCode: 'AR-7777',
      noticeId: 'notice-4',
    });
    assert.equal(claimAfterUnhold.ok, true);
    if (claimAfterUnhold.ok) {
      assert.equal(claimAfterUnhold.drop.claimedBy, 'Marcus');
      assert.equal(claimAfterUnhold.drop.claimCode, 'AR-7777');
    }
  }

  // Confirmed sale locks hold status permanently
  const confirmed = getHoldStatus(
    { ...firstClaim.drop, claimConfirmed: true },
    10_000 + 60 * 60_000
  );
  assert.equal(confirmed.state, 'confirmed');
  assert.equal(formatCountdown(65_000), '1:05');
});

test('admin can edit a book listing and moderate (delete) individual chat messages', () => {
  const base = createEmptyRoomState('test-session');
  const added = addProductDrop(base, {
    id: 'book-edit',
    title: 'Old Title',
    author: 'Author A',
    condition: 'Good',
    price: 20,
    currency: 'USD',
    holdMinutes: 15,
    postedBy: 'Host',
    createdAt: 1000,
  });
  assert.equal(added.ok, true);
  if (!added.ok) return;

  const edited = editProductDrop(added.state, 'book-edit', {
    title: 'Updated Title',
    author: 'Author B',
    condition: 'Like New',
    price: 550,
    currency: 'INR',
    holdMinutes: 30,
  });
  assert.equal(edited.ok, true);
  if (!edited.ok) return;
  assert.equal(edited.drop.title, 'Updated Title');
  assert.equal(edited.drop.author, 'Author B');
  assert.equal(edited.drop.condition, 'Like New');
  assert.equal(edited.drop.currency, 'INR');
  assert.equal(edited.drop.holdMinutes, 30);

  const chat = addChatMessage(edited.state, {
    id: 'msg-del',
    authorName: 'Spammer',
    authorRole: 'buyer',
    authorId: 'u-2',
    text: 'Unwanted message',
    createdAt: 1005,
  });
  assert.equal(chat.ok, true);
  if (!chat.ok) return;

  const deleted = removeChatMessage(chat.state, 'msg-del');
  assert.equal(deleted.ok, true);
  if (deleted.ok) {
    assert.equal(deleted.removed.id, 'msg-del');
    assert.equal(deleted.state.items.some((i) => i.id === 'msg-del'), false);
  }
});

test('waitlist entries are ordered FIFO per drop', () => {
  const queue = getDropWaitlist(
    [
      { id: 'd1_u2', dropId: 'd1', userId: 'u2', buyerName: 'Noah', createdAt: 200 },
      { id: 'd2_u3', dropId: 'd2', userId: 'u3', buyerName: 'Maya', createdAt: 50 },
      { id: 'd1_u1', dropId: 'd1', userId: 'u1', buyerName: 'Elena', createdAt: 100 },
    ],
    'd1'
  );
  assert.equal(queue.length, 2);
  assert.equal(queue[0].buyerName, 'Elena');
  assert.equal(queue[1].buyerName, 'Noah');
});

test('admin can relist and remove a claimed book cleanly', () => {
  const base = createEmptyRoomState('test-session');
  const added = addProductDrop(base, {
    id: 'drop-relist',
    title: 'The Elements of Typographic Style',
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
  assert.equal(getProductCounts(relisted.state.items).available, 1);

  const removed = removeProductDrop(relisted.state, 'drop-relist');
  assert.equal(removed.ok, true);
  if (removed.ok) {
    assert.equal(removed.state.items.length, 0);
  }
});

test('mergeLiveFeed, filters, and multi-currency formatPrice work accurately', () => {
  const feed = mergeLiveFeed(
    [
      {
        id: 'drop-1',
        kind: 'product',
        title: 'Sapiens',
        price: 1200,
        currency: 'INR',
        note: '',
        holdMinutes: 15,
        claimConfirmed: true,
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
    ]
  );

  assert.equal(feed.length, 3);
  assert.equal(feed[0].id, 'msg-1');
  assert.equal(feed[1].id, 'drop-1');
  assert.equal(feed[2].kind, 'notice');
  assert.match(feed[2].kind === 'notice' ? feed[2].text : '', /purchased/);

  const deduped = mergeFeedItem(feed, feed[0]);
  assert.equal(deduped.length, 3);
  assert.equal(filterFeedItems(deduped, 'claimed').length, 1);
  assert.equal(filterFeedItems(deduped, 'available').length, 0);
  assert.equal(formatPrice(74, 'USD'), '$74');
  assert.equal(formatPrice(74.5, 'USD'), '$74.50');
  assert.match(formatPrice(499, 'INR'), /499/);
  assert.match(formatPrice(25, 'EUR'), /€25/);
});

test('DROP_GROUPS defines 12 PM and 10 PM Mon/Wed/Fri groups and parses URLs safely', () => {
  assert.equal(DROP_GROUPS.length, 2);
  assert.equal(DROP_GROUPS[0].id, 'group-12pm');
  assert.equal(DROP_GROUPS[0].name, '12 PM Group');
  assert.match(DROP_GROUPS[0].daysLabel, /Monday.*Wednesday.*Friday/);
  assert.equal(DROP_GROUPS[1].id, 'group-10pm');
  assert.equal(DROP_GROUPS[1].name, '10 PM Group');
  assert.match(DROP_GROUPS[1].daysLabel, /Monday.*Wednesday.*Friday/);

  assert.equal(getDropGroupById('group-12pm')?.timeLabel, '12:00 PM');
  assert.equal(getDropGroupById('group-10pm')?.timeLabel, '10:00 PM');
  assert.equal(getDropGroupById('unknown'), null);

  assert.equal(parseGroupFromSearch(''), null);
  assert.equal(parseGroupFromSearch('?group=group-12pm'), 'group-12pm');
  assert.equal(parseGroupFromSearch('?group=group-10pm&role=buyer'), 'group-10pm');
  assert.equal(parseGroupFromSearch('?group=bad-id'), null);

  assert.equal(
    buildBuyerInviteUrl('https://aire.example', 'group-10pm'),
    'https://aire.example/?group=group-10pm&role=buyer'
  );
});

test('matchesBookSearch and filterFeedItems filter books by title, author, and multi-term query', () => {
  const feed = mergeLiveFeed(
    [
      {
        id: 'd1',
        kind: 'product',
        title: 'Design As Art',
        author: 'Bruno Munari',
        condition: 'Like New',
        price: 24,
        currency: 'USD',
        note: 'Penguin paperback',
        holdMinutes: 15,
        claimConfirmed: false,
        postedBy: 'Host',
        createdAt: 100,
        status: 'available',
      },
      {
        id: 'd2',
        kind: 'product',
        title: 'Ways of Seeing',
        author: 'John Berger',
        condition: 'Good',
        price: 18,
        currency: 'USD',
        note: 'Vintage edition',
        holdMinutes: 15,
        claimConfirmed: true,
        postedBy: 'Host',
        createdAt: 200,
        status: 'claimed',
        claimedBy: 'Clara',
        claimedById: 'u1',
        claimCode: 'AR-1111',
        claimedAt: 250,
      },
    ],
    [
      {
        id: 'm1',
        kind: 'chat',
        authorName: 'Clara',
        authorRole: 'buyer',
        authorId: 'u1',
        text: 'Looking for Munari books!',
        createdAt: 150,
      },
    ]
  );

  assert.equal(matchesBookSearch(feed[0] as never, 'munari'), true);
  assert.equal(matchesBookSearch(feed[0] as never, 'design bruno'), true);
  assert.equal(matchesBookSearch(feed[0] as never, 'berger'), false);

  // Searching returns matching book drops only (excludes chat messages)
  const munariResults = filterFeedItems(feed, 'all', 'munari');
  assert.equal(munariResults.length, 1);
  assert.equal(munariResults[0].id, 'd1');

  // Respects Available / Claimed tab alongside search query
  assert.equal(filterFeedItems(feed, 'available', 'berger').length, 0);
  assert.equal(filterFeedItems(feed, 'claimed', 'berger').length, 1);
});

test('validatePinnedNoteInput and validateDeliveryDetailsInput enforce blueprint bounds', () => {
  assert.equal(validatePinnedNoteInput('  Shipping $5 flat · Pay within 15 mins  ').valid, true);
  assert.equal(validatePinnedNoteInput('').valid, true);
  assert.equal(validatePinnedNoteInput('a'.repeat(281)).valid, false);

  assert.equal(validateDeliveryDetailsInput({ contactHandle: '   ' }).valid, false);
  assert.equal(validateDeliveryDetailsInput({ contactHandle: 'x'.repeat(81) }).valid, false);
  assert.equal(
    validateDeliveryDetailsInput({
      contactHandle: '@clara',
      shippingAddress: 'a'.repeat(301),
    }).valid,
    false
  );

  const ok = validateDeliveryDetailsInput({
    contactHandle: '  @clara.reads ',
    shippingAddress: ' 42 Elm St\nApt 4B ',
    deliveryNote: '  Bundle with next drop  ',
  });
  assert.equal(ok.valid, true);
  if (ok.valid) {
    assert.equal(ok.contactHandle, '@clara.reads');
    assert.equal(ok.shippingAddress, '42 Elm St\nApt 4B');
    assert.equal(ok.deliveryNote, 'Bundle with next drop');
  }
});

test('validateWhatsAppNumber, getCartTotalsByCurrency, and WhatsApp cart builders work cleanly', () => {
  const validIntl = validateWhatsAppNumber(' +1 (555) 019-2834 ');
  assert.equal(validIntl.valid, true);
  if (validIntl.valid) {
    assert.equal(validIntl.normalized, '+15550192834');
    assert.equal(validIntl.digits, '15550192834');
  }

  const validLocal = validateWhatsAppNumber('98765 43210');
  assert.equal(validLocal.valid, true);
  if (validLocal.valid) {
    assert.equal(validLocal.normalized, '9876543210');
    assert.equal(validLocal.digits, '9876543210');
  }

  assert.equal(validateWhatsAppNumber('').valid, false);
  assert.equal(validateWhatsAppNumber('', { allowEmpty: true }).valid, true);
  assert.equal(validateWhatsAppNumber('12345').valid, false);
  assert.equal(validateWhatsAppNumber('+1-555-BOOKS').valid, false);

  const claimedItems = [
    {
      id: 'd1',
      kind: 'product' as const,
      title: 'Design As Art',
      author: 'Bruno Munari',
      price: 24,
      currency: 'USD' as const,
      note: '',
      holdMinutes: 15 as const,
      claimConfirmed: false,
      postedBy: 'Host',
      createdAt: 100,
      status: 'claimed' as const,
      claimedBy: 'Clara',
      claimedById: 'u1',
      claimCode: 'AR-4821',
      claimedAt: 120,
    },
    {
      id: 'd2',
      kind: 'product' as const,
      title: 'Ways of Seeing',
      author: 'John Berger',
      price: 18.5,
      currency: 'USD' as const,
      note: '',
      holdMinutes: 15 as const,
      claimConfirmed: true,
      postedBy: 'Host',
      createdAt: 200,
      status: 'claimed' as const,
      claimedBy: 'Clara',
      claimedById: 'u1',
      claimCode: 'AR-9012',
      claimedAt: 220,
    },
  ];

  const totals = getCartTotalsByCurrency(claimedItems);
  assert.equal(totals.length, 1);
  assert.equal(totals[0].total, 42.5);
  assert.equal(totals[0].formatted, '$42.50');

  const msg = buildWhatsAppCartMessage({
    groupName: '12 PM Group',
    buyerName: 'Clara',
    buyerWhatsapp: '+15550192834',
    shippingAddress: '42 Elm St\nApt 4B',
    deliveryNote: 'Bundle with Friday drop',
    items: claimedItems,
  });
  assert.match(msg, /12 PM Group/);
  assert.match(msg, /Design As Art by Bruno Munari/);
  assert.match(msg, /Ref AR-4821/);
  assert.match(msg, /Ways of Seeing by John Berger.*\[Confirmed\]/);
  assert.match(msg, /Total: \$42\.50/);
  assert.match(msg, /WhatsApp: \+15550192834/);
  assert.match(msg, /Delivery: 42 Elm St, Apt 4B/);
  assert.match(msg, /Note: Bundle with Friday drop/);

  const directUrl = buildWhatsAppCartUrl({
    recipientPhone: '+91 98765 43210',
    message: msg,
  });
  assert.ok(directUrl.startsWith('https://wa.me/919876543210?text='));

  const genericUrl = buildWhatsAppCartUrl({ message: msg });
  assert.ok(genericUrl.startsWith('https://wa.me/?text='));
});

test('validateDropInput validates ageGroup and HTTPS videoUrl strictly', () => {
  assert.equal(
    validateDropInput({ title: 'Goodnight Moon', price: '10', ageGroup: '100+ yrs' }).valid,
    false
  );
  assert.equal(
    validateDropInput({
      title: 'Goodnight Moon',
      price: '10',
      videoUrl: 'javascript:alert(1)',
    }).valid,
    false
  );
  assert.equal(
    validateDropInput({
      title: 'Goodnight Moon',
      price: '10',
      videoUrl: 'http://insecure.example/video.mp4',
    }).valid,
    false
  );

  const ok = validateDropInput({
    title: 'The Very Hungry Caterpillar',
    author: 'Eric Carle',
    ageGroup: '0-2 yrs',
    condition: 'Like New',
    price: '350',
    currency: 'INR',
    videoUrl: 'https://youtu.be/dQw4w9WgXcQ',
  });
  assert.equal(ok.valid, true);
  if (ok.valid) {
    assert.equal(ok.ageGroup, '0-2 yrs');
    assert.equal(ok.videoUrl, 'https://youtu.be/dQw4w9WgXcQ');
  }
});

test('parseBookVideoSource parses uploaded clips, YouTube, Shorts, Vimeo, Google Drive, Instagram, and direct MP4s', () => {
  assert.equal(parseBookVideoSource(''), null);
  assert.equal(parseBookVideoSource('http://example.com/a.mp4'), null);
  assert.equal(parseBookVideoSource('javascript:alert(1)'), null);

  const uploaded = parseBookVideoSource('data:video/webm;base64,AAAA');
  assert.deepEqual(uploaded, { kind: 'native', src: 'data:video/webm;base64,AAAA' });

  const mp4 = parseBookVideoSource('https://cdn.example.com/books/flip.mp4');
  assert.equal(mp4?.kind, 'native');

  const ytWatch = parseBookVideoSource('https://www.youtube.com/watch?v=abcDEF12345');
  assert.equal(ytWatch?.kind, 'iframe');
  if (ytWatch?.kind === 'iframe') {
    assert.equal(ytWatch.provider, 'YouTube');
    assert.equal(ytWatch.aspect, 'landscape');
    assert.match(ytWatch.embedUrl, /youtube\.com\/embed\/abcDEF12345/);
  }

  const ytShort = parseBookVideoSource('https://youtube.com/shorts/abcDEF12345');
  assert.equal(ytShort?.kind, 'iframe');
  if (ytShort?.kind === 'iframe') {
    assert.equal(ytShort.aspect, 'portrait');
  }

  const vimeo = parseBookVideoSource('https://vimeo.com/123456789');
  assert.equal(vimeo?.kind, 'iframe');
  if (vimeo?.kind === 'iframe') {
    assert.equal(vimeo.provider, 'Vimeo');
    assert.equal(vimeo.embedUrl, 'https://player.vimeo.com/video/123456789');
  }

  const drive = parseBookVideoSource(
    'https://drive.google.com/file/d/1AbCdEfGhIjKlMnOpQrStUv/view?usp=sharing'
  );
  assert.equal(drive?.kind, 'iframe');
  if (drive?.kind === 'iframe') {
    assert.equal(drive.provider, 'Google Drive');
    assert.equal(
      drive.embedUrl,
      'https://drive.google.com/file/d/1AbCdEfGhIjKlMnOpQrStUv/preview'
    );
  }

  const igReel = parseBookVideoSource('https://www.instagram.com/reel/Cx12345AbCd/');
  assert.equal(igReel?.kind, 'iframe');
  if (igReel?.kind === 'iframe') {
    assert.equal(igReel.provider, 'Instagram');
    assert.equal(igReel.aspect, 'portrait');
    assert.equal(igReel.embedUrl, 'https://www.instagram.com/reel/Cx12345AbCd/embed/');
  }
});

test('filterFeedItems and matchesBookSearch filter accurately by ageGroupFilter', () => {
  const feed = mergeLiveFeed(
    [
      {
        id: 'b1',
        kind: 'product',
        title: 'Dear Zoo',
        author: 'Rod Campbell',
        ageGroup: '0-2 yrs',
        price: 250,
        currency: 'INR',
        note: 'Lift-the-flap board book',
        holdMinutes: 15,
        claimConfirmed: false,
        postedBy: 'Host',
        createdAt: 100,
        status: 'available',
      },
      {
        id: 'b2',
        kind: 'product',
        title: 'The Gruffalo',
        author: 'Julia Donaldson',
        ageGroup: '3-5 yrs',
        price: 320,
        currency: 'INR',
        note: 'Picture book paperback',
        holdMinutes: 15,
        claimConfirmed: false,
        postedBy: 'Host',
        createdAt: 200,
        status: 'available',
      },
    ],
    [
      {
        id: 'c1',
        kind: 'chat',
        authorName: 'Host',
        authorRole: 'admin',
        authorId: 'u-admin',
        text: 'Welcome!',
        createdAt: 50,
      },
    ]
  );

  assert.equal(filterFeedItems(feed, 'all', '', 'all').length, 3);
  const babyBooks = filterFeedItems(feed, 'all', '', '0-2 yrs');
  assert.equal(babyBooks.length, 1);
  assert.equal(babyBooks[0].id, 'b1');

  const preschoolBooks = filterFeedItems(feed, 'available', 'gruffalo', '3-5 yrs');
  assert.equal(preschoolBooks.length, 1);
  assert.equal(preschoolBooks[0].id, 'b2');

  assert.equal(filterFeedItems(feed, 'available', 'gruffalo', '0-2 yrs').length, 0);
  assert.equal(matchesBookSearch(feed[1] as never, 'board'), true);
});

test('findContextualDropForMessage picks nearest preceding available drop and falls back cleanly', () => {
  const feed = mergeLiveFeed(
    [
      {
        id: 'd1',
        kind: 'product',
        title: 'Dear Zoo',
        price: 250,
        currency: 'INR',
        note: '',
        holdMinutes: 15,
        claimConfirmed: false,
        postedBy: 'Host',
        createdAt: 100,
        status: 'available',
      },
      {
        id: 'd2',
        kind: 'product',
        title: 'The Itchy-saurus',
        price: 110,
        currency: 'INR',
        note: '',
        holdMinutes: 15,
        claimConfirmed: false,
        postedBy: 'Host',
        createdAt: 300,
        status: 'available',
      },
      {
        id: 'd3',
        kind: 'product',
        title: 'Already Claimed Book',
        price: 200,
        currency: 'INR',
        note: '',
        holdMinutes: 15,
        claimConfirmed: false,
        postedBy: 'Host',
        createdAt: 400,
        status: 'claimed',
        claimedBy: 'Maya',
        claimedById: 'u-maya',
        claimCode: 'AR-1234',
        claimedAt: 410,
      },
    ],
    [
      {
        id: 'm-early',
        kind: 'chat',
        authorName: 'Liam',
        authorRole: 'buyer',
        authorId: 'u-liam',
        text: 'Ready!',
        createdAt: 50,
      },
      {
        id: 'm-after-d1',
        kind: 'chat',
        authorName: 'Ava',
        authorRole: 'buyer',
        authorId: 'u-ava',
        text: 'Need this one!',
        createdAt: 150,
      },
      {
        id: 'm-after-d3',
        kind: 'chat',
        authorName: 'Noah',
        authorRole: 'buyer',
        authorId: 'u-noah',
        text: 'Can I get the dinosaur book?',
        createdAt: 450,
      },
    ]
  );

  // Message right after d1 picks d1
  assert.equal(findContextualDropForMessage(feed, 'm-after-d1')?.id, 'd1');
  // Message after claimed d3 skips claimed d3 and picks nearest preceding available d2
  assert.equal(findContextualDropForMessage(feed, 'm-after-d3')?.id, 'd2');
  // Early message before any drop falls back to newest available drop (d2)
  assert.equal(findContextualDropForMessage(feed, 'm-early')?.id, 'd2');

  // When no available drops exist, returns null
  const onlyClaimed = feed.filter((item) => item.kind !== 'product' || item.status === 'claimed');
  assert.equal(findContextualDropForMessage(onlyClaimed, 'm-after-d3'), null);
});

test('summarizeCustomerPurchases, sortDirectMessages, and countUnreadDirectMessages work accurately', () => {
  const summary = summarizeCustomerPurchases([
    {
      roomId: 'group-12pm',
      roomName: '12 PM Group',
      drop: {
        id: 'p1',
        kind: 'product',
        title: 'Dear Zoo',
        price: 250,
        currency: 'INR',
        note: '',
        holdMinutes: 15,
        claimConfirmed: true,
        postedBy: 'Host',
        createdAt: 100,
        status: 'claimed',
        claimedBy: 'Owais',
        claimedById: 'u-owais',
        claimCode: 'AR-1111',
        claimedAt: 200,
      },
    },
    {
      roomId: 'group-10pm',
      roomName: '10 PM Group',
      drop: {
        id: 'p2',
        kind: 'product',
        title: 'The Itchy-saurus',
        price: 110,
        currency: 'INR',
        note: '',
        holdMinutes: 60,
        claimConfirmed: false,
        postedBy: 'Host',
        createdAt: 300,
        status: 'claimed',
        claimedBy: 'Owais',
        claimedById: 'u-owais',
        claimCode: 'AR-2222',
        claimedAt: 500,
      },
    },
  ]);

  assert.equal(summary.totalBooks, 2);
  assert.equal(summary.confirmedBooks, 1);
  assert.equal(summary.pendingBooks, 1);
  assert.equal(summary.purchases[0].drop.id, 'p2');
  assert.equal(summary.totalsByCurrency[0].total, 360);

  const sortedDms = sortDirectMessages([
    {
      id: 'dm2',
      customerId: 'u-owais',
      senderId: 'u-owais',
      senderName: 'Owais',
      senderRole: 'buyer',
      text: 'Thank you!',
      createdAt: 2000,
    },
    {
      id: 'dm1',
      customerId: 'u-owais',
      senderId: 'u-admin',
      senderName: 'Host',
      senderRole: 'admin',
      text: 'Reserved your book!',
      createdAt: 1000,
    },
  ]);

  assert.equal(sortedDms[0].id, 'dm1');
  assert.equal(countUnreadDirectMessages(sortedDms, 'buyer', 0), 1);
  assert.equal(countUnreadDirectMessages(sortedDms, 'buyer', 1000), 0);
  assert.equal(countUnreadDirectMessages(sortedDms, 'admin', 1000), 1);
});

test('Admin inbox thread sorting, unread counting, and preview truncation work accurately', () => {
  const longText = 'A'.repeat(230);
  assert.equal(truncateThreadPreview(longText).length, 200);
  assert.ok(truncateThreadPreview(longText).endsWith('...'));

  const threads = sortDirectMessageThreads([
    {
      customerId: 'u-read',
      customerName: 'Zara',
      lastMessageText: 'Thanks!',
      lastSenderRole: 'buyer',
      lastMessageAt: 5000,
      adminLastReadAt: 5000,
      updatedAt: 5000,
    },
    {
      customerId: 'u-admin-sent',
      customerName: 'Aarav',
      lastMessageText: 'Shipped today',
      lastSenderRole: 'admin',
      lastMessageAt: 9000,
      adminLastReadAt: 9000,
      updatedAt: 9000,
    },
    {
      customerId: 'u-unread',
      customerName: 'Owais',
      lastMessageText: 'Can you bundle both books?',
      lastSenderRole: 'buyer',
      lastMessageAt: 4000,
      adminLastReadAt: 2000,
      updatedAt: 4000,
    },
  ]);

  assert.equal(threads[0].customerId, 'u-unread');
  assert.equal(isDirectMessageThreadUnread(threads[0]), true);
  assert.equal(isDirectMessageThreadUnread(threads[1]), false);
  assert.equal(countUnreadAdminThreads(threads), 1);
});

test('Order grouping, fulfillment filtering, packing slip, and CSV export work accurately', () => {
  const groups = groupCustomerOrders({
    records: [
      {
        roomId: 'group-12pm',
        roomName: '12 PM Group',
        drop: {
          id: 'd1',
          kind: 'product',
          title: 'Dear Zoo',
          author: 'Rod Campbell',
          price: 250,
          currency: 'INR',
          note: '',
          holdMinutes: 15,
          claimConfirmed: true,
          fulfillmentStatus: 'shipped',
          courierName: 'DTDC',
          trackingCode: 'DT12345',
          postedBy: 'Host',
          createdAt: 100,
          status: 'claimed',
          claimedBy: 'Owais',
          claimedById: 'u-owais',
          claimCode: 'AR-1111',
          claimedAt: 200,
        },
        delivery: {
          id: 'd1_u-owais',
          dropId: 'd1',
          buyerId: 'u-owais',
          contactHandle: '+919876543210',
          shippingAddress: '12 MG Road, Bengaluru',
          deliveryNote: 'Ring bell',
          createdAt: 210,
          updatedAt: 210,
        },
      },
      {
        roomId: 'group-10pm',
        roomName: '10 PM Group',
        drop: {
          id: 'd2',
          kind: 'product',
          title: 'The Gruffalo, Pop-Up',
          price: 450,
          currency: 'INR',
          note: '',
          holdMinutes: 15,
          claimConfirmed: false,
          postedBy: 'Host',
          createdAt: 300,
          status: 'claimed',
          claimedBy: 'Owais',
          claimedById: 'u-owais',
          claimCode: 'AR-2222',
          claimedAt: 400,
        },
      },
      {
        roomId: 'group-12pm',
        roomName: '12 PM Group',
        drop: {
          id: 'd3',
          kind: 'product',
          title: 'Goodnight Moon',
          price: 300,
          currency: 'INR',
          note: '',
          holdMinutes: 15,
          claimConfirmed: true,
          postedBy: 'Host',
          createdAt: 350,
          status: 'claimed',
          claimedBy: 'Maya',
          claimedById: 'u-maya',
          claimCode: 'AR-3333',
          claimedAt: 360,
        },
      },
    ],
    whatsappByCustomerId: {
      'u-maya': '+919900112233',
    },
  });

  assert.equal(groups.length, 2);
  assert.equal(groups[0].customerId, 'u-owais');
  assert.equal(groups[0].records.length, 2);
  assert.equal(groups[0].totalsByCurrency[0].total, 700);
  assert.equal(groups[0].countsByStatus.shipped, 1);
  assert.equal(groups[0].countsByStatus.pending, 1);
  // Legacy claimConfirmed: true without fulfillmentStatus resolves to 'paid'
  assert.equal(resolveFulfillmentStatus(groups[1].records[0].drop), 'paid');

  const shippedOnly = filterCustomerOrderGroups({
    groups,
    statusFilter: 'shipped',
    roomFilter: 'all',
    searchQuery: 'DT12345',
  });
  assert.equal(shippedOnly.length, 1);
  assert.equal(shippedOnly[0].records[0].drop.id, 'd1');

  const slip = buildCustomerPackingSlip(groups[0]);
  assert.match(slip, /Customer: Owais/);
  assert.match(slip, /DTDC DT12345/);
  assert.match(slip, /₹700/);

  const csv = buildOrdersCsv(groups);
  assert.match(csv, /^Customer,WhatsApp,Address,/);
  // Comma inside title must be RFC-4180 quoted
  assert.match(csv, /"The Gruffalo, Pop-Up"/);
  assert.match(csv, /DT12345/);
});



