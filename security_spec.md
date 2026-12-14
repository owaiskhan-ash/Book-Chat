# Aire Firestore Security Specification

## 1. Data Invariants

1. **Parent Room Master Gate**: Every `ProductDrop`, `BookDraft`, `DeliveryDetails`, `DropPhoto`, `WaitlistEntry`, and `ChatMessage` under `/rooms/{roomId}/...` requires the parent `/rooms/{roomId}` document to exist and have `isActive == true`, and `incoming().roomId == roomId`.
2. **Admin-Only Drops, Drafts, Pinned Notes & Relisting**: Only a verified admin (bootstrapped owner email `ashketchupkeke@gmail.com` with `email_verified == true` or a document in `/admins/{uid}`) may create/edit/delete/publish `BookDraft` documents, update `pinnedNote` on `/rooms/{roomId}`, or create, edit, relist, confirm payment on, or delete a `ProductDrop`.
3. **Private Draft Isolation**: `/rooms/{roomId}/drafts/{draftId}` denies all `get`, `list`, `create`, `update`, and `delete` access to non-admin users and guests so prepared books never leak before going live.
4. **Strict PII Isolation for Buyer Delivery Details**: Private contact handles and shipping addresses live ONLY in the split subcollection `/rooms/{roomId}/deliveries/{deliveryId}` (keyed by `{dropId}_{buyerId}`). Reads (`get` and `list`) are strictly restricted to `isAdmin()` or `existing().buyerId == request.auth.uid`. Writes (`create` and `update`) require the user to be the current winning claimant (`claimedById == request.auth.uid`) of the referenced drop. No PII is ever stored in `/rooms`, `/drops`, `/drafts`, `/waitlist`, or `/messages`.
5. **Atomic First-Buyer Terminal Lock & Hold Takeover**: A verified signed-in buyer may claim an `available` drop or take over an unconfirmed drop whose `holdMinutes` window has expired according to `request.time`. Once `claimConfirmed == true`, no buyer can ever overwrite or steal the claim.
6. **Strict Schema & Bounds**: Every document checks exact `hasAll` and `hasOnly` key sets on create, `affectedKeys().hasOnly(...)` on update, strict `.size()` bounds on every string, and `isValidId()` regex guards on all document IDs.

## 2. Adversarial Payloads (Must All Be Denied)

1. **Buyer Posting a Product Drop**: Non-admin user attempts `create` on `/rooms/group-12pm/drops/drop_1` -> DENIED (`isAdmin()` required).
2. **Claim Stealing (Active Hold / Confirmed Lock)**: Buyer B attempts `update` on a claimed drop whose hold has not expired (or whose `claimConfirmed == true`) -> DENIED.
3. **Price Tampering During Claim**: Buyer attempts `update` on available drop changing `price` alongside claiming -> DENIED (`affectedKeys().hasOnly(...)` fails).
4. **Shadow Ghost Field Injection**: User includes `isVerified: true` on any create/update -> DENIED (`hasOnly` and `affectedKeys().hasOnly` reject).
5. **Identity & Role Spoofing in Chat**: Non-admin buyer sends a `ChatMessage` with `authorRole: 'admin'` or forged `authorId` -> DENIED.
6. **Unverified Email Admin Spoof**: Attacker authenticates with admin email and `email_verified: false` -> DENIED (`request.auth.token.email_verified == true` required).
7. **PII Blanket Read Attack (Delivery Details)**: Buyer B or unauthenticated guest attempts `get` or `list` on Buyer A's `/rooms/group-12pm/deliveries/{dropId}_{buyerA}` -> DENIED (`isAdmin() || existing().buyerId == request.auth.uid` fails).
8. **Non-Winner Delivery Spoof**: Buyer B attempts to `create` or `update` `/rooms/group-12pm/deliveries/{dropId}_{buyerB}` for a drop claimed by Buyer A -> DENIED (parent drop `claimedById == request.auth.uid` fails).
9. **Buyer Reading Unpublished Drafts**: Buyer A or guest attempts `get` or `list` on `/rooms/group-12pm/drafts` -> DENIED (`isAdmin()` required).
10. **Buyer Modifying Pinned Room Rules**: Non-admin buyer attempts `update` on `/rooms/group-12pm` to alter `pinnedNote` -> DENIED (`isAdmin()` required).
11. **Oversized Payload / ID Poisoning**: Attacker sends `pinnedNote` > 280 chars, `shippingAddress` > 300 chars, or oversized photo data URL -> DENIED (`.size()` guards reject).
12. **Self-Assigned Admin Escalation**: Non-admin buyer attempts `create` on `/admins/{ownUid}` -> DENIED (`isAdmin()` required).
