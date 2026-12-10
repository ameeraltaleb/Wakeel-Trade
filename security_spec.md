# Wakeel Autonomous Trading Platform — Firestore Security Specification

## 1. Data Invariants
1. **Private Single-Owner Lockdown**: Every read and write across `portfolios`, `riskPolicies`, `aiEmployees`, `trades`, and `decisionLogs` strictly requires `request.auth != null && request.auth.token.email_verified == true && request.auth.token.email == 'ameeraltaleb@gmail.com'`. No public or multi-tenant access is permitted.
2. **Strict Ownership Isolation**: Every document has an immutable `ownerId` equal to `request.auth.uid`. Non-owners have zero read/write access.
3. **Temporal Integrity**: `createdAt == request.time` on creation and immutable thereafter; `updatedAt == request.time` on creation and every update.
4. **Relational Integrity for Trades**: A `Trade` document cannot be created unless its referenced `decisionLogId` exists in `decisionLogs` and belongs to `request.auth.uid`.
5. **Terminal State Locking**: Once a `Trade` reaches `status == 'closed'` or `status == 'blocked'`, no further updates or deletions are permitted.
6. **Immutable Audit Trail**: `DecisionLog` records are append-only (`update` and `delete` strictly denied).
7. **Zero Shadow Fields & Bounded Volumes**: Every create enforces exact `hasAll` + `hasOnly` keys, string `.size()` caps matching `firebase-blueprint.json`, bounded array lengths, and regex ID guards.

## 2. The Dirty Dozen Adversarial Payloads (Expected: PERMISSION_DENIED)
1. **Cross-Tenant Portfolio Read**: User B reads `/portfolios/{userA}` -> DENIED (`userId != request.auth.uid`).
2. **Owner Spoofing on Create**: User A creates `/trades/trd_1` with `ownerId: userB` -> DENIED (`ownerId == request.auth.uid`).
3. **Shadow Field Injection**: User A creates `/riskPolicies/{userA}` with extra ghost field `isAdmin: true` -> DENIED (`hasOnly`).
4. **Unverified Email Write**: Token with `email_verified: false` writes `/portfolios/{uid}` -> DENIED (`isVerifiedUser()`).
5. **Orphaned Trade Creation**: User A creates `/trades/trd_orphan` referencing nonexistent `decisionLogId: "fake_id"` -> DENIED (`exists(...)`).
6. **Terminal Trade Tampering**: User A updates a `closed` trade's `realizedPnl` -> DENIED (`existing().status == 'open'`).
7. **Audit Log Erasure**: User A updates or deletes `/decisionLogs/{logId}` -> DENIED (`allow update, delete: if false`).
8. **Timestamp Forgery**: User A creates `/decisionLogs/{logId}` with client-backdated `createdAt` -> DENIED (`incoming().createdAt == request.time`).
9. **Immutable Field Mutation**: User A updates `/portfolios/{uid}` changing `startingCapital` or `createdAt` -> DENIED (`affectedKeys().hasOnly(...)`).
10. **Denial-of-Wallet String Bomb**: User A writes 100KB `customMandate` into `/aiEmployees/{id}` -> DENIED (`size() <= 500`).
11. **Unbounded Array Injection**: User A writes 50 items into `selectedWatchlist` -> DENIED (`size() <= 20`).
12. **Unscoped List Scraping**: User A lists `/trades` without `where('ownerId', '==', uid)` -> DENIED (`resource.data.ownerId == request.auth.uid`).
