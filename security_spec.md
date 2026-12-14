# Aire Firestore Security Specification

## 1. Data Invariants

1. **Parent Room Master Gate**: Every `ProductDrop` and `ChatMessage` under `/rooms/{roomId}/...` requires the parent `/rooms/{roomId}` document to exist and have `isActive == true`, and `incoming().roomId == roomId`.
2. **Admin-Only Drops & Relisting**: Only a verified admin (bootstrapped owner email `ashketchupkeke@gmail.com` with `email_verified == true` or a document in `/admins/{uid}`) may create, delete, or relist a `ProductDrop`, or mutate `/rooms/{roomId}` or `/admins/{adminId}`.
3. **Atomic First-Buyer Terminal Lock**: A verified signed-in buyer may update a `ProductDrop` ONLY when `existing().status == 'available'` and `incoming().status == 'claimed'`, modifying ONLY `['status', 'claimedBy', 'claimedById', 'claimCode', 'claimedAt', 'updatedAt']`, with `incoming().claimedById == request.auth.uid`, `incoming().claimedAt == request.time`, and `incoming().updatedAt == request.time`. Once `status == 'claimed'`, no buyer can ever overwrite or steal the claim.
4. **Author Identity & Role Integrity**: Every `ChatMessage` created must set `authorId == request.auth.uid`, `createdAt == request.time`, and may only set `authorRole == 'admin'` if `isAdmin()` is true. Chat messages are immutable after creation (no updates).
5. **Zero PII Exposure**: No email addresses, phone numbers, or street addresses are stored in `/rooms`, `/drops`, or `/messages`.
6. **Strict Schema & Bounds**: Every document checks exact `hasAll` and `hasOnly` key sets on create, `affectedKeys().hasOnly(...)` on update, strict `.size()` bounds on every string, and `isValidId()` regex guards on all document IDs.

## 2. The "Dirty Dozen" Adversarial Payloads (Must All Be Denied)

1. **Buyer Posting a Product Drop**: Non-admin user attempts `create` on `/rooms/live/drops/drop_1` -> DENIED (`isAdmin()` required).
2. **Claim Stealing (Terminal Lock Bypass)**: Buyer B attempts `update` on an already-claimed drop (`existing().status == 'claimed'`) to replace `claimedById` with Buyer B's UID -> DENIED (`existing().status == 'available'` fails).
3. **Price Tampering During Claim**: Buyer attempts `update` on available drop changing `price` from `100` to `1` alongside claiming -> DENIED (`affectedKeys().hasOnly(['status', 'claimedBy', 'claimedById', 'claimCode', 'claimedAt', 'updatedAt'])` fails).
4. **Shadow Ghost Field Injection**: User includes `isVerified: true` or `isAdmin: true` on `ChatMessage` or `ProductDrop` create/update -> DENIED (`hasOnly` and `affectedKeys().hasOnly` reject).
5. **Identity Spoofing in Chat**: Buyer A sends a `ChatMessage` with `authorId: 'buyer-b-uid'` -> DENIED (`incoming().authorId == request.auth.uid` fails).
6. **Admin Role Spoofing in Chat**: Non-admin buyer sends a `ChatMessage` with `authorRole: 'admin'` -> DENIED (`incoming().authorRole == 'buyer' || isAdmin()` fails).
7. **Unverified Email Admin Spoof**: Attacker authenticates with `email: 'ashketchupkeke@gmail.com'` and `email_verified: false` -> DENIED (`request.auth.token.email_verified == true` required).
8. **Claiming on Behalf of Another UID**: Buyer A claims a drop setting `claimedById: 'other-uid'` -> DENIED (`incoming().claimedById == request.auth.uid` fails).
9. **Timestamp Forgery**: User submits a `ChatMessage` or `ProductDrop` with client-forged `createdAt` not equal to `request.time` -> DENIED (`incoming().createdAt == request.time` fails).
10. **ID Poisoning / Resource Exhaustion**: Attacker writes to `/rooms/live/messages/<200-char-or-invalid-chars>` or sends a 5,000-character message -> DENIED (`isValidId()` and `text.size() <= 500` fail).
11. **Value Poisoning on Claim**: Buyer updates `claimCode` to a boolean or malformed string `'HACKED'` or `claimedBy` to `''` -> DENIED (`isValidProductDrop(incoming())` validates types, sizes, and `^AR-[0-9]{4}$` pattern).
12. **Self-Assigned Admin Escalation**: Non-admin buyer attempts `create` on `/admins/{ownUid}` -> DENIED (`isAdmin()` required on `/admins/{adminId}`).
